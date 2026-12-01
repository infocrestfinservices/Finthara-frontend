import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Mic, MicOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { voiceServerEnabled, transcribeAudio } from "@/api/voiceService";

// Speak an answer instead of typing it. Two engines:
//
// * "server" (preferred): the clip is recorded here and transcribed on our backend by
//   OpenAI with a finance vocabulary prompt (backend/routers/voice_router.py). Handles
//   Hinglish without a language switch and hears CMA / DSCR / lakh / crore correctly.
//   While the user speaks, the browser engine (where there is one) writes a rough live
//   preview so they can see they are being heard; when they pause, recording stops by
//   itself and the accurate text replaces the preview. Nothing is sent until they press Enter.
// * "browser" (fallback): the browser's own speech recognition (Chrome, Edge, Safari), live
//   as the user speaks. Used when the server engine is off, or after it fails once.
//
// Either way the words land in the chat box, so the user can still correct them before sending.
const Recognition =
  typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const canRecord =
  typeof window !== "undefined" && !!window.MediaRecorder && !!navigator.mediaDevices?.getUserMedia;

const LANGS = [
  { code: "en-IN", label: "EN" },
  { code: "hi-IN", label: "हि" },
];
const MAX_RECORD_MS = 120000; // matches the backend's size cap with plenty of room
const MAX_RESTARTS = 30; // browser engine: Chrome ends a session after a pause; we resume it
// Server engine stops by itself once the user has finished: this long a pause after speech...
const SILENCE_MS = 2500;
// ...or this long with no speech at all (nothing is sent: a silent clip can come back as
// invented text from the transcription model).
const NO_SPEECH_MS = 8000;

function pickMime() {
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
    if (window.MediaRecorder.isTypeSupported?.(t)) return t;
  }
  return "";
}

const join = (...parts) => parts.map((p) => p.trim()).filter(Boolean).join(" ");

// The ref exposes finish(): stop listening and keep what was said (the chat calls it when
// Enter is pressed mid-speech, so the accurate text is sent rather than the rough preview).
const VoiceInputButton = forwardRef(function VoiceInputButton(
  { value, onChange, disabled, onListeningChange, onTranscribingChange },
  ref
) {
  const { toast } = useToast();
  // null = no engine available (no button); starts on browser if it has one, and moves to
  // server once the backend confirms it can transcribe.
  const [mode, setMode] = useState(Recognition ? "browser" : null);
  const [status, setStatus] = useState("idle"); // idle | listening | transcribing
  const [lang, setLang] = useState("en-IN");

  const valueRef = useRef(value);
  valueRef.current = value;
  const recRef = useRef(null); // browser engine: current SpeechRecognition
  const wantRef = useRef(false); // browser engine: user still wants to listen
  const pauseRef = useRef(null); // browser engine: stops listening after a pause
  const mediaRef = useRef(null); // server engine: { recorder, stream, timer, discard }

  useEffect(() => {
    if (!canRecord) return;
    let alive = true;
    voiceServerEnabled().then((ok) => alive && ok && setMode("server"));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    onListeningChange?.(status === "listening");
    onTranscribingChange?.(status === "transcribing");
  }, [status]);

  // ── server engine ──────────────────────────────────────────────────────────────
  const releaseMedia = (m = mediaRef.current) => {
    if (!m) return;
    clearTimeout(m.timer);
    clearInterval(m.vadTimer);
    m.audioCtx?.close().catch(() => {});
    const p = m.preview;
    m.preview = null;
    p?.abort();
    m.stream.getTracks().forEach((t) => t.stop());
  };

  // Rough live text while recording, from the browser engine. Chrome ends its session after
  // a pause, so it is resumed for as long as the recording runs.
  const startPreview = (m, base) => {
    if (!Recognition) return;
    let kept = "";
    let restarts = 0;
    const run = () => {
      if (mediaRef.current !== m || m.recorder.state !== "recording" || restarts > MAX_RESTARTS) return;
      const rec = new Recognition();
      rec.lang = "en-IN";
      rec.continuous = true;
      rec.interimResults = true;
      let sessionFinal = "";
      rec.onresult = (e) => {
        if (m.preview !== rec) return;
        let fin = "";
        let interim = "";
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) fin += " " + r[0].transcript;
          else interim += " " + r[0].transcript;
        }
        sessionFinal = fin;
        m.previewText = join(kept, fin, interim);
        m.heard = true;
        m.lastVoice = Date.now();
        m.lastWord = m.lastVoice;
        onChange(join(base, m.previewText));
      };
      rec.onerror = () => {};
      rec.onend = () => {
        if (m.preview !== rec) return;
        kept = join(kept, sessionFinal);
        restarts += 1;
        run();
      };
      m.preview = rec;
      try {
        rec.start();
      } catch {
        m.preview = null;
      }
    };
    run();
  };

  // Notices when the user has finished speaking, from the microphone level.
  const startSilenceWatch = (m) => {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(m.stream).connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const t0 = Date.now();
      let floor = 0;
      let samples = 0;
      m.audioCtx = ctx;
      m.vadTimer = setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        const now = Date.now();
        if (now - t0 < 400) {
          // the first moment, before anyone speaks, tells us how loud the room is
          floor = (floor * samples + rms) / (samples + 1);
          samples += 1;
          return;
        }
        if (rms > Math.max(0.015, floor * 3)) {
          m.heard = true;
          m.lastVoice = now;
        }
        // Once the live preview is producing words, "finished" means no new words for a
        // while — background noise (a fan, traffic) keeps the level up and would otherwise
        // stop the recording from ever ending. Without a preview, fall back to the level.
        const quietFor = m.lastWord ? now - m.lastWord : now - m.lastVoice;
        if (m.heard && quietFor > SILENCE_MS) stopServer(false);
        else if (!m.heard && now - t0 > NO_SPEECH_MS) {
          m.noSpeech = true;
          stopServer(true);
        }
      }, 100);
    } catch {
      // no Web Audio: the user stops with the button, as before
    }
  };

  const startServer = async () => {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (e) {
      toast({
        title: "Microphone not available",
        description:
          e?.name === "NotAllowedError"
            ? "Allow microphone access for this site in your browser, then try again."
            : "No microphone was found. Please check your device or type your answer.",
        variant: "destructive",
      });
      return;
    }
    const base = valueRef.current; // whatever is already typed stays; speech goes after it
    const mime = pickMime();
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks = [];
    const m = {
      recorder, stream, discard: false, timer: null, vadTimer: null, audioCtx: null,
      preview: null, previewText: "", heard: false, lastVoice: Date.now(), lastWord: 0, noSpeech: false,
    };
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = async () => {
      releaseMedia(m);
      if (mediaRef.current === m) mediaRef.current = null;
      if (m.discard) {
        if (m.noSpeech)
          toast({ title: "Didn't hear anything", description: "Tap the mic and start speaking." });
        setStatus("idle");
        return;
      }
      setStatus("transcribing");
      const preview = m.previewText;
      try {
        const text = await transcribeAudio(new Blob(chunks, { type: recorder.mimeType || mime || "audio/webm" }));
        // The accurate text replaces the live preview.
        if (text) onChange(join(base, text));
        else if (!preview)
          toast({ title: "Didn't catch that", description: "Please speak a little closer to the mic and try again." });
      } catch (err) {
        // The live preview is already in the box, so the user still has their words.
        const kept = preview ? " Your words are in the box — please check them before sending." : "";
        if (err.status === 429 || err.status === 413) {
          toast({ title: "Voice input", description: err.message + kept, variant: "destructive" });
        } else if (Recognition) {
          // Server engine is down — use the browser's for the rest of this visit.
          setMode("browser");
          toast({
            title: "Switched to basic voice mode",
            description: preview ? kept.trim() : "Please tap the mic and say that again.",
          });
        } else {
          toast({
            title: "Voice input failed",
            description: "Could not convert your voice to text. Please try again or type your answer.",
            variant: "destructive",
          });
        }
      }
      setStatus("idle");
    };
    m.timer = setTimeout(() => recorder.state === "recording" && recorder.stop(), MAX_RECORD_MS);
    mediaRef.current = m;
    recorder.start();
    setStatus("listening");
    startPreview(m, base);
    startSilenceWatch(m);
  };

  const stopServer = (discard) => {
    const m = mediaRef.current;
    if (!m) return;
    m.discard = discard;
    if (m.recorder.state !== "inactive") m.recorder.stop();
  };

  // ── browser engine ─────────────────────────────────────────────────────────────
  const startBrowser = () => {
    const base = valueRef.current;
    let kept = ""; // final text from sessions that already ended
    let restarts = 0;
    wantRef.current = true;
    // Stop by itself once the user pauses (or never starts), same as the server engine.
    const armPause = (ms) => {
      clearTimeout(pauseRef.current);
      pauseRef.current = setTimeout(() => wantRef.current && stopBrowser(false), ms);
    };
    armPause(NO_SPEECH_MS);

    const run = () => {
      const rec = new Recognition();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      let sessionFinal = "";
      rec.onresult = (e) => {
        if (recRef.current !== rec) return;
        let fin = "";
        let interim = "";
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) fin += " " + r[0].transcript;
          else interim += " " + r[0].transcript;
        }
        sessionFinal = fin;
        onChange(join(base, kept, fin, interim));
        armPause(SILENCE_MS);
      };
      rec.onerror = (e) => {
        if (e.error === "aborted" || e.error === "no-speech") return; // onend resumes
        wantRef.current = false;
        toast({
          title: "Voice input stopped",
          description:
            e.error === "not-allowed" || e.error === "service-not-allowed"
              ? "Allow microphone access for this site in your browser, then try again."
              : "Could not hear you clearly. Please try again or type your answer.",
          variant: "destructive",
        });
      };
      rec.onend = () => {
        if (recRef.current !== rec) return;
        kept = join(kept, sessionFinal);
        // Chrome ends the session on its own after a pause or about a minute. If the user
        // hasn't pressed stop, carry on instead of silently dropping what they say next.
        if (wantRef.current && restarts < MAX_RESTARTS) {
          restarts += 1;
          run();
          return;
        }
        recRef.current = null;
        wantRef.current = false;
        setStatus("idle");
      };
      try {
        rec.start();
      } catch {
        recRef.current = null;
        setStatus("idle");
        return;
      }
      recRef.current = rec;
    };

    run();
    if (recRef.current) setStatus("listening");
  };

  const stopBrowser = (discard) => {
    wantRef.current = false;
    clearTimeout(pauseRef.current);
    const rec = recRef.current;
    if (!rec) return;
    if (discard) {
      // abort() drops results still in flight, so a sent message is not refilled.
      recRef.current = null;
      rec.abort();
      setStatus("idle");
    } else {
      // stop() still delivers the last phrase, so the final words aren't lost; onend tidies up.
      rec.stop();
    }
  };

  // ── shared ─────────────────────────────────────────────────────────────────────
  const start = () => (mode === "server" ? startServer() : startBrowser());
  const stop = (discard = false) => {
    stopServer(discard);
    stopBrowser(discard);
  };

  useEffect(
    () => () => {
      wantRef.current = false;
      clearTimeout(pauseRef.current);
      recRef.current?.abort();
      recRef.current = null;
      const m = mediaRef.current;
      if (m) {
        m.discard = true;
        if (m.recorder.state !== "inactive") m.recorder.stop();
        releaseMedia();
      }
    },
    []
  );
  useEffect(() => {
    if (disabled && status === "listening") stop(true);
  }, [disabled]);
  useImperativeHandle(ref, () => ({ finish: () => stop(false) }));

  if (!mode) return null;

  const listening = status === "listening";
  const transcribing = status === "transcribing";
  const nextLang = LANGS[(LANGS.findIndex((l) => l.code === lang) + 1) % LANGS.length];

  return (
    <>
      {mode === "browser" && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setLang(nextLang.code)}
          disabled={disabled || listening}
          className="h-9 w-9 flex-shrink-0 rounded-lg px-0 text-xs font-semibold"
          title={`Voice language: ${lang === "hi-IN" ? "Hindi" : "English"} (tap to switch)`}
        >
          {LANGS.find((l) => l.code === lang).label}
        </Button>
      )}
      <Button
        type="button"
        variant={listening ? "destructive" : "outline"}
        size="icon"
        onClick={() => (listening ? stop(false) : start())}
        disabled={disabled || transcribing}
        className={`h-9 w-9 flex-shrink-0 rounded-lg ${listening ? "animate-pulse" : ""}`}
        title={transcribing ? "Converting to text…" : listening ? "Stop listening" : "Speak your answer"}
        aria-label={transcribing ? "Converting to text" : listening ? "Stop listening" : "Speak your answer"}
      >
        {transcribing ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : listening ? (
          <MicOff className="w-4 h-4" />
        ) : (
          <Mic className="w-4 h-4" />
        )}
      </Button>
    </>
  );
});

export default VoiceInputButton;
