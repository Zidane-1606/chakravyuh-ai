import { useEffect, useState } from "react";
import { Radar, Globe, Copy, Check } from "lucide-react";
import Cell from "./Cell";
import { apiFetch, AuthError } from "../utils/api";

export default function IntelView({ onOpenSession, onNavigate }) {
  const [data, setData] = useState({ ioc_records: [], web_intel_records: [] });
  const [loading, setLoading] = useState(true);
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setAuthError(null);
      try {
        const res = await apiFetch("/api/intel");
        if (res.ok) {
          const json = await res.json();
          if (active) setData(json);
        }
      } catch (err) {
        if (active && err instanceof AuthError) {
          setAuthError(err.message);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const copyText = (text, key) => {
    navigator.clipboard?.writeText(text);
    setCopiedIdx(key);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        {authError && (
          <div className="p-3.5 bg-[#DC2626] text-white border border-[#111111] flex items-center justify-between gap-3">
            <span className="font-mono text-[12px] font-bold">
              AUTH REQUIRED: {authError}
            </span>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate("settings")}
                className="px-3 py-1 bg-white text-[#111111] border border-[#111111] font-mono-label text-[11px] font-bold cursor-pointer"
              >
                ENTER ADMIN KEY
              </button>
            )}
          </div>
        )}
        <Cell raised className="p-4">
          <h2 className="font-mono-label text-[14px] font-bold text-[#111111] flex items-center gap-2">
            <Radar className="w-4 h-4 text-[#FF6B1A]" />
            <span>THREAT INTEL &amp; IOC VAULT</span>
          </h2>
          <p className="text-[13px] text-[#5E5E5E] mt-0.5">
            Aggregated scammer UPI handles, phishing domains, tactics, and simulated threat forensics across all recorded calls.
          </p>
        </Cell>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Cell brackets className="flex flex-col">
            <div className="px-4 py-3 border-b border-[#BDBDBD] bg-[#F7F7F7] flex items-center justify-between">
              <span className="font-mono-label text-[12px] font-bold text-[#111111]">
                EXTRACTED IOCS ({data.ioc_records.length})
              </span>
              <span className="font-mono text-[11px] text-[#5E5E5E]">UPI · URLS · TACTICS</span>
            </div>

            <div className="divide-y divide-[#BDBDBD] max-h-[520px] overflow-y-auto bg-[#F7F7F7]">
              {loading ? (
                <div className="p-6 font-mono text-[12px] text-[#5E5E5E]">LOADING IOCS...</div>
              ) : data.ioc_records.length === 0 ? (
                <div className="p-8 text-center font-mono text-[12px] text-[#5E5E5E]">
                  No IOCs captured yet. Run a scammer simulation to populate the vault.
                </div>
              ) : (
                data.ioc_records.map((item, idx) => (
                  <div
                    key={`${item.session_id}-${idx}`}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="font-mono text-[12px] font-bold text-[#DC2626] break-all">
                        {item.ioc}
                      </p>
                      <p className="font-mono text-[11px] text-[#5E5E5E]">
                        SESSION{" "}
                        <button
                          type="button"
                          onClick={() => onOpenSession(item.session_id)}
                          className="text-[#FF6B1A] font-bold hover:underline cursor-pointer"
                        >
                          #{item.session_id}
                        </button>{" "}
                        · {item.caller_label} · PEAK {item.peak_risk}/100
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(item.ioc, `ioc-${idx}`)}
                      className="p-1.5 bg-[#EDEDED] hover:bg-white border border-[#111111] text-[#111111] shrink-0 cursor-pointer"
                      title="Copy IOC"
                    >
                      {copiedIdx === `ioc-${idx}` ? (
                        <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                ))
              )}
            </div>
          </Cell>

          <Cell brackets className="flex flex-col">
            <div className="px-4 py-3 border-b border-[#BDBDBD] bg-[#F7F7F7] flex items-center justify-between">
              <span className="font-mono-label text-[12px] font-bold text-[#111111] flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#FF6B1A]" />
                <span>SIMULATED THREAT INTEL ({data.web_intel_records.length})</span>
              </span>
              <span className="font-mono text-[11px] text-[#5E5E5E]">URL &amp; POLICY CHECKS</span>
            </div>

            <div className="divide-y divide-[#BDBDBD] max-h-[520px] overflow-y-auto bg-[#F7F7F7]">
              {loading ? (
                <div className="p-6 font-mono text-[12px] text-[#5E5E5E]">LOADING THREAT INTEL...</div>
              ) : data.web_intel_records.length === 0 ? (
                <div className="p-8 text-center font-mono text-[12px] text-[#5E5E5E]">
                  No external URLs or brand-policy probes triggered yet.
                </div>
              ) : (
                data.web_intel_records.map((w, idx) => (
                  <div key={`${w.session_id}-w-${idx}`} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[12px] font-bold text-[#111111]">
                        {w.verdict || w.entity || w.url || "Web Check"}
                      </span>
                      <span className="font-mono text-[11px] px-2 py-0.5 bg-[#EDEDED] border border-[#111111] text-[#111111]">
                        {w.provider || "Simulated Threat Intel"}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#111111] leading-snug">{w.summary}</p>
                    <div className="font-mono text-[11px] text-[#5E5E5E]">
                      SESSION{" "}
                      <button
                        type="button"
                        onClick={() => onOpenSession(w.session_id)}
                        className="text-[#FF6B1A] font-bold hover:underline cursor-pointer"
                      >
                        #{w.session_id}
                      </button>{" "}
                      · TURN {w.turn || "-"}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Cell>
        </div>
      </div>
    </div>
  );
}
