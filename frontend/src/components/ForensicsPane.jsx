import { useState } from "react";
import {
  Activity,
  Fingerprint,
  Globe,
  FileDown,
  ExternalLink,
  Copy,
  Check,
  ShieldCheck,
  AlertTriangle,
  Clock,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from "recharts";

function getRiskTheme(score, tier) {
  if (tier === "BAIT") {
    return {
      text: "text-violet-300",
      stroke: "#a78bfa",
      fill: "#8b5cf6",
      bar: "bg-violet-500",
      pill: "bg-violet-500/20 text-violet-200 border-violet-500/50",
    };
  }
  if (score >= 60) {
    return {
      text: "text-rose-400",
      stroke: "#fb7185",
      fill: "#f43f5e",
      bar: "bg-rose-500",
      pill: "bg-rose-500/20 text-rose-200 border-rose-500/50",
    };
  }
  if (score >= 30) {
    return {
      text: "text-amber-400",
      stroke: "#fbbf24",
      fill: "#f59e0b",
      bar: "bg-amber-400",
      pill: "bg-amber-500/20 text-amber-200 border-amber-500/50",
    };
  }
  return {
    text: "text-emerald-400",
    stroke: "#34d399",
    fill: "#10b981",
    bar: "bg-emerald-400",
    pill: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
  };
}

export default function ForensicsPane({
  riskScore,
  scoreHistory,
  defenseTier,
  extractedIocs,
  webIntel,
  evidenceLedger,
  onDownloadReport,
  isExporting,
  hasMessages,
}) {
  const [copiedIoc, setCopiedIoc] = useState(null);
  const theme = getRiskTheme(riskScore, defenseTier);

  const chartData =
    scoreHistory?.length > 0
      ? [{ turn: 0, score: 10 }, ...scoreHistory]
      : [{ turn: 0, score: 10 }];

  const peakRisk = chartData.reduce(
    (max, pt) => (pt.score > max ? pt.score : max),
    riskScore
  );

  const handleCopyIoc = (ioc) => {
    navigator.clipboard?.writeText(ioc);
    setCopiedIoc(ioc);
    setTimeout(() => setCopiedIoc(null), 1500);
  };

  return (
    <section className="flex flex-col h-full bg-slate-900/70 backdrop-blur-md border border-slate-800/90 rounded-2xl overflow-hidden shadow-xl">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-800/80 bg-slate-950/60 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-slate-800/90 border border-slate-700/70 flex items-center justify-center text-cyan-400">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100 tracking-wide">
              Live Forensics &amp; Intel
            </h2>
            <p className="text-[11px] text-slate-400">
              Real-Time Risk Ledger • Peak {peakRisk}/100
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDownloadReport}
          disabled={!hasMessages || isExporting}
          title="Download Markdown Incident Report"
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-cyan-500 hover:text-slate-950 disabled:opacity-40 text-cyan-300 border border-slate-700 transition-all cursor-pointer"
        >
          <FileDown className="w-3.5 h-3.5" />
          <span>{isExporting ? "Exporting..." : "Report"}</span>
        </button>
      </div>

      {/* Scrollable Forensics Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Risk Score Hero + Trajectory Chart */}
        <div className="bg-slate-950/65 border border-slate-800/90 rounded-xl p-3.5 space-y-3">
          <div className="flex items-end justify-between">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Live Threat Index
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className={`text-3xl font-extrabold font-mono ${theme.text}`}>
                  {riskScore}
                </span>
                <span className="text-xs text-slate-500 font-mono">/ 100</span>
              </div>
            </div>

            <span
              className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${theme.pill}`}
            >
              {defenseTier}
            </span>
          </div>

          {/* Progress Meter */}
          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full ${theme.bar} transition-all duration-500`}
              style={{ width: `${Math.min(100, Math.max(4, riskScore))}%` }}
            />
          </div>

          {/* Recharts Risk Trajectory */}
          <div className="h-32 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 6, right: 6, left: -24, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="riskFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={theme.fill} stopOpacity={0.4} />
                    <stop offset="95%" stopColor={theme.fill} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="turn"
                  tickFormatter={(v) => `T${v}`}
                  stroke="#64748b"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 30, 60, 100]}
                  stroke="#64748b"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "0.75rem",
                    fontSize: "11px",
                    color: "#f8fafc",
                  }}
                  labelFormatter={(v) => `Turn ${v}`}
                  formatter={(val) => [`${val} / 100`, "Risk Score"]}
                />
                <ReferenceLine
                  y={30}
                  stroke="#f59e0b"
                  strokeDasharray="3 3"
                  strokeOpacity={0.5}
                />
                <ReferenceLine
                  y={60}
                  stroke="#f43f5e"
                  strokeDasharray="3 3"
                  strokeOpacity={0.6}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke={theme.stroke}
                  strokeWidth={2.5}
                  fill="url(#riskFill)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-500 px-1">
            <span>0–29 Observe</span>
            <span className="text-amber-400/80">30+ Nudge</span>
            <span className="text-rose-400/80">60+ Intervene / Bait</span>
          </div>
        </div>

        {/* Olostep Live Web Forensics Card */}
        <div className="bg-indigo-950/20 border border-indigo-500/35 rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
              <Globe className="w-3.5 h-3.5 text-indigo-400" />
              <span>Olostep Web Forensics</span>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 font-mono">
              {webIntel?.length || 0} checks
            </span>
          </div>

          {webIntel?.length > 0 ? (
            <div className="space-y-2">
              {webIntel.map((item, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-lg bg-slate-950/80 border border-indigo-500/30 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-indigo-300 uppercase">
                      {item.provider || "Olostep API"}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-500/40">
                      {item.verdict || item.entity || "VERIFIED"}
                    </span>
                  </div>

                  {item.url && (
                    <p className="text-[10px] font-mono text-cyan-300 truncate">
                      {item.url}
                    </p>
                  )}

                  <p className="text-[11px] text-slate-200 leading-snug">
                    {item.summary}
                  </p>

                  {item.flags?.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {item.flags.map((flag, fIdx) => (
                        <span
                          key={fIdx}
                          className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700"
                        >
                          {flag}
                        </span>
                      ))}
                    </div>
                  )}

                  {item.sources?.length > 0 && (
                    <div className="pt-1 border-t border-slate-800/80 space-y-1">
                      <span className="text-[9px] uppercase tracking-wider text-slate-400">
                        Cited Live Sources:
                      </span>
                      {item.sources.map((src, sIdx) => (
                        <a
                          key={sIdx}
                          href={src}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 text-[10px] text-indigo-300 hover:text-indigo-200 truncate"
                        >
                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{src}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Idle — triggers automatically when a caller drops an external URL
              or claims to be a real Indian courier/bank (e.g. India Post,
              BlueDart, SBI, RBI).
            </p>
          )}
        </div>

        {/* Extracted IOCs */}
        <div className="bg-slate-950/60 border border-slate-800/90 rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              <Fingerprint className="w-3.5 h-3.5 text-rose-400" />
              <span>Extracted IOCs</span>
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              {extractedIocs?.length || 0} logged
            </span>
          </div>

          {extractedIocs?.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {extractedIocs.map((ioc, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleCopyIoc(ioc)}
                  title="Click to copy IOC"
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 transition-colors cursor-pointer max-w-full"
                >
                  <span className="truncate">{ioc}</span>
                  {copiedIoc === ioc ? (
                    <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                  ) : (
                    <Copy className="w-3 h-3 text-rose-300/70 shrink-0" />
                  )}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500/70 shrink-0" />
              <span>No malicious URLs, UPI handles, or scam cues captured yet.</span>
            </div>
          )}
        </div>

        {/* Evidence Ledger Timeline */}
        <div className="bg-slate-950/60 border border-slate-800/90 rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span>Forensic Evidence Ledger</span>
          </div>

          {evidenceLedger?.length > 0 ? (
            <div className="space-y-2">
              {[...evidenceLedger].reverse().map((entry, idx) => {
                const delta = Number(entry.delta || 0);
                const deltaBadge =
                  delta > 0
                    ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                    : delta < 0
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    : "bg-slate-800 text-slate-300 border-slate-700";

                return (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono text-cyan-400 font-semibold">
                        TURN {entry.turn}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${deltaBadge}`}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-slate-100 leading-snug flex items-start gap-1.5">
                      {delta > 0 && (
                        <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                      )}
                      <span>{entry.signal}</span>
                    </p>
                    {entry.quote && (
                      <p className="text-[10px] text-slate-400 italic leading-snug border-l-2 border-slate-700 pl-2">
                        &ldquo;{entry.quote}&rdquo;
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-slate-500">
              Turn-by-turn forensic reasoning and policy deltas will stream here
              as the call progresses.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}