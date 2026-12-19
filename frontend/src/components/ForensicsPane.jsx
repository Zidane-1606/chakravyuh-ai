import { useState, useMemo } from "react";
import {
  Activity,
  FileText,
  Copy,
  Check,
  ShieldAlert,
  Globe,
  RotateCw,
  AlertTriangle,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import Cell from "./Cell";
import SectionLabel from "./SectionLabel";
import RiskGauge from "./RiskGauge";

const CALL_LINE_COLORS = ["#22D3EE", "#06B6D4", "#F59E0B", "#EF4444"];

export default function ForensicsPane({
  riskScore,
  peakRisk,
  defenseTier,
  extractedIocs,
  webIntel,
  evidenceLedger,
  calls = [],
  allCallsIocs = [],
  allCallsLedger = [],
  onOpenReportModal,
  isExporting,
  hasMessages,
  reportError = null,
}) {
  const [copiedIoc, setCopiedIoc] = useState(null);
  const [showAllCalls, setShowAllCalls] = useState(false);

  const displayedIocs = showAllCalls ? allCallsIocs : extractedIocs;
  const displayedLedger = showAllCalls ? allCallsLedger : evidenceLedger;

  const chartData = useMemo(() => {
    if (!calls || calls.length === 0) return [];
    const maxLen = Math.max(
      ...calls.map((c) => (c.score_history || []).length),
      0
    );
    const rows = [];
    for (let i = 0; i < maxLen; i += 1) {
      const row = { turn: `T${i + 1}` };
      calls.forEach((c) => {
        const hist = c.score_history || [];
        if (i < hist.length) {
          const point = hist[i];
          const val =
            typeof point === "number"
              ? point
              : Number(point?.score ?? point?.risk_score ?? 0);
          row[`call_${c.call_number}`] = Number.isFinite(val) ? val : 0;
        }
      });
      rows.push(row);
    }
    return rows;
  }, [calls]);

  const handleCopyIoc = (ioc, idx) => {
    navigator.clipboard?.writeText(ioc);
    setCopiedIoc(idx);
    setTimeout(() => setCopiedIoc(null), 1500);
  };

  return (
    <Cell className="flex flex-col h-full min-h-[420px] lg:min-h-0">
      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-4 h-4 text-cyan-400 shrink-0" />
          <SectionLabel label="Forensics & intel" />
        </div>
        <span className="font-mono text-xs text-cyan-300 tabular-nums">
          Peak {peakRisk}/100
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Risk Gauge */}
        <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800 space-y-3">
          <div className="flex items-baseline justify-between">
            <SectionLabel label="Threat index" />
            <div className="font-mono text-xl font-semibold text-zinc-100 tabular-nums">
              {riskScore}
              <span className="text-xs text-zinc-400">/100</span>
            </div>
          </div>
          <RiskGauge score={riskScore} defenseTier={defenseTier} />
        </div>

        {/* Multi-call Trajectory Chart */}
        <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800 space-y-2">
          <div className="flex items-center justify-between">
            <SectionLabel label="Risk trajectory" />
            {calls.length > 0 && (
              <div className="flex items-center gap-2.5">
                {calls.map((c, i) => (
                  <span
                    key={c.call_id}
                    className="inline-flex items-center gap-1 font-mono text-xs text-zinc-300"
                  >
                    <span
                      className="w-2 h-2 rounded-full inline-block"
                      style={{
                        backgroundColor:
                          CALL_LINE_COLORS[i % CALL_LINE_COLORS.length],
                      }}
                    />
                    C{c.call_number}
                  </span>
                ))}
              </div>
            )}
          </div>

          {chartData.length > 0 ? (
            <div className="h-32 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart
                  data={chartData}
                  margin={{ top: 6, right: 8, left: -24, bottom: 0 }}
                >
                  <CartesianGrid stroke="#27272A" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="turn"
                    tick={{ fill: "#A1A1AA", fontSize: 10 }}
                    axisLine={{ stroke: "#27272A" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 30, 60, 100]}
                    tick={{ fill: "#A1A1AA", fontSize: 10 }}
                    axisLine={{ stroke: "#27272A" }}
                    tickLine={false}
                  />
                  <ReferenceLine
                    y={60}
                    stroke="#F59E0B"
                    strokeDasharray="3 3"
                    strokeOpacity={0.55}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#18181B",
                      border: "1px solid #27272A",
                      borderRadius: "8px",
                      fontSize: "11px",
                      fontFamily: "JetBrains Mono, monospace",
                      color: "#F4F4F5",
                    }}
                  />
                  {calls.map((c, i) => {
                    const color = CALL_LINE_COLORS[i % CALL_LINE_COLORS.length];
                    return (
                      <Area
                        key={c.call_id}
                        type="monotone"
                        dataKey={`call_${c.call_number}`}
                        name={`Call ${c.call_number}`}
                        stroke={color}
                        strokeWidth={2}
                        fill={color}
                        fillOpacity={0.12}
                        connectNulls
                        dot={{
                          r: 3,
                          fill: color,
                          strokeWidth: 0,
                        }}
                        isAnimationActive={true}
                        animationDuration={260}
                        animationEasing="ease-out"
                      />
                    );
                  })}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="font-mono text-xs text-zinc-400 py-6 text-center">
              Risk trajectory plots once Turn 1 is evaluated.
            </p>
          )}
        </div>

        {/* Filter toggle */}
        {calls.length > 1 && (
          <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-950/80 border border-zinc-800">
            <SectionLabel label="Ledger & IOC scope" />
            <button
              type="button"
              onClick={() => setShowAllCalls((v) => !v)}
              className={`px-3 py-1 rounded-md text-xs font-medium border cursor-pointer transition-colors ${
                showAllCalls
                  ? "bg-cyan-500/15 text-zinc-100 border-cyan-500/50"
                  : "bg-zinc-900 text-cyan-300 border-zinc-800"
              }`}
            >
              {showAllCalls ? "All calls" : "Current call"}
            </button>
          </div>
        )}

        {/* Evidence Ledger */}
        <div className="space-y-2">
          <SectionLabel
            label="Evidence ledger"
            meta={`${displayedLedger.length} ${
              displayedLedger.length === 1 ? "signal" : "signals"
            }`}
          />
          {displayedLedger.length === 0 ? (
            <p className="font-mono text-xs text-zinc-300 p-3 rounded-lg bg-zinc-950/60 border border-zinc-800">
              No forensic signals recorded yet.
            </p>
          ) : (
            <div className="space-y-1.5">
              {displayedLedger.map((entry, idx) => {
                const delta = Number(entry.delta) || 0;
                const dotColor =
                  delta > 0
                    ? "#F59E0B"
                    : delta < 0
                    ? "#22D3EE"
                    : "#A1A1AA";
                const deltaBadge =
                  delta > 0
                    ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
                    : delta < 0
                    ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/40"
                    : "bg-zinc-800 text-zinc-300 border-zinc-700";

                return (
                  <div
                    key={idx}
                    className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800 space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: dotColor }}
                        />
                        <span className="text-[13px] font-medium text-zinc-100 leading-snug">
                          {entry.signal}
                        </span>
                      </div>
                      <span
                        className={`font-mono text-xs font-semibold px-2 py-0.5 rounded-md border shrink-0 ${deltaBadge}`}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </span>
                    </div>
                    {entry.quote && (
                      <p className="text-xs italic text-zinc-300 pl-4 truncate">
                        &ldquo;{entry.quote}&rdquo;
                      </p>
                    )}
                    <div className="flex items-center justify-between pl-4 font-mono text-xs text-zinc-400">
                      <span>
                        {entry.call_number ? `C${entry.call_number} · ` : ""}T
                        {entry.turn}
                      </span>
                      {entry.engine && (
                        <span
                          className={
                            entry.engine === "gemini"
                              ? "text-cyan-400"
                              : "text-amber-400"
                          }
                        >
                          {entry.engine === "gemini" ? "Gemini" : "Local rule"}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Extracted IOCs */}
        <div className="space-y-2">
          <SectionLabel
            label="Extracted IOCs"
            meta={`${displayedIocs.length} captured`}
          />
          {displayedIocs.length === 0 ? (
            <p className="font-mono text-xs text-zinc-300 p-3 rounded-lg bg-zinc-950/60 border border-zinc-800">
              None captured in scope.
            </p>
          ) : (
            <div className="space-y-1.5">
              {displayedIocs.map((ioc, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-zinc-950/80 border border-zinc-800"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="font-mono text-xs text-zinc-100 truncate">
                      {ioc}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyIoc(ioc, idx)}
                    aria-label={`Copy IOC ${ioc}`}
                    className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer shrink-0 transition-colors"
                  >
                    {copiedIoc === idx ? (
                      <Check className="w-3.5 h-3.5 text-cyan-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Simulated Threat Intel */}
        <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              <SectionLabel label="Threat intel checks" />
            </div>
            <span
              className={`font-mono text-xs font-medium px-2 py-0.5 rounded-md border ${
                webIntel?.length > 0
                  ? "bg-amber-500/15 text-amber-300 border-amber-500/45"
                  : "bg-zinc-900 text-zinc-300 border-zinc-800"
              }`}
            >
              {webIntel?.length || 0}{" "}
              {(webIntel?.length || 0) === 1 ? "check" : "checks"}
            </span>
          </div>

          {webIntel?.length > 0 ? (
            <div className="space-y-2">
              {webIntel.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg bg-zinc-900 border border-zinc-800 space-y-1"
                >
                  <div className="font-mono text-xs font-semibold text-amber-400">
                    {item.verdict || item.status || "Flagged"}
                  </div>
                  {item.url && (
                    <div className="font-mono text-xs text-cyan-300 break-all">
                      {item.url}
                    </div>
                  )}
                  <p className="text-xs text-zinc-300 leading-snug">
                    {item.summary}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="font-mono text-xs text-zinc-400">
              No suspicious domains or brand claims flagged yet in this call.
            </p>
          )}
        </div>
      </div>

      {/* Footer: Incident Report Button */}
      <div className="p-3 border-t border-zinc-800 bg-zinc-950/70 space-y-2">
        {reportError && (
          <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/40 flex items-center justify-between gap-2 text-xs text-zinc-200">
            <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">{reportError}</span>
            </span>
            <button
              type="button"
              onClick={onOpenReportModal}
              disabled={isExporting}
              className="inline-flex items-center gap-1 text-cyan-400 hover:underline font-medium shrink-0 cursor-pointer"
            >
              <RotateCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={onOpenReportModal}
          disabled={!hasMessages || isExporting}
          className="ai-btn-primary w-full py-2 px-4 rounded-lg inline-flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <FileText className="w-4 h-4" />
          <span>{isExporting ? "Generating..." : "View incident report"}</span>
        </button>
      </div>
    </Cell>
  );
}
