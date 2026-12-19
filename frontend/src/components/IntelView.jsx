import { useEffect, useState } from "react";
import { Radar, Globe, Copy, Check } from "lucide-react";
import Cell from "./Cell";
import SectionLabel from "./SectionLabel";
import { apiFetch, AuthError } from "../utils/api";

export default function IntelView({ onOpenSession, onNavigate }) {
  const [data, setData] = useState({ ioc_records: [], web_intel_records: [] });
  const [loading, setLoading] = useState(true);
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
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

        <Cell className="p-4">
          <div className="flex items-center gap-2">
            <Radar className="w-4 h-4 text-cyan-400" />
            <SectionLabel label="Threat intelligence & IOC vault" />
          </div>
          <p className="text-[13px] text-zinc-300 mt-1">
            Aggregated scammer UPI handles, phishing domains, tactics, and
            simulated threat forensics across all recorded calls.
          </p>
        </Cell>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Cell className="flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
              <SectionLabel
                label="Extracted IOCs"
                meta={`${data.ioc_records.length} logged`}
              />
              <span className="font-mono text-xs text-zinc-400">
                UPI, URLs, tactics
              </span>
            </div>

            <div className="divide-y divide-zinc-800 max-h-[520px] overflow-y-auto">
              {loading ? (
                <div className="p-6 font-mono text-xs text-zinc-300">
                  Loading IOCs...
                </div>
              ) : data.ioc_records.length === 0 ? (
                <div className="p-8 text-center font-mono text-xs text-zinc-300">
                  No IOCs captured yet. Run a scammer simulation to populate the
                  vault.
                </div>
              ) : (
                data.ioc_records.map((item, idx) => (
                  <div
                    key={`${item.session_id}-${idx}`}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-zinc-800/45 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="font-mono text-xs font-semibold text-amber-400 break-all">
                        {item.ioc}
                      </p>
                      <p className="font-mono text-xs text-zinc-400">
                        Session{" "}
                        <button
                          type="button"
                          onClick={() => onOpenSession(item.session_id)}
                          className="underline text-cyan-300 hover:text-cyan-200 cursor-pointer"
                        >
                          #{item.session_id}
                        </button>{" "}
                        ({item.caller_label})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(item.ioc, `ioc-${idx}`)}
                      className="p-1.5 rounded-lg bg-zinc-950 hover:bg-cyan-500/20 border border-zinc-800 text-cyan-300 cursor-pointer shrink-0 transition-colors"
                    >
                      {copiedIdx === `ioc-${idx}` ? (
                        <Check className="w-3.5 h-3.5 text-cyan-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                ))
              )}
            </div>
          </Cell>

          <Cell className="flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-3.5 h-3.5 text-cyan-400" />
                <SectionLabel
                  label="Simulated threat intel"
                  meta={`${data.web_intel_records.length} checks`}
                />
              </div>
              <span className="font-mono text-xs text-zinc-400">
                Sandboxed
              </span>
            </div>

            <div className="divide-y divide-zinc-800 max-h-[520px] overflow-y-auto">
              {loading ? (
                <div className="p-6 font-mono text-xs text-zinc-300">
                  Loading intel...
                </div>
              ) : data.web_intel_records.length === 0 ? (
                <div className="p-8 text-center font-mono text-xs text-zinc-300">
                  No suspicious domains sandboxed yet. Use &ldquo;Inject
                  Fake-Courier Scam&rdquo; in Live Monitoring.
                </div>
              ) : (
                data.web_intel_records.map((item, idx) => (
                  <div key={`${item.session_id}-${idx}`} className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/40">
                        {item.verdict || item.status || "Flagged"}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenSession(item.session_id)}
                        className="font-mono text-xs underline text-cyan-300 hover:text-cyan-200 cursor-pointer"
                      >
                        #{item.session_id}
                      </button>
                    </div>
                    {item.url && (
                      <p className="font-mono text-xs text-cyan-300 break-all">
                        {item.url}
                      </p>
                    )}
                    <p className="text-[13px] text-zinc-300 leading-relaxed">
                      {item.summary}
                    </p>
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
