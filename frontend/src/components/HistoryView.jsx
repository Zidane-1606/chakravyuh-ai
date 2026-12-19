import { useEffect, useState, useCallback } from "react";
import { Search, Trash2, Download, ExternalLink, History } from "lucide-react";
import Cell from "./Cell";
import SectionLabel from "./SectionLabel";
import { apiFetch, AuthError } from "../utils/api";

const TIER_BADGES = {
  OBSERVE: "bg-cyan-500/15 text-cyan-300 border-cyan-500/45",
  NUDGE: "bg-cyan-500/15 text-cyan-200 border-cyan-400/50",
  INTERVENE: "bg-amber-500/15 text-amber-300 border-amber-500/45",
  BAIT: "bg-red-500/15 text-red-300 border-red-500/45",
};

export default function HistoryView({ onOpenSession, onNavigate }) {
  const [sessions, setSessions] = useState([]);
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState("");
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const fetchSessions = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (tier) params.set("tier", tier);
      const res = await apiFetch(`/api/sessions?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions || []);
        setAuthError(null);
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
      if (res.ok)
        setSessions((prev) => prev.filter((s) => s.session_id !== sessionId));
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
      const blob = new Blob([data.summary_markdown || ""], {
        type: "text/markdown;charset=utf-8",
      });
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
              <History className="w-4 h-4 text-cyan-400" />
              <SectionLabel label="Session history archive" />
            </div>
            <p className="text-[13px] text-zinc-300 mt-1">
              Persistent SQLite log of every simulated call, risk score, and
              captured IOC.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, caller, IOC..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-[13px] text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <select
              value={tier}
              onChange={(e) => setTier(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-cyan-500 cursor-pointer"
            >
              <option value="">All tiers</option>
              <option value="OBSERVE">Observe</option>
              <option value="NUDGE">Nudge</option>
              <option value="INTERVENE">Intervene</option>
              <option value="BAIT">Bait</option>
            </select>
          </div>
        </Cell>

        <Cell className="overflow-hidden">
          {loading ? (
            <div className="p-8 font-mono text-xs text-zinc-300">
              Loading archive...
            </div>
          ) : sessions.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <p className="text-xs font-semibold text-cyan-300">
                No matching sessions
              </p>
              <p className="text-[13px] text-zinc-300">
                Try clearing filters or run a caller simulation first.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-950/60 text-xs font-medium text-zinc-300">
                    <th className="py-3 px-4">Session</th>
                    <th className="py-3 px-4">Caller</th>
                    <th className="py-3 px-4">Tier</th>
                    <th className="py-3 px-4">Peak / Final</th>
                    <th className="hidden lg:table-cell py-3 px-4">Turns</th>
                    <th className="hidden lg:table-cell py-3 px-4">IOCs</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800 text-[13px]">
                  {sessions.map((s) => (
                    <tr
                      key={s.session_id}
                      className="hover:bg-zinc-800/45 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-cyan-300">
                        #{s.session_id}
                      </td>
                      <td className="py-3 px-4 font-medium text-zinc-100">
                        {s.caller_label}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                            TIER_BADGES[s.defense_tier] || TIER_BADGES.OBSERVE
                          }`}
                        >
                          {s.defense_tier}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-zinc-100">
                        {s.peak_risk} / {s.risk_score}
                      </td>
                      <td className="hidden lg:table-cell py-3 px-4 font-mono text-xs text-zinc-300">
                        {s.turn}
                      </td>
                      <td className="hidden lg:table-cell py-3 px-4 font-mono text-xs text-zinc-300">
                        {s.ioc_count ?? (s.extracted_iocs?.length || 0)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenSession(s.session_id)}
                            title="Open in Live Monitoring"
                            className="p-1.5 rounded-lg bg-zinc-950 hover:bg-cyan-500/20 border border-zinc-800 text-cyan-300 cursor-pointer transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(s.session_id)}
                            title="Download .md report"
                            className="p-1.5 rounded-lg bg-zinc-950 hover:bg-cyan-500/20 border border-zinc-800 text-cyan-300 cursor-pointer transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(s.session_id)}
                            title="Delete session"
                            className="p-1.5 rounded-lg bg-zinc-950 hover:bg-red-500/20 border border-zinc-800 text-zinc-400 hover:text-red-400 cursor-pointer transition-colors"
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
