import { useState } from "react";
import { X, FileDown, Copy, Check, ShieldCheck } from "lucide-react";
import SectionLabel from "./SectionLabel";

export default function IncidentReportModal({
  report,
  isOpen,
  onClose,
  onDownloadMd,
}) {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !report) return null;

  const handleCopy = () => {
    navigator.clipboard?.writeText(report.summary_markdown || "");
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const verdictColor =
    report.peak_risk >= 60
      ? "text-amber-400"
      : report.peak_risk >= 30
      ? "text-cyan-300"
      : "text-cyan-400";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Incident Report"
    >
      <div className="w-full max-w-2xl h-full bg-zinc-900 border-l border-zinc-800 flex flex-col overflow-hidden animate-fade-slide shadow-2xl">
        {/* Header */}
        <div className="px-4 py-3 bg-zinc-950/90 border-b border-zinc-800 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
              <SectionLabel label="Chakravyuh AI forensic audit record" />
            </div>
            <h2 className="font-display text-lg font-semibold text-zinc-100 mt-0.5">
              Incident report
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close incident report"
            className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-100 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Verdict Box */}
          <div className="p-4 rounded-lg bg-zinc-950/80 border border-zinc-800">
            <SectionLabel label="Final classification" />
            <div
              className={`font-display text-xl sm:text-2xl font-semibold mt-1 leading-tight ${verdictColor}`}
            >
              {report.verdict}
            </div>
          </div>

          {/* Key Mono Metrics */}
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

          {/* Per-Call Breakdown */}
          {(report.calls || []).map((c) => (
            <div
              key={c.call_id}
              className="p-4 rounded-lg bg-zinc-950/75 border border-zinc-800 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2">
                <span className="text-xs font-semibold text-cyan-300">
                  Call {c.call_number} ({c.caller_label})
                </span>
                <span className="font-mono text-xs font-semibold text-zinc-100">
                  Peak {c.peak_risk}/100 · {c.defense_tier}
                </span>
              </div>

              <div>
                <SectionLabel label="Extracted IOCs" />
                {c.extracted_iocs?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {c.extracted_iocs.map((ioc, i) => (
                      <span
                        key={i}
                        className="font-mono text-xs px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-cyan-300"
                      >
                        {ioc}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="font-mono text-xs text-zinc-400 mt-1">
                    None captured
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

        {/* Footer Actions */}
        <div className="px-4 py-3 bg-zinc-950/90 border-t border-zinc-800 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-100 cursor-pointer transition-colors"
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
            onClick={onDownloadMd}
            className="ai-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Download .md</span>
          </button>
        </div>
      </div>
    </div>
  );
}
