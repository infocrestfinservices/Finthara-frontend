import React, { useEffect, useState } from "react";
import { History, ChevronDown, ChevronUp, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getVersions, downloadVersionExcel, downloadVersionWord } from "@/api/generationService";

/**
 * ReportVersions — every version of this report, each still downloadable.
 *
 * A regeneration keeps the report it replaces: v1 stays next to v2. Each row says what
 * that run changed (Excel / Word), the instruction it was given, which input figures
 * moved, and which AI calls it made — the audit trail of the regeneration. An older
 * version's files are rebuilt on the server from that version's own saved data, with no
 * AI call; the current version downloads through the normal buttons (onDownloadCurrent).
 *
 * Props:
 *   projectId          - the project
 *   refreshKey         - change it to reload the list (e.g. after a regeneration)
 *   onDownloadCurrent  - (kind: "excel" | "word") => void
 *   onError            - (err, kind) => void
 */
const TARGET_LABEL = {
  "excel,word": "Excel + Word",
  "word,excel": "Excel + Word",
  excel: "Excel only",
  word: "Word only",
  original: "Original report",
  edited: "Original report",
};

function when(iso) {
  if (!iso) return "";
  // The server stores UTC without a zone suffix.
  const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`);
  return d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric",
                                       hour: "numeric", minute: "2-digit" });
}

// How each point of the instruction came out (server: _checked_points).
const POINT_MARK = {
  done: { icon: "✓", label: "done", cls: "text-emerald-600" },
  partly: { icon: "◐", label: "partly done", cls: "text-amber-600" },
  "in Word": { icon: "✎", label: "written into the Word report", cls: "text-sky-600" },
  "not done": { icon: "✗", label: "not done", cls: "text-red-600" },
};

// "6 of 8 done · 1 in the Word report · 1 not done": the count a client checks first.
function pointSummary(points) {
  const n = { done: 0, partly: 0, "in Word": 0, "not done": 0 };
  for (const p of points) n[POINT_MARK[p.status] ? p.status : "not done"] += 1;
  const parts = [`${n.done} of ${points.length} done`];
  if (n["in Word"]) parts.push(`${n["in Word"]} in the Word report`);
  if (n.partly) parts.push(`${n.partly} partly done`);
  if (n["not done"]) parts.push(`${n["not done"]} not done`);
  return parts.join(" · ");
}

function cellName(key) {
  return String(key).split("!")[1] || key;
}

export default function ReportVersions({ projectId, refreshKey, onDownloadCurrent, onError }) {
  const [versions, setVersions] = useState([]);
  // Open by default: the downloads of every version stay in view.
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(null);       // "3-excel" etc.

  useEffect(() => {
    let cancelled = false;
    // Oldest first: Version 1 on top, each regeneration listed under it.
    getVersions(projectId).then((v) => !cancelled
      && setVersions([...(v || [])].sort((a, b) => a.version - b.version)));
    return () => { cancelled = true; };
  }, [projectId, refreshKey]);

  // One version is just "the report": the panel earns its place from the second one.
  if (versions.length < 2) return null;

  const download = async (v, kind) => {
    if (v.is_current) return onDownloadCurrent?.(kind);
    if (busy) return;
    setBusy(`${v.version}-${kind}`);
    try {
      if (kind === "word") await downloadVersionWord(projectId, v.version);
      else await downloadVersionExcel(projectId, v.version);
    } catch (err) {
      onError?.(err, kind);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="bg-card border rounded-xl mt-4">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-5 py-3 text-left"
      >
        <span className="flex items-center gap-2 text-sm font-semibold">
          <History className="w-4 h-4" />
          Report versions ({versions.length})
          <span className="text-xs font-normal text-muted-foreground">
            — every earlier version is kept and can still be downloaded
          </span>
        </span>
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {open && (
        <div className="border-t divide-y">
          {versions.map((v) => {
            const cells = Object.entries(v.changed_cells || {});
            return (
              <div key={v.version} className="px-5 py-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold">Version {v.version}</span>
                      {v.is_current && (
                        <span className="text-[11px] rounded-full bg-primary/10 text-primary px-2 py-0.5">
                          Current
                        </span>
                      )}
                      <span className="text-[11px] rounded-full bg-muted px-2 py-0.5">
                        {TARGET_LABEL[v.targets] || v.targets}
                      </span>
                      <span className="text-xs text-muted-foreground">{when(v.created_at)}</span>
                    </div>
                    {v.based_on && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Regenerated from version {v.based_on}
                      </p>
                    )}
                    {v.instructions && (
                      <p className="text-xs mt-1">
                        <span className="text-muted-foreground">Asked for: </span>
                        “{v.instructions}”
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <Button size="sm" variant="outline" className="gap-1.5"
                            disabled={!!busy} onClick={() => download(v, "excel")}>
                      {busy === `${v.version}-excel`
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <FileSpreadsheet className="w-3.5 h-3.5" />}
                      Excel
                    </Button>
                    <Button size="sm" variant="outline" className="gap-1.5"
                            disabled={!!busy} onClick={() => download(v, "word")}>
                      {busy === `${v.version}-word`
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <FileText className="w-3.5 h-3.5" />}
                      Word
                    </Button>
                  </div>
                </div>

                {(v.points || []).length > 0 && (
                  <details open className="mt-2 rounded-md border bg-muted/30 px-3 py-2">
                    <summary className="text-xs font-semibold cursor-pointer select-none">
                      Your instruction, point by point: {pointSummary(v.points)}
                    </summary>
                    <ul className="space-y-1 mt-1">
                      {v.points.map((p, i) => {
                        const mark = POINT_MARK[p.status] || POINT_MARK["not done"];
                        return (
                          <li key={i} className="text-xs flex gap-2">
                            <span className={`font-bold flex-shrink-0 ${mark.cls}`}
                                  title={mark.label}>{mark.icon}</span>
                            <span>
                              {p.point}
                              <span className="text-muted-foreground"> — {mark.label}</span>
                              {(p.cells || []).length > 0 && (
                                <span className="text-muted-foreground">
                                  {" "}({p.cells.map(cellName).join(", ")})
                                </span>
                              )}
                              {p.reason && p.status !== "done" && (
                                <span className="block text-muted-foreground">{p.reason}</span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                )}

                {(cells.length > 0 || (v.notes || []).length > 0 || (v.ai_calls || []).length > 0) && (
                  <div className="mt-2 space-y-1 text-xs">
                    {cells.length > 0 && (
                      <div>
                        <span className="text-muted-foreground">Figures changed: </span>
                        {cells.slice(0, 8).map(([k, c], i) => (
                          <span key={k}>
                            {i > 0 && "; "}
                            {cellName(k)} {String(c.from ?? "—")} → {String(c.to)}
                            {c.by === "you" ? " (edited by you)" : ""}
                          </span>
                        ))}
                        {cells.length > 8 && ` and ${cells.length - 8} more`}
                      </div>
                    )}
                    {(v.notes || []).map((n, i) => (
                      <div key={i} className="text-muted-foreground">{n}</div>
                    ))}
                    {(v.ai_calls || []).length > 0 && (
                      <div className="text-muted-foreground">
                        AI used: {v.ai_calls.join(" · ")}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
