import { useEffect, useState, useCallback } from "react";
import { Search, Trash2, Download, ExternalLink, History } from "lucide-react";
import Cell from "./Cell";
import { apiFetch, AuthError } from "../utils/api";

const TIER_BADGES = {
  OBSERVE: "bg-[#16A34A]/15 text-[#16A34A] border-[#16A34A]",
  NUDGE: "bg-[#D97706]/15 text-[#D97706] border-[#D97706]",
  INTERVENE: "bg-[#DC2626]/15 text-[#DC2626] border-[#DC2626]",
  BAIT: "bg-[#7C3AED]/15 text-[#7C3AED] border-[#7C3AED]",
};

export default function HistoryView({ onOpenSession, onNavigate }) {
  const [sessions, setSessions] = useState([]);
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState("");
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (tier) params.set("tier", tier);
      const res = await apiFetch(`/api/sessions?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions || []);
      }
    } catch (err) {
      if (err instanceof AuthError) {
        setAuthError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [search, tier]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleDelete = async (sessionId) => {
    try {
      const res = await apiFetch(`/api/session/${sessionId}`, {
        method: "DELETE",
        sessionId,
      });
      if (res.ok) setSessions((prev) => prev.filter((s) => s.session_id !== sessionId));
    } catch (err) {
      if (err instanceof AuthError) setAuthError(err.message);
    }
  };

  const handleDownload = async (sessionId) => {
    try {
      const res = await apiFetch(`/api/session/${sessionId}/report`, {
        sessionId,
      });
      if (!res.ok) return;
      const data = await res.json();
      const blob = new Blob([data.summary_markdown || ""], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `chakravyuh-incident-${sessionId}.md`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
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
        <Cell raised className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-mono-label text-[14px] font-bold text-[#111111] flex items-center gap-2">
              <History className="w-4 h-4 text-[#FF6B1A]" />
              <span>INCIDENT &amp; SESSION HISTORY</span>
            </h2>
            <p className="text-[13px] text-[#5E5E5E] mt-0.5">
              Persisted call simulations, verdicts, and downloadable forensic logs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#5E5E5E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, caller, IOC..."
                className="pl-8 pr-3 py-1.5 bg-white border border-[#111111] text-[13px] text-[#111111] placeholder:text-[#5E5E5E]"
              />
            </div>

            <select
              value={tier}
              onChange={(e) => setTier(e.target.value)}
              className="px-3 py-1.5 bg-white border border-[#111111] font-mono-label text-[12px] font-semibold text-[#111111] cursor-pointer"
            >
              <option value="">ALL TIERS</option>
              <option value="OBSERVE">OBSERVE</option>
              <option value="NUDGE">NUDGE</option>
              <option value="INTERVENE">INTERVENE</option>
              <option value="BAIT">BAIT</option>
            </select>
          </div>
        </Cell>

        <Cell brackets>
          {loading ? (
            <div className="p-8 text-center font-mono text-[12px] text-[#5E5E5E]">
              LOADING PERSISTED SESSIONS...
            </div>
          ) : sessions.length === 0 ? (
            <div className="p-10 text-center space-y-1">
              <p className="font-mono-label text-[12px] font-bold text-[#111111]">NO MATCHING SESSIONS FOUND</p>
              <p className="text-[13px] text-[#5E5E5E]">Run a call in the Simulator or clear your filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto bg-[#F7F7F7]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#BDBDBD] bg-[#EDEDED] font-mono-label text-[11px] text-[#5E5E5E]">
                    <th className="py-3 px-4">SESSION</th>
                    <th className="py-3 px-4">CALLER</th>
                    <th className="py-3 px-4">TIER</th>
                    <th className="py-3 px-4">RISK (PEAK)</th>
                    <th className="py-3 px-4">PII / IOCS</th>
                    <th className="py-3 px-4">VERDICT</th>
                    <th className="py-3 px-4 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#BDBDBD] text-[13px]">
                  {sessions.map((s) => (
                    <tr key={s.session_id} className="hover:bg-white">
                      <td className="py-3 px-4 font-mono text-[#5E5E5E]">#{s.session_id}</td>
                      <td className="py-3 px-4 font-semibold text-[#111111]">
                        {s.caller_label} <span className="font-mono text-[11px] text-[#5E5E5E]">({s.turn}T)</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`font-mono-label text-[10px] font-bold px-2 py-0.5 border ${TIER_BADGES[s.defense_tier] || TIER_BADGES.OBSERVE}`}>
                          {s.defense_tier}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-[#111111]">
                        {s.risk_score} <span className="text-[#5E5E5E] font-normal">({s.peak_risk})</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-[#5E5E5E]">
                        {s.pii_protected_total} PII · {s.ioc_count} IOC
                      </td>
                      <td className="py-3 px-4 text-[#5E5E5E] max-w-xs truncate">{s.verdict}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenSession(s.session_id)}
                            title="Open in Simulator"
                            className="p-1.5 bg-[#EDEDED] hover:bg-[#FF6B1A] border border-[#111111] text-[#111111] cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(s.session_id)}
                            title="Download Incident Report"
                            className="p-1.5 bg-[#EDEDED] hover:bg-white border border-[#111111] text-[#111111] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(s.session_id)}
                            title="Delete Session"
                            className="p-1.5 bg-[#EDEDED] hover:bg-[#DC2626] hover:text-white border border-[#111111] text-[#111111] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Cell>
      </div>
    </div>
  );
}
