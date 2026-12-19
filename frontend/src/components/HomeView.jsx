import { useEffect, useState } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  Activity,
  Lock,
  Radar,
  Play,
  ArrowRight,
  Clock,
} from "lucide-react";
import Cell from "./Cell";
import NeuralFace from "./NeuralFace";
import SectionLabel from "./SectionLabel";
import { apiFetch, AuthError } from "../utils/api";

const TIER_BADGES = {
  OBSERVE: "bg-cyan-500/15 text-cyan-300 border-cyan-500/45",
  NUDGE: "bg-cyan-500/15 text-cyan-200 border-cyan-400/50",
  INTERVENE: "bg-amber-500/15 text-amber-300 border-amber-500/45",
  BAIT: "bg-red-500/15 text-red-300 border-red-500/45",
};

const TIER_LIST = [
  {
    tier: "Observe",
    key: "OBSERVE",
    range: "0–29",
    desc: "Passive call verification. Zero interruption.",
    color: "#06B6D4",
  },
  {
    tier: "Nudge",
    key: "NUDGE",
    range: "30–59",
    desc: "Private advisor banner with safe reply chips.",
    color: "#22D3EE",
  },
  {
    tier: "Intervene",
    key: "INTERVENE",
    range: "60–84",
    desc: "Suspicious activity pause & explicit consent gate.",
    color: "#F59E0B",
  },
  {
    tier: "Bait",
    key: "BAIT",
    range: "85–100",
    desc: "Consent-gated decoy Ramesh stalls & extracts IOCs.",
    color: "#EF4444",
  },
];

export default function HomeView({
  orderContext,
  defenseTier = "OBSERVE",
  riskScore = 10,
  isSending = false,
  onLaunchSimulator,
  onRunFullDemo,
  onOpenSession,
  onNavigate,
}) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await apiFetch("/api/dashboard/stats");
        if (res.ok) {
          const data = await res.json();
          if (active) setStats(data);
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

  const kpis = [
    {
      label: "Sessions analyzed",
      value: stats?.total_sessions ?? 0,
      icon: Activity,
      accentClass: "text-cyan-400",
    },
    {
      label: "Threats detected",
      value: stats?.scams_blocked ?? 0,
      icon: ShieldAlert,
      accentClass: "text-amber-400",
    },
    {
      label: "PII items masked",
      value: stats?.pii_protected_total ?? 0,
      icon: Lock,
      accentClass: "text-cyan-300",
    },
    {
      label: "Unique IOCs logged",
      value: stats?.unique_iocs_count ?? 0,
      icon: Radar,
      accentClass: "text-red-400",
    },
  ];

  const tierDist = stats?.tier_distribution || {
    OBSERVE: 0,
    NUDGE: 0,
    INTERVENE: 0,
    BAIT: 0,
  };
  const distTotal = Math.max(
    1,
    Object.values(tierDist).reduce((a, b) => a + (Number(b) || 0), 0)
  );

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        {authError && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/45 text-zinc-100 flex items-center justify-between gap-3">
            <span className="font-mono text-xs font-medium">
              Auth required: {authError}
            </span>
            <button
              type="button"
              onClick={() => onNavigate("settings")}
              className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-semibold text-cyan-400 cursor-pointer"
            >
              Enter admin key
            </button>
          </div>
        )}

        {/* Central AI Neural Command Hero */}
        <Cell raised className="p-6 relative overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-7 space-y-4">
              <h1 className="font-display text-2xl sm:text-4xl font-semibold text-zinc-100 tracking-tight leading-tight">
                Neural call defense for{" "}
                <span className="text-cyan-300">
                  {orderContext?.user_name || "Aarav Sharma"}
                </span>
              </h1>

              <p className="text-sm text-zinc-300 leading-relaxed max-w-2xl">
                Protecting order{" "}
                <span className="font-mono text-cyan-300">
                  {orderContext?.order_id || "#IND-4821"}
                </span>{" "}
                ({orderContext?.item || "Wireless Headphones"}). Risk scales
                with forensic evidence, PII is scrubbed before leaving the
                device, and decoy mode requires explicit consent.
              </p>

              {/* Live Call Metrics */}
              <div className="grid grid-cols-2 gap-3 max-w-sm pt-1">
                <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800">
                  <SectionLabel label="Current call tier" />
                  <div className="font-mono text-sm font-semibold text-cyan-400 mt-1">
                    {defenseTier}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800">
                  <SectionLabel label="Live risk index" />
                  <div className="font-mono text-sm font-semibold text-zinc-100 mt-1 tabular-nums">
                    {riskScore} / 100
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => onLaunchSimulator("Caller 1")}
                  className="ai-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Launch scammer demo</span>
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchSimulator("Caller 2")}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-100 cursor-pointer transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Test genuine courier</span>
                </button>
                {onRunFullDemo && (
                  <button
                    type="button"
                    onClick={async () => {
                      onNavigate("simulator");
                      await onRunFullDemo();
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/45 text-xs font-semibold text-cyan-300 cursor-pointer transition-colors"
                  >
                    <span>Run full 2-caller demo</span>
                  </button>
                )}
              </div>
            </div>

            {/* Signature Digital Neural Face */}
            <div className="md:col-span-5 flex flex-col items-center justify-center">
              <NeuralFace
                defenseTier={defenseTier}
                size="hero"
                isProcessing={isSending}
              />
            </div>
          </div>
        </Cell>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {kpis.map((item) => {
            const Icon = item.icon;
            return (
              <Cell key={item.label} hover className="p-4">
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 shrink-0 ${item.accentClass}`} />
                  <SectionLabel label={item.label} />
                </div>
                <p className="font-mono text-2xl sm:text-3xl font-semibold text-zinc-100 mt-2 tabular-nums">
                  {loading ? "—" : item.value}
                </p>
              </Cell>
            );
          })}
        </div>

        {/* Recent Security Events + Risk Distribution */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Cell className="md:col-span-1 lg:col-span-2 flex flex-col">
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-400" />
                <SectionLabel label="Recent security events" />
              </div>
              <button
                type="button"
                onClick={() => onNavigate("history")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-zinc-800">
              {loading ? (
                <div className="p-6 font-mono text-xs text-zinc-300">
                  Loading telemetry...
                </div>
              ) : !stats?.recent_sessions?.length ? (
                <div className="p-8 text-center space-y-1.5">
                  <p className="text-xs font-semibold text-cyan-300">
                    No recorded calls yet
                  </p>
                  <p className="text-[13px] text-zinc-300">
                    Launch a demo caller above to generate your first forensic
                    record.
                  </p>
                </div>
              ) : (
                stats.recent_sessions.map((s) => (
                  <div
                    key={s.session_id}
                    className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-zinc-800/45 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-zinc-400">
                          #{s.session_id}
                        </span>
                        <span className="text-sm font-medium text-zinc-100 truncate">
                          {s.caller_label}
                        </span>
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                            TIER_BADGES[s.defense_tier] || TIER_BADGES.OBSERVE
                          }`}
                        >
                          {s.defense_tier}
                        </span>
                      </div>
                      <p className="font-mono text-xs text-zinc-400 truncate">
                        {s.verdict} — {s.turn} turns, {s.ioc_count} IOCs
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono">
                        <div className="text-[13px] font-semibold text-zinc-100">
                          {s.peak_risk}/100
                        </div>
                        <div className="text-xs text-zinc-400">Peak</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenSession(s.session_id)}
                        className="px-3 py-1.5 rounded-lg bg-zinc-950 hover:bg-cyan-500/15 border border-zinc-700 hover:border-cyan-500/50 text-xs font-semibold text-cyan-300 cursor-pointer transition-colors"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Cell>

          <Cell className="p-4 space-y-3">
            <SectionLabel label="Risk distribution & tiers" />
            <div className="space-y-3">
              {TIER_LIST.map((t) => {
                const count = Number(tierDist[t.key]) || 0;
                const pct = Math.round((count / distTotal) * 100);
                return (
                  <div
                    key={t.key}
                    className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="text-xs font-semibold flex items-center gap-1.5"
                        style={{ color: t.color }}
                      >
                        <span
                          className="w-2 h-2 rounded-full inline-block"
                          style={{ backgroundColor: t.color }}
                        />
                        {t.tier}
                      </span>
                      <span className="font-mono text-xs text-zinc-300">
                        {t.range} · {count} sessions
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${count > 0 ? Math.max(8, pct) : 0}%`,
                          backgroundColor: t.color,
                        }}
                      />
                    </div>
                    <p className="text-xs text-zinc-300 leading-snug">
                      {t.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </Cell>
        </div>
      </div>
    </div>
  );
}
