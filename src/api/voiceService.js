/**
 * Voice Service — server-side transcription for the chat's mic button.
 * See backend/routers/voice_router.py.
 */
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://127.0.0.1:8000";

function authHeaders() {
  const token = localStorage.getItem("rc_auth_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** True when the server can transcribe (OpenAI key set and the feature switched on). */
export async function voiceServerEnabled() {
  try {
    const res = await fetch(`${BACKEND_URL}/voice/status`, { headers: authHeaders() });
    if (!res.ok) return false;
    const data = await res.json();
    return !!data?.enabled;
  } catch {
    return false;
  }
}

/**
 * Send a recorded clip; resolves to the text. Rejects with an Error whose `status` is the
 * HTTP status (0 for a network failure) so the caller can tell "slow down" from "broken".
 */
export async function transcribeAudio(blob) {
  const type = (blob.type || "audio/webm").split(";")[0];
  const ext = type.includes("mp4") ? "mp4" : type.includes("ogg") ? "ogg" : "webm";
  const form = new FormData();
  form.append("audio", new File([blob], `clip.${ext}`, { type }));

  let res;
  try {
    res = await fetch(`${BACKEND_URL}/voice/transcribe`, {
      method: "POST",
      headers: authHeaders(),
      body: form,
    });
  } catch {
    const err = new Error("Network error");
    err.status = 0;
    throw err;
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const err = new Error(data?.detail || `Transcription failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  return (data?.text || "").trim();
}
