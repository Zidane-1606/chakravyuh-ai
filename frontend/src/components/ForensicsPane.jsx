import { useState } from "react";
import { FileText, ExternalLink, Copy, Check } from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from "recharts";
import Cell from "./Cell";
import RiskGauge from "./RiskGauge";
import SectionLabel from "./SectionLabel";

const CALL_LINE_COLORS = ["#16A34A", "#7C3AED", "#D97706", "#DC2626"];

export default function ForensicsPane({
  riskScore,
  scoreHistory,
  defenseTier,
  extractedIocs,
  webIntel,
  evidenceLedger,
  calls,
  allCallsIocs,
  allCallsLedger,
  liveIntel,
  onOpenReportModal,
  isExporting,
  hasMessages,
}) {
  const [copiedIoc, setCopiedIoc] = useState(null);
  const [showAllCalls, setShowAllCalls] = useState(false);

  const callSeries =
    calls?.length > 0
      ? calls
      : [
          {
            call_id: "call-1",
            call_number: 1,
            caller_label: "Call 1",
            score_history: scoreHistory || [],
          },
        ];

  const maxTurn = Math.max(
    1,
    ...callSeries.flatMap((c) => (c.score_history || []).map((pt) => pt.turn))
  );

  const chartData = [];
  for (let t = 0; t <= maxTurn; t += 1) {
    const row = { turn: t };
    callSeries.forEach((c, idx) => {
      const key = `call_${c.call_number || idx + 1}`;
      if (t === 0) {
        row[key] = 10;
      } else {
        const hit = (c.score_history || []).find((pt) => pt.turn === t);
        if (hit !== undefined) {
          row[key] = hit.score;
        }
      }
    });
    chartData.push(row);
  }

  const peakRisk = Math.max(
    riskScore,
    ...(scoreHistory || []).map((pt) => pt.score)
  );

  const displayedIocs = showAllCalls
    ? allCallsIocs || extractedIocs
    : extractedIocs;
  const displayedLedger = showAllCalls
    ? allCallsLedger || evidenceLedger
    : evidenceLedger;

  const handleCopyIoc = (ioc) => {
    navigator.clipboard?.writeText(ioc);
    setCopiedIoc(ioc);
    setTimeout(() => setCopiedIoc(null), 1500);
  };

  return (
    <Cell brackets markerCorner="bottom-right" className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#BDBDBD] bg-[#F7F7F7] flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-[#111111] inline-block" />
            <h2 className="font-mono-label text-[13px] font-bold text-[#111111]">
              FORENSICS
            </h2>
          </div>
          <p className="font-mono text-[12px] text-[#5E5E5E]">
            PEAK {peakRisk} / 100
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenReportModal}
          disabled={!hasMessages || isExporting}
          className="bp-btn-primary bp-btn-clip inline-flex items-center gap-1.5 font-mono-label text-[11px] font-bold px-3 py-1.5 cursor-pointer disabled:opacity-40"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>{isExporting ? "LOADING..." : "VIEW INCIDENT REPORT"}</span>
        </button>
      </div>

      {/* Scrollable Forensics Body */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#BDBDBD]">
        {/* Risk Gauge + Multi-Call Sparkline */}
        <div className="p-4 bg-[#F7F7F7] space-y-3">
          <SectionLabel meta={`${riskScore} / 100`}>Risk Trajectory</SectionLabel>

          <RiskGauge score={riskScore} defenseTier={defenseTier} />

          <div className="h-28 w-full pt-1 border border-[#BDBDBD] bg-white p-1.5">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 6, right: 6, left: -26, bottom: 0 }}
              >
                <XAxis
                  dataKey="turn"
                  tickFormatter={(v) => `T${v}`}
                  stroke="#5E5E5E"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: "#BDBDBD" }}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 30, 60, 100]}
                  stroke="#5E5E5E"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: "#BDBDBD" }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#111111",
                    borderColor: "#111111",
                    borderRadius: "0px",
                    fontSize: "12px",
                    color: "#FFFFFF",
                    fontFamily: "JetBrains Mono, monospace",
                  }}
                  labelFormatter={(v) => `Turn ${v}`}
                />
                <ReferenceLine
                  y={30}
                  stroke="#D97706"
                  strokeDasharray="3 3"
                  strokeOpacity={0.6}
                />
                <ReferenceLine
                  y={60}
                  stroke="#DC2626"
                  strokeDasharray="3 3"
                  strokeOpacity={0.6}
                />
                {callSeries.map((c, idx) => {
                  const key = `call_${c.call_number || idx + 1}`;
                  return (
                    <Line
                      key={c.call_id}
                      type="linear"
                      dataKey={key}
                      name={`Call ${c.call_number || idx + 1} (${c.caller_label})`}
                      stroke={CALL_LINE_COLORS[idx % CALL_LINE_COLORS.length]}
                      strokeWidth={2}
                      dot={{ r: 3, shape: "square" }}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Simulated Threat Intel */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-label text-[12px] font-bold text-[#111111]">
              Simulated Threat Intel
            </span>
            {liveIntel ? (
              <span className="font-mono text-[11px] font-bold px-2 py-0.5 bg-[#D97706]/15 border border-[#D97706] text-[#111111]">
                LIVE (opt-in)
              </span>
            ) : (
              <span className="font-mono text-[11px] font-semibold px-2 py-0.5 bg-[#F7F7F7] border border-[#111111] text-[#111111]">
                Sandboxed - no external calls
              </span>
            )}
          </div>

          {webIntel?.length > 0 ? (
            <div className="space-y-2.5">
              {webIntel.map((item, idx) => (
                <div
                  key={idx}
                  className="p-2.5 bg-[#F7F7F7] border border-[#BDBDBD] border-l-4 border-l-[#DC2626] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="font-bold text-[#111111]">
                      {item.provider || "Simulated Threat Intel"}
                    </span>
                    <span className="font-bold text-[#DC2626]">
                      {item.verdict || item.entity || "VERIFIED"}
                    </span>
                  </div>

                  {item.url && (
                    <p className="font-mono text-[12px] text-[#111111] underline truncate">
                      {item.url}
                    </p>
                  )}

                  <p className="text-[13px] text-[#111111] leading-snug">
                    {item.summary}
                  </p>

                  {item.flags?.length > 0 && (
                    <p className="font-mono text-[11px] text-[#5E5E5E]">
                      Flags: {item.flags.join(", ")}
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
                          className="flex items-center gap-1 font-mono text-[11px] text-[#111111] hover:text-[#FF6B1A] truncate"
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
            <p className="font-mono text-[12px] text-[#5E5E5E]">
              Idle — triggers when a caller shares a URL or claims a fictional brand.
            </p>
          )}
        </div>

        {/* All Calls Toggle */}
        {calls?.length > 1 && (
          <div className="px-4 py-2.5 flex items-center justify-between bg-[#F7F7F7]">
            <span className="font-mono-label text-[11px] text-[#5E5E5E]">
              FORENSICS SCOPE
            </span>
            <button
              type="button"
              onClick={() => setShowAllCalls((v) => !v)}
              className={`px-2.5 py-0.5 border font-mono-label text-[11px] font-bold cursor-pointer ${
                showAllCalls
                  ? "bg-[#111111] border-[#111111] text-white"
                  : "bg-white border-[#111111] text-[#111111]"
              }`}
            >
              {showAllCalls ? "All calls" : "Selected call"}
            </button>
          </div>
        )}

        {/* Extracted IOCs */}
        <div className="p-4 space-y-2.5">
          <SectionLabel meta={`${displayedIocs?.length || 0} logged`}>
            Extracted IOCs
          </SectionLabel>

          {displayedIocs?.length > 0 ? (
            <div className="space-y-1.5">
              {displayedIocs.map((ioc, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleCopyIoc(ioc)}
                  title="Click to copy IOC"
                  className="w-full flex items-center justify-between gap-2 text-left font-mono text-[12px] px-2.5 py-1.5 bg-[#F7F7F7] hover:bg-white border border-[#111111] text-[#111111] transition-colors cursor-pointer"
                >
                  <span className="truncate">{ioc}</span>
                  {copiedIoc === ioc ? (
                    <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#5E5E5E] shrink-0" />
                  )}
                </button>
              ))}
            </div>
          ) : (
            <p className="font-mono text-[12px] text-[#5E5E5E]">
              No malicious URLs, UPI handles, or scam cues captured yet.
            </p>
          )}
        </div>

        {/* Evidence Ledger Timeline */}
        <div className="p-4 space-y-2.5">
          <SectionLabel>Evidence Ledger</SectionLabel>

          {displayedLedger?.length > 0 ? (
            <div className="space-y-3">
              {[...displayedLedger].reverse().map((entry, idx) => {
                const delta = Number(entry.delta || 0);
                const bulletColor =
                  delta > 0
                    ? "bg-[#DC2626]"
                    : delta < 0
                    ? "bg-[#16A34A]"
                    : "bg-[#5E5E5E]";
                const badgeStyle =
                  delta > 0
                    ? "bg-[#DC2626]/15 text-[#DC2626] border-[#DC2626]"
                    : delta < 0
                    ? "bg-[#16A34A]/15 text-[#16A34A] border-[#16A34A]"
                    : "bg-[#F7F7F7] text-[#5E5E5E] border-[#BDBDBD]";

                return (
                  <div
                    key={idx}
                    className="space-y-1 pb-3 border-b border-[#BDBDBD] last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[12px]">
                      <span className="inline-flex items-center gap-1.5 text-[#5E5E5E]">
                        <span className={`w-2 h-2 ${bulletColor} inline-block`} />
                        TURN {entry.turn}
                        {entry.engine && (
                          <span className="px-1 py-0.5 text-[10px] border border-[#BDBDBD] bg-[#F7F7F7] text-[#111111]">
                            {entry.engine === "gemini" ? "GEMINI" : "LOCAL RULE"}
                          </span>
                        )}
                      </span>
                      <span className={`px-1.5 py-0.5 border font-bold text-[11px] ${badgeStyle}`}>
                        {delta > 0 ? `+${delta}` : delta}
                      </span>
                    </div>
                    <p className="text-[14px] font-semibold text-[#111111] leading-snug">
                      {entry.signal}
                    </p>
                    {entry.quote && (
                      <p className="text-[12px] italic text-[#5E5E5E] leading-snug truncate">
                        &ldquo;{entry.quote}&rdquo;
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="font-mono text-[12px] text-[#5E5E5E]">
              Turn-by-turn reasoning and risk deltas will appear here.
            </p>
          )}
        </div>
      </div>
    </Cell>
  );
}
