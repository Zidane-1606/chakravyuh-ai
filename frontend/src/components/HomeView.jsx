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
import { apiFetch, AuthError } from "../utils/api";

const TIER_BADGES = {
  OBSERVE: "bg-[#16A34A]/15 text-[#16A34A] border-[#16A34A]",
  NUDGE: "bg-[#D97706]/15 text-[#D97706] border-[#D97706]",
  INTERVENE: "bg-[#DC2626]/15 text-[#DC2626] border-[#DC2626]",
  BAIT: "bg-[#7C3AED]/15 text-[#7C3AED] border-[#7C3AED]",
};

export default function HomeView({
  orderContext,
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
      setAuthError(null);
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
    { label: "CALLS ANALYZED", value: stats?.total_sessions ?? 0, icon: Activity, color: "text-[#111111]" },
    { label: "SCAMS INTERCEPTED", value: stats?.scams_blocked ?? 0, icon: ShieldAlert, color: "text-[#DC2626]" },
    { label: "PII ITEMS MASKED", value: stats?.pii_protected_total ?? 0, icon: Lock, color: "text-[#16A34A]" },
    { label: "UNIQUE IOCS LOGGED", value: stats?.unique_iocs_count ?? 0, icon: Radar, color: "text-[#D97706]" },
  ];

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        {authError && (
          <div className="p-3.5 bg-[#DC2626] text-white border border-[#111111] flex items-center justify-between gap-3">
            <span className="font-mono text-[12px] font-bold">
              AUTH REQUIRED: {authError}
            </span>
            <button
              type="button"
              onClick={() => onNavigate("settings")}
              className="px-3 py-1 bg-white text-[#111111] border border-[#111111] font-mono-label text-[11px] font-bold cursor-pointer"
            >
              ENTER ADMIN KEY
            </button>
          </div>
        )}
        {/* Blueprint Intro Cell */}
        <Cell brackets markerCorner="top-right" raised className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#EDEDED] border border-[#111111] font-mono-label text-[11px] font-bold text-[#111111]">
              <span className="w-2 h-2 bg-[#FF6B1A] inline-block" />
              CYBER-02 · BAIT THE SCAMMER · SANDBOXED SIMULATION
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-black text-[#111111] leading-tight">
              PROTECT {orderContext?.user_name?.toUpperCase() || "AARAV SHARMA"} WITHOUT FALSE BLOCKING.
            </h2>
            <p className="text-[15px] text-[#5E5E5E] leading-relaxed">
              Every interaction stays strictly inside the local simulation. Risk scales dynamically up or down as evidence changes, user PII is scrubbed before storage, and decoy mode only activates with explicit consent.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onLaunchSimulator("Caller 1")}
              className="bp-btn-primary bp-btn-clip inline-flex items-center gap-2 px-4 py-2.5 font-mono-label text-[12px] font-bold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>RUN SCAMMER DEMO</span>
            </button>
            <button
              type="button"
              onClick={() => onLaunchSimulator("Caller 2")}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#EDEDED] hover:bg-white border border-[#111111] font-mono-label text-[12px] font-semibold text-[#111111] cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
              <span>TEST GENUINE COURIER</span>
            </button>
            {onRunFullDemo && (
              <button
                type="button"
                onClick={async () => {
                  onNavigate("simulator");
                  await onRunFullDemo();
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#111111] hover:bg-[#27272a] text-white border border-[#111111] font-mono-label text-[12px] font-semibold cursor-pointer"
              >
                <span>RUN FULL 2-CALLER DEMO</span>
              </button>
            )}
          </div>
        </Cell>

        {/* KPI Cells */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {kpis.map((item) => {
            const Icon = item.icon;
            return (
              <Cell key={item.label} raised className="p-4 flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono-label text-[11px] font-semibold text-[#5E5E5E]">
                    {item.label}
                  </p>
                  <p className="font-mono text-3xl font-bold text-[#111111] mt-1.5 tabular-nums">
                    {loading ? "—" : item.value}
                  </p>
                </div>
                <div className="p-2 bg-[#EDEDED] border border-[#111111]">
                  <Icon className={`w-4 h-4 ${item.color}`} />
                </div>
              </Cell>
            );
          })}
        </div>

        {/* Recent Sessions + Defense Tiers */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Cell brackets className="lg:col-span-2 flex flex-col">
            <div className="px-4 py-3 border-b border-[#BDBDBD] bg-[#F7F7F7] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#111111]" />
                <h3 className="font-mono-label text-[12px] font-bold text-[#111111]">
                  RECENT CALL SESSIONS
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("history")}
                className="inline-flex items-center gap-1 font-mono-label text-[11px] font-bold text-[#FF6B1A] hover:underline cursor-pointer"
              >
                <span>VIEW ALL</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-[#BDBDBD]">
              {loading ? (
                <div className="p-6 font-mono text-[12px] text-[#5E5E5E]">Loading telemetry...</div>
              ) : !stats?.recent_sessions?.length ? (
                <div className="p-8 text-center space-y-1.5">
                  <p className="font-mono-label text-[12px] font-bold text-[#111111]">NO RECORDED CALLS YET</p>
                  <p className="text-[13px] text-[#5E5E5E]">
                    Launch a demo caller above to generate your first forensic record.
                  </p>
                </div>
              ) : (
                stats.recent_sessions.map((s) => (
                  <div
                    key={s.session_id}
                    className="px-4 py-3 flex items-center justify-between gap-4 bg-[#F7F7F7] hover:bg-white transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[12px] text-[#5E5E5E]">#{s.session_id}</span>
                        <span className="text-[14px] font-semibold text-[#111111] truncate">{s.caller_label}</span>
                        <span className={`font-mono-label text-[10px] font-bold px-2 py-0.5 border ${TIER_BADGES[s.defense_tier] || TIER_BADGES.OBSERVE}`}>
                          {s.defense_tier}
                        </span>
                      </div>
                      <p className="font-mono text-[12px] text-[#5E5E5E] truncate">
                        {s.verdict} · {s.turn}T · {s.ioc_count} IOC
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono">
                        <div className="text-[14px] font-bold text-[#111111]">{s.peak_risk}/100</div>
                        <div className="text-[10px] text-[#5E5E5E]">PEAK</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenSession(s.session_id)}
                        className="px-3 py-1 bg-[#EDEDED] hover:bg-[#FF6B1A] border border-[#111111] font-mono-label text-[11px] font-bold text-[#111111] cursor-pointer"
                      >
                        OPEN
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Cell>

          <Cell raised className="p-4 space-y-3">
            <h3 className="font-mono-label text-[12px] font-bold text-[#111111]">
              4-TIER DEFENSE PIPELINE
            </h3>
            <div className="space-y-2">
              {[
                { tier: "OBSERVE", range: "0 – 29", desc: "Silent monitoring; zero interruption for genuine callers.", color: "#16A34A" },
                { tier: "NUDGE", range: "30 – 59", desc: "Private amber banner + 2 clickable safe reply chips.", color: "#D97706" },
                { tier: "INTERVENE", range: "60 – 84", desc: "Red consent gate pauses reply and asks to approve Bait.", color: "#DC2626" },
                { tier: "BAIT", range: "85 – 100", desc: "Decoy Ramesh (Pune) stalls caller and logs IOCs.", color: "#7C3AED" },
              ].map((t) => (
                <div key={t.tier} className="p-2.5 bg-[#EDEDED] border border-[#BDBDBD] space-y-1">
                  <div className="flex items-center justify-between font-mono text-[12px]">
                    <span className="font-bold flex items-center gap-1.5" style={{ color: t.color }}>
                      <span className="w-2 h-2 inline-block" style={{ backgroundColor: t.color }} />
                      {t.tier}
                    </span>
                    <span className="text-[#5E5E5E]">{t.range}</span>
                  </div>
                  <p className="text-[13px] text-[#111111] leading-snug">{t.desc}</p>
                </div>
              ))}
            </div>
          </Cell>
        </div>
      </div>
    </div>
  );
}
