import { useState } from "react";
import { X, FileDown, Copy, Check } from "lucide-react";
import CornerBrackets from "./CornerBrackets";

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
      ? "text-[#DC2626]"
      : report.peak_risk >= 30
      ? "text-[#D97706]"
      : "text-[#16A34A]";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Incident Report"
    >
      <div className="w-full max-w-2xl h-full bg-[#EDEDED] border-l-2 border-[#111111] flex flex-col overflow-hidden animate-slide-in">
        {/* Form Header */}
        <div className="px-5 py-4 bg-[#F7F7F7] border-b border-[#BDBDBD] flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 bg-[#FF6B1A] inline-block" />
              <span className="font-mono-label text-[12px] text-[#5E5E5E] font-semibold">
                CHAKRAVYUH AI · INCIDENT FORM
              </span>
            </div>
            <h2 className="font-display text-xl font-black text-[#111111] mt-0.5">
              FORENSIC AUDIT RECORD
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close incident report"
            className="p-2 bg-[#EDEDED] hover:bg-[#E4E4E4] border border-[#111111] text-[#111111] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Printed Form Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Verdict Box */}
          <div className="relative p-4 bg-[#F7F7F7] border border-[#BDBDBD]">
            <CornerBrackets markerCorner="top-right" />
            <div className="font-mono-label text-[12px] text-[#5E5E5E]">
              FINAL CLASSIFICATION
            </div>
            <div
              className={`font-display text-2xl sm:text-3xl font-black mt-1 leading-tight ${verdictColor}`}
            >
              {report.verdict}
            </div>
          </div>

          {/* Key Mono Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { label: "SESSION ID", value: report.session_id },
              { label: "PEAK RISK", value: `${report.peak_risk}/100` },
              { label: "FINAL RISK", value: `${report.final_risk}/100` },
              { label: "PII MASKED", value: String(report.pii_protected_count ?? 0) },
            ].map((m) => (
              <div
                key={m.label}
                className="p-3 bg-[#F7F7F7] border border-[#BDBDBD]"
              >
                <div className="font-mono-label text-[11px] text-[#5E5E5E]">
                  {m.label}
                </div>
                <div className="font-mono text-lg font-bold text-[#111111] mt-1">
                  {m.value}
                </div>
              </div>
            ))}
          </div>

          {/* Per-Call Breakdown */}
          {(report.calls || []).map((c) => (
            <div
              key={c.call_id}
              className="relative p-4 bg-[#F7F7F7] border border-[#BDBDBD] space-y-3"
            >
              <CornerBrackets size={8} />
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BDBDBD] pb-2">
                <span className="font-mono-label text-[12px] font-bold text-[#111111]">
                  CALL {c.call_number} · {c.caller_label} ({c.call_id})
                </span>
                <span className="font-mono text-[12px] font-bold text-[#111111]">
                  PEAK {c.peak_risk}/100 · {c.defense_tier}
                </span>
              </div>

              <div>
                <div className="font-mono-label text-[11px] text-[#5E5E5E] mb-1">
                  EXTRACTED IOCS
                </div>
                {c.extracted_iocs?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {c.extracted_iocs.map((ioc, i) => (
                      <span
                        key={i}
                        className="font-mono text-[12px] px-2 py-0.5 bg-[#EDEDED] border border-[#111111] text-[#111111]"
                      >
                        {ioc}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="font-mono text-[12px] text-[#5E5E5E]">
                    None captured
                  </p>
                )}
              </div>

              <div>
                <div className="font-mono-label text-[11px] text-[#5E5E5E] mb-1">
                  EVIDENCE TIMELINE
                </div>
                <div className="space-y-1.5">
                  {(c.evidence_ledger || []).map((e, idx) => (
                    <div
                      key={idx}
                      className="text-[13px] border-l-2 border-[#111111] pl-2.5"
                    >
                      <span className="font-mono text-[12px] font-bold mr-1.5">
                        T{e.turn} ({e.delta > 0 ? `+${e.delta}` : e.delta}):
                      </span>
                      <span className="font-semibold text-[#111111]">
                        {e.signal}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-[#F7F7F7] border-t border-[#BDBDBD] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#EDEDED] hover:bg-[#E4E4E4] border border-[#111111] font-mono-label text-[12px] font-semibold text-[#111111] cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#16A34A]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? "COPIED" : "COPY SUMMARY"}</span>
          </button>

          <button
            type="button"
            onClick={onDownloadMd}
            className="bp-btn-primary bp-btn-clip inline-flex items-center gap-1.5 px-4 py-2 font-mono-label text-[12px] font-bold cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>DOWNLOAD .MD</span>
          </button>
        </div>
      </div>
    </div>
  );
}
