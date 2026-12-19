import { useEffect, useState } from "react";
import {
  FileText,
  FileDown,
  Copy,
  Check,
  ShieldAlert,
  ExternalLink,
} from "lucide-react";
import Cell from "./Cell";
import SectionLabel from "./SectionLabel";
import { apiFetch, AuthError } from "../utils/api";

const TIER_STYLES = {
  OBSERVE: "text-cyan-300 border-cyan-500/45 bg-cyan-500/10",
  NUDGE: "text-cyan-200 border-cyan-400/50 bg-cyan-500/15",
  INTERVENE: "text-amber-300 border-amber-500/45 bg-amber-500/15",
  BAIT: "text-red-300 border-red-500/45 bg-red-500/15",
};

export default function ReportsView({
  currentSessionId,
  onOpenSession,
  onNavigate,
}) {
  const [sessions, setSessions] = useState([]);
  const [selectedId, setSelectedId] = useState(currentSessionId || "");
  const [report, setReport] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingReport, setLoadingReport] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadSessions() {
      try {
        const res = await apiFetch("/api/sessions?limit=30");
        if (res.ok) {
          const data = await res.json();
          if (!active) return;
          const list = data.sessions || [];
          setSessions(list);
          setSelectedId((prev) => prev || currentSessionId || list[0]?.session_id || "");
        }
      } catch (err) {
        if (active && err instanceof AuthError) {
          setAuthError(err.message);
        }
      } finally {
        if (active) setLoadingList(false);
      }
    }
    loadSessions();
    return () => {
      active = false;
    };
  }, [currentSessionId]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    async function loadReport() {
      try {
        const res = await apiFetch(`/api/session/${selectedId}/report`, {
          sessionId: selectedId,
        });
        if (res.ok) {
          const data = await res.json();
          if (active) setReport(data);
        }
      } catch (err) {
        if (active && err instanceof AuthError) {
          setAuthError(err.message);
        }
      } finally {
        if (active) setLoadingReport(false);
      }
    }
    loadReport();
    return () => {
      active = false;
    };
  }, [selectedId]);

  const handleSelectSession = (sid) => {
    setLoadingReport(true);
    setSelectedId(sid);
  };

  const handleCopy = () => {
    if (!report?.summary_markdown) return;
    navigator.clipboard?.writeText(report.summary_markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!report) return;
    const blob = new Blob([report.summary_markdown || ""], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `chakravyuh-incident-${report.session_id}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        {authError && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/45 text-zinc-100 flex items-center justify-between gap-3">
            <span className="font-mono text-xs font-medium">
              Auth required: {authError}
            </span>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate("settings")}
                className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-semibold text-cyan-400 cursor-pointer"
              >
                Enter admin key
              </button>
            )}
          </div>
        )}

        <Cell className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-cyan-400" />
              <SectionLabel label="Incident reports" />
            </div>
            <h2 className="font-display text-xl font-semibold text-zinc-100 mt-1">
              Auditable forensic records
            </h2>
            <p className="text-[13px] text-zinc-300 mt-0.5">
              Inspect per-call risk verdicts, captured IOCs, PII redaction counts, and export Markdown reports.
            </p>
          </div>
          {report && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-100 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-cyan-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-cyan-300" />
                )}
                <span>{copied ? "Copied" : "Copy summary"}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="ai-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Download .md</span>
              </button>
            </div>
          )}
        </Cell>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Session Selector */}
          <Cell className="md:col-span-5 lg:col-span-4 flex flex-col max-h-[640px]">
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
              <SectionLabel
                label="Recorded sessions"
                meta={`${sessions.length} total`}
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-800">
              {loadingList ? (
                <div className="p-4 font-mono text-xs text-zinc-300">
                  Loading sessions...
                </div>
              ) : sessions.length === 0 ? (
                <div className="p-6 text-center font-mono text-xs text-zinc-300">
                  No sessions available yet.
                </div>
              ) : (
                sessions.map((s) => {
                  const active = s.session_id === selectedId;
                  return (
                    <button
                      key={s.session_id}
                      type="button"
                      onClick={() => handleSelectSession(s.session_id)}
                      className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                        active
                          ? "bg-cyan-500/10 border-l-2 border-l-cyan-400"
                          : "hover:bg-zinc-800/45"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-cyan-300">
                          #{s.session_id}
                        </span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded-md border font-medium ${
                            TIER_STYLES[s.defense_tier] || TIER_STYLES.OBSERVE
                          }`}
                        >
                          {s.defense_tier}
                        </span>
                      </div>
                      <div className="text-[13px] font-medium text-zinc-100 mt-1 truncate">
                        {s.caller_label}
                      </div>
                      <div className="font-mono text-xs text-zinc-400 mt-0.5">
                        Peak {s.peak_risk}/100 · {s.turn} turns
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </Cell>

          {/* Report Details */}
          <Cell className="md:col-span-7 lg:col-span-8 p-4 space-y-4">
            {loadingReport || !report ? (
              <div className="py-16 text-center font-mono text-xs text-zinc-300">
                {selectedId
                  ? "Generating structured forensic report..."
                  : "Select a session to view its incident report."}
              </div>
            ) : (
              <>
                <div className="p-4 rounded-lg bg-zinc-950/80 border border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <SectionLabel label="Session classification" />
                    <div className="font-display text-xl font-semibold text-zinc-100 mt-1">
                      {report.verdict}
                    </div>
                  </div>
                  {onOpenSession && (
                    <button
                      type="button"
                      onClick={() => onOpenSession(report.session_id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-cyan-300 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open in monitor</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: "Session ID", value: report.session_id },
                    { label: "Peak risk", value: `${report.peak_risk}/100` },
                    { label: "Final risk", value: `${report.final_risk}/100` },
                    {
                      label: "PII masked",
                      value: String(report.pii_protected_count ?? 0),
                    },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800"
                    >
                      <SectionLabel label={m.label} />
                      <div className="font-mono text-base font-semibold text-zinc-100 mt-1">
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-3">
                  {(report.calls || []).map((c) => (
                    <div
                      key={c.call_id}
                      className="p-4 rounded-lg bg-zinc-950/75 border border-zinc-800 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2">
                        <span className="text-xs font-semibold text-cyan-300">
                          Call {c.call_number} ({c.caller_label})
                        </span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded-md border font-medium ${
                            TIER_STYLES[c.defense_tier] || TIER_STYLES.OBSERVE
                          }`}
                        >
                          Peak {c.peak_risk}/100 · {c.defense_tier}
                        </span>
                      </div>

                      <div>
                        <SectionLabel label="Extracted IOCs" />
                        {c.extracted_iocs?.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {c.extracted_iocs.map((ioc, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-100"
                              >
                                <ShieldAlert className="w-3 h-3 text-amber-400" />
                                {ioc}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="font-mono text-xs text-zinc-400 mt-1">
                            No IOCs detected
                          </p>
                        )}
                      </div>

                      <div>
                        <SectionLabel label="Evidence timeline" />
                        <div className="space-y-1.5 mt-1.5">
                          {(c.evidence_ledger || []).map((e, idx) => (
                            <div
                              key={idx}
                              className="text-[13px] border-l-2 border-cyan-500/50 pl-3 py-0.5"
                            >
                              <span className="font-mono text-xs font-semibold text-cyan-300 mr-1.5">
                                T{e.turn} ({e.delta > 0 ? `+${e.delta}` : e.delta}):
                              </span>
                              <span className="text-zinc-200">{e.signal}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Cell>
        </div>
      </div>
    </div>
  );
}
