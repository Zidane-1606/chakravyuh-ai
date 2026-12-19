import { useState } from "react";
import { FileDown, ExternalLink, Copy, Check } from "lucide-react";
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
      text: "text-cyan-400",
      stroke: "#22d3ee",
      fill: "#06b6d4",
      bar: "bg-cyan-400",
    };
  }
  if (score >= 60) {
    return {
      text: "text-red-400",
      stroke: "#f87171",
      fill: "#ef4444",
      bar: "bg-red-500",
    };
  }
  if (score >= 30) {
    return {
      text: "text-amber-400",
      stroke: "#fbbf24",
      fill: "#f59e0b",
      bar: "bg-amber-400",
    };
  }
  return {
    text: "text-zinc-100",
    stroke: "#22d3ee",
    fill: "#06b6d4",
    bar: "bg-cyan-400",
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
    <div className="flex flex-col h-full">
      {/* Quiet Rail Header */}
      <div className="px-4 py-3 border-b border-zinc-800/80 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-medium text-zinc-100">
            Forensics &amp; Intel
          </h2>
          <p className="text-[11px] text-zinc-500">Peak {peakRisk} / 100</p>
        </div>

        <button
          type="button"
          onClick={onDownloadReport}
          disabled={!hasMessages || isExporting}
          title="Download Markdown Incident Report"
          className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 text-zinc-200 border border-zinc-800 transition-colors cursor-pointer"
        >
          <FileDown className="w-3.5 h-3.5" />
          <span>{isExporting ? "Exporting..." : "Report"}</span>
        </button>
      </div>

      {/* Scrollable Forensics Rail */}
      <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/70">
        {/* Hero Glass Card: Live Threat Index (Only Glass Surface in App) */}
        <div className="p-4">
          <div className="bg-zinc-900/70 backdrop-blur-md border border-zinc-700/70 rounded-xl p-3.5 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Threat Index
              </span>
              <span className="text-[11px] font-mono text-zinc-500">
                0–29 Safe · 30+ Nudge · 60+ High
              </span>
            </div>

            <div className="flex items-baseline gap-1.5">
              <span
                className={`text-3xl font-semibold font-mono tracking-tight ${theme.text}`}
              >
                {riskScore}
              </span>
              <span className="text-[13px] text-zinc-500 font-mono">/ 100</span>
            </div>

            <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className={`h-full ${theme.bar} transition-all duration-300`}
                style={{ width: `${Math.min(100, Math.max(4, riskScore))}%` }}
              />
            </div>

            <div className="h-28 w-full pt-1">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 6, right: 6, left: -26, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="riskFill" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor={theme.fill}
                        stopOpacity={0.28}
                      />
                      <stop
                        offset="95%"
                        stopColor={theme.fill}
                        stopOpacity={0.0}
                      />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="turn"
                    tickFormatter={(v) => `T${v}`}
                    stroke="#71717a"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 30, 60, 100]}
                    stroke="#71717a"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#18181b",
                      borderColor: "#27272a",
                      borderRadius: "0.5rem",
                      fontSize: "11px",
                      color: "#f4f4f5",
                    }}
                    labelFormatter={(v) => `Turn ${v}`}
                    formatter={(val) => [`${val} / 100`, "Risk Score"]}
                  />
                  <ReferenceLine
                    y={30}
                    stroke="#f59e0b"
                    strokeDasharray="3 3"
                    strokeOpacity={0.35}
                  />
                  <ReferenceLine
                    y={60}
                    stroke="#ef4444"
                    strokeDasharray="3 3"
                    strokeOpacity={0.45}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke={theme.stroke}
                    strokeWidth={2}
                    fill="url(#riskFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Olostep Web Forensics (Flat List Section) */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Olostep Web Forensics
            </span>
            <span className="text-[11px] text-zinc-500">
              {webIntel?.length || 0} checks
            </span>
          </div>

          {webIntel?.length > 0 ? (
            <div className="space-y-3">
              {webIntel.map((item, idx) => (
                <div
                  key={idx}
                  className="space-y-1.5 border-l-2 border-red-500/50 pl-3"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium text-zinc-300">
                      {item.provider || "Olostep API"}
                    </span>
                    <span className="font-mono text-red-400">
                      {item.verdict || item.entity || "VERIFIED"}
                    </span>
                  </div>

                  {item.url && (
                    <p className="text-[11px] font-mono text-cyan-400 truncate">
                      {item.url}
                    </p>
                  )}

                  <p className="text-[13px] text-zinc-300 leading-snug">
                    {item.summary}
                  </p>

                  {item.flags?.length > 0 && (
                    <p className="text-[11px] text-zinc-500">
                      Flags: {item.flags.join(" · ")}
                    </p>
                  )}

                  {item.sources?.length > 0 && (
                    <div className="pt-1 space-y-1">
                      {item.sources.map((src, sIdx) => (
                        <a
                          key={sIdx}
                          href={src}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{src}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              Idle — triggers automatically when a caller shares a URL or claims
              to represent a courier or bank.
            </p>
          )}
        </div>

        {/* Extracted IOCs (Flat List Section) */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Extracted IOCs
            </span>
            <span className="text-[11px] text-zinc-500">
              {extractedIocs?.length || 0} logged
            </span>
          </div>

          {extractedIocs?.length > 0 ? (
            <div className="space-y-1.5">
              {extractedIocs.map((ioc, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleCopyIoc(ioc)}
                  title="Click to copy IOC"
                  className="w-full flex items-center justify-between gap-2 text-left text-[11px] font-mono px-2.5 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-red-300 transition-colors cursor-pointer"
                >
                  <span className="truncate">{ioc}</span>
                  {copiedIoc === ioc ? (
                    <Check className="w-3 h-3 text-cyan-400 shrink-0" />
                  ) : (
                    <Copy className="w-3 h-3 text-zinc-500 shrink-0" />
                  )}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-zinc-500">
              No malicious URLs, UPI handles, or scam cues captured yet.
            </p>
          )}
        </div>

        {/* Evidence Ledger Timeline (Flat List Section) */}
        <div className="p-4 space-y-2.5">
          <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Evidence Ledger
          </span>

          {evidenceLedger?.length > 0 ? (
            <div className="space-y-3">
              {[...evidenceLedger].reverse().map((entry, idx) => {
                const delta = Number(entry.delta || 0);
                const deltaColor =
                  delta > 0
                    ? "text-red-400"
                    : delta < 0
                    ? "text-cyan-400"
                    : "text-zinc-500";

                return (
                  <div
                    key={idx}
                    className="space-y-1 pb-3 border-b border-zinc-800/60 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="text-zinc-500">Turn {entry.turn}</span>
                      <span className={`font-semibold ${deltaColor}`}>
                        {delta > 0 ? `+${delta}` : delta}
                      </span>
                    </div>
                    <p className="text-[13px] text-zinc-200 leading-snug">
                      {entry.signal}
                    </p>
                    {entry.quote && (
                      <p className="text-[11px] text-zinc-500 leading-snug truncate">
                        &ldquo;{entry.quote}&rdquo;
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-zinc-500">
              Turn-by-turn reasoning and risk deltas will appear here as the
              call progresses.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}