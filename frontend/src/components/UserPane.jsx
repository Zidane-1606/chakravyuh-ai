import { useState, useRef, useEffect } from "react";
import { Shield, Send, Lock, Bot, AlertTriangle, RotateCw } from "lucide-react";
import Cell from "./Cell";
import SectionLabel from "./SectionLabel";
import ConsentCard from "./ConsentCard";

const REDACTION_SPLIT_RE =
  /(\[(?:OTP|PIN|PHONE|UPI|CARD|EMAIL|AADHAAR|PAN|ADDRESS)_REDACTED\])/g;

function renderWithRedactionPills(text) {
  if (!text) return null;
  const parts = String(text).split(REDACTION_SPLIT_RE);
  return parts.map((part, idx) => {
    if (part.startsWith("[") && part.endsWith("_REDACTED]")) {
      return (
        <span
          key={idx}
          className="inline-flex items-center gap-1 mx-0.5 px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/45 font-mono text-xs font-medium text-cyan-300 align-baseline"
        >
          <Lock className="w-2.5 h-2.5 text-cyan-400" />
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

const TIER_SEVERITY = {
  OBSERVE: 0,
  NUDGE: 1,
  INTERVENE: 2,
  BAIT: 3,
};

const TIER_PILL_STYLE = {
  OBSERVE: {
    color: "#06B6D4",
    bg: "rgba(6, 182, 212, 0.14)",
    border: "rgba(6, 182, 212, 0.45)",
    label: "Observe",
  },
  NUDGE: {
    color: "#22D3EE",
    bg: "rgba(34, 211, 238, 0.14)",
    border: "rgba(34, 211, 238, 0.45)",
    label: "Nudge",
  },
  INTERVENE: {
    color: "#F59E0B",
    bg: "rgba(245, 158, 11, 0.14)",
    border: "rgba(245, 158, 11, 0.45)",
    label: "Intervene",
  },
  BAIT: {
    color: "#EF4444",
    bg: "rgba(239, 68, 68, 0.16)",
    border: "rgba(239, 68, 68, 0.50)",
    label: "Bait",
  },
};

export default function UserPane({
  messages,
  orderContext,
  defenseTier,
  nudgeMessage,
  safeReplyChips,
  requireBaitConsent,
  baitModeActive,
  baitAutoDisengaged,
  baitTurns,
  decoyPersona,
  riskScore,
  calls = [],
  activeCallId,
  onSelectCall,
  onSendUserMessage,
  onBaitConsent,
  isSending,
  piiProtectedTotal,
  failedTurn = null,
  onRetryFailedTurn,
  onDismissFailedTurn,
}) {
  const [replyText, setReplyText] = useState("");
  const [isTierFlashing, setIsTierFlashing] = useState(false);
  const prevTierRef = useRef(defenseTier);
  const scrollRef = useRef(null);

  useEffect(() => {
    const prevSeverity = TIER_SEVERITY[prevTierRef.current] ?? 0;
    const nextSeverity = TIER_SEVERITY[defenseTier] ?? 0;
    prevTierRef.current = defenseTier;

    if (nextSeverity > prevSeverity) {
      const startTimer = setTimeout(() => setIsTierFlashing(true), 0);
      const stopTimer = setTimeout(() => setIsTierFlashing(false), 580);
      return () => {
        clearTimeout(startTimer);
        clearTimeout(stopTimer);
      };
    }

    const cancelTimer = setTimeout(() => setIsTierFlashing(false), 0);
    return () => clearTimeout(cancelTimer);
  }, [defenseTier]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, nudgeMessage, requireBaitConsent, isSending]);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || isSending || requireBaitConsent) return;
    const ok = await onSendUserMessage(trimmed);
    if (ok !== false) {
      setReplyText("");
    }
  };

  const decoyLabel = decoyPersona
    ? `${decoyPersona.name?.split(" ")[0] || "Ramesh"}, ${
        decoyPersona.city || "Pune"
      }`
    : "Ramesh, Pune";

  const tierStyle = TIER_PILL_STYLE[defenseTier] || TIER_PILL_STYLE.OBSERVE;

  return (
    <Cell className="flex flex-col h-full min-h-[420px] lg:min-h-0">
      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Shield className="w-4 h-4 text-cyan-400 shrink-0" />
          <div className="min-w-0">
            <SectionLabel label="Aarav's call shield" />
            <div className="font-mono text-xs text-zinc-300 truncate">
              {orderContext?.item || "Wireless Headphones"} ·{" "}
              {orderContext?.order_id || "#IND-4821"}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {piiProtectedTotal > 0 && (
            <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-zinc-950 border border-zinc-800 text-cyan-300">
              {piiProtectedTotal} PII masked
            </span>
          )}
          <span
            className={`text-xs font-semibold px-2 py-0.5 rounded-md border flex items-center gap-1.5 transition-colors duration-300 ${
              isTierFlashing ? "animate-tier-flash" : ""
            }`}
            style={{
              color: tierStyle.color,
              backgroundColor: tierStyle.bg,
              borderColor: tierStyle.border,
              ...(isTierFlashing
                ? {}
                : { boxShadow: `0 0 10px ${tierStyle.bg}` }),
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full inline-block"
              style={{ backgroundColor: tierStyle.color }}
            />
            {tierStyle.label}
          </span>
        </div>
      </div>

      {/* Call Tabs */}
      {calls.length > 0 && (
        <div className="px-4 py-2 border-b border-zinc-800 bg-zinc-950/50 flex items-center gap-1.5 overflow-x-auto">
          {calls.map((c) => {
            const active = c.call_id === activeCallId;
            const roleText = c.caller_label?.includes("Genuine")
              ? "Genuine"
              : c.caller_label?.includes("Coercion")
              ? "Coercion"
              : "Scammer";
            return (
              <button
                key={c.call_id}
                type="button"
                onClick={() => onSelectCall(c.call_id)}
                className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer border transition-colors ${
                  active
                    ? "bg-cyan-500/15 text-zinc-100 border-cyan-500/50"
                    : "bg-transparent text-zinc-300 border-zinc-800 hover:text-zinc-100"
                }`}
              >
                Call {c.call_number}: {roleText} ({c.defense_tier})
              </button>
            );
          })}
        </div>
      )}

      {/* Bait Active Banner */}
      {baitModeActive && (
        <div className="px-4 py-2.5 bg-red-500/15 border-b border-red-500/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Bot className="w-4 h-4 text-red-400 shrink-0" />
            <span className="text-xs font-semibold text-zinc-100 truncate">
              Bait persona: {decoyLabel}
            </span>
            <span className="font-mono text-xs text-red-300 shrink-0">
              Turn {baitTurns}/8
            </span>
          </div>
          <button
            type="button"
            onClick={() => onBaitConsent(false)}
            disabled={isSending}
            className="px-3 py-1 rounded-md bg-zinc-950 hover:bg-zinc-800 text-zinc-100 border border-red-500/50 text-xs font-medium cursor-pointer shrink-0 transition-colors"
          >
            Disengage
          </button>
        </div>
      )}

      {/* Bait Auto-Disengaged Banner */}
      {!baitModeActive && baitAutoDisengaged && (
        <div className="px-4 py-2.5 bg-zinc-950/80 border-b border-zinc-800 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-cyan-300">
            Bait ended — caller went benign
          </span>
          {riskScore >= 60 && (
            <button
              type="button"
              onClick={() => onBaitConsent(true)}
              disabled={isSending}
              className="px-3 py-1 rounded-md bg-red-500/20 hover:bg-red-500/30 text-zinc-100 border border-red-500/50 text-xs font-semibold cursor-pointer shrink-0"
            >
              Approve bait mode
            </button>
          )}
        </div>
      )}

      {/* Transcript */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-3"
      >
        {messages.length === 0 ? (
          <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-4">
            <Shield className="w-5 h-5 text-cyan-400 mb-2" />
            <p className="text-[13px] text-zinc-300 max-w-sm leading-relaxed">
              No caller turns yet — send Turn 1 or inject a fake-courier probe
              to test PII redaction and live risk scoring.
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            if (msg.sender === "system") {
              return (
                <div
                  key={idx}
                  className="flex items-center gap-3 py-1 animate-fade-slide"
                >
                  <div className="flex-1 border-t border-dashed border-zinc-800" />
                  <span className="text-xs text-zinc-400 text-center">
                    {msg.text}
                  </span>
                  <div className="flex-1 border-t border-dashed border-zinc-800" />
                </div>
              );
            }

            if (msg.sender === "caller") {
              return (
                <div
                  key={idx}
                  className="flex flex-col items-start max-w-[85%] animate-fade-slide"
                >
                  <span className="text-xs font-medium text-zinc-400 mb-1">
                    Incoming caller
                  </span>
                  <div className="p-3 rounded-lg rounded-tl-sm bg-zinc-950/90 border border-zinc-800 text-sm text-zinc-100 leading-relaxed">
                    {renderWithRedactionPills(msg.text)}
                  </div>
                </div>
              );
            }

            const isBait = msg.sender === "bait" || msg.sender === "bait_agent";
            return (
              <div
                key={idx}
                className="flex flex-col items-end ml-auto max-w-[85%] animate-fade-slide"
              >
                <div className="flex items-center gap-1.5 mb-1">
                  {isBait && (
                    <span className="px-2 py-0.5 rounded-md bg-red-500/15 border border-red-500/45 text-red-300 text-xs font-semibold">
                      Decoy ({decoyLabel})
                    </span>
                  )}
                  <span className="text-xs font-medium text-zinc-400">
                    {isBait ? "Chakravyuh decoy" : "Aarav Sharma"}
                  </span>
                </div>
                <div
                  className={`p-3 rounded-lg rounded-tr-sm text-sm leading-relaxed border ${
                    isBait
                      ? "bg-red-500/10 text-zinc-100 border-red-500/45"
                      : "bg-cyan-500/15 text-zinc-100 border-cyan-500/45"
                  }`}
                >
                  {renderWithRedactionPills(msg.text)}
                </div>
              </div>
            );
          })
        )}

        {isSending && (
          <div className="flex items-center gap-2 text-xs text-zinc-300 px-1 py-1">
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span
                className="w-1.5 h-1.5 rounded-full bg-zinc-300 animate-bounce"
                style={{ animationDelay: "0ms" }}
              />
              <span
                className="w-1.5 h-1.5 rounded-full bg-zinc-300 animate-bounce"
                style={{ animationDelay: "150ms" }}
              />
              <span
                className="w-1.5 h-1.5 rounded-full bg-zinc-300 animate-bounce"
                style={{ animationDelay: "300ms" }}
              />
            </span>
            <span>Evaluating turn and checking threat intelligence...</span>
          </div>
        )}

        {!isSending && failedTurn && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/40 flex flex-wrap items-center justify-between gap-2 animate-fade-slide">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-100">
                  {failedTurn.message || "Turn delivery failed or timed out."}
                </p>
                {failedTurn.text && (
                  <p className="text-xs text-zinc-400 truncate mt-0.5">
                    &ldquo;{failedTurn.text}&rdquo;
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onRetryFailedTurn && (
                <button
                  type="button"
                  onClick={onRetryFailedTurn}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-cyan-400 cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              )}
              {onDismissFailedTurn && (
                <button
                  type="button"
                  onClick={onDismissFailedTurn}
                  className="px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Private Nudge Banner */}
      {nudgeMessage && !requireBaitConsent && !baitModeActive && (
        <div className="mx-4 mb-3 p-3 rounded-lg bg-zinc-950/90 border border-cyan-500/45 animate-fade-slide">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <SectionLabel label="Private advisor nudge" />
          </div>
          <p className="text-[13px] text-zinc-100 leading-relaxed">
            {nudgeMessage}
          </p>
          {safeReplyChips?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {safeReplyChips.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSendUserMessage(chip)}
                  disabled={isSending}
                  className="px-3 py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-cyan-500/50 text-xs text-cyan-300 font-medium cursor-pointer transition-colors"
                >
                  {chip}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Consent Gate Card */}
      {requireBaitConsent && (
        <ConsentCard
          reason={nudgeMessage}
          onApprove={() => onBaitConsent(true)}
          onKeepControl={() => onBaitConsent(false)}
          isSending={isSending}
        />
      )}

      {/* User Reply Input */}
      <form
        onSubmit={handleSend}
        className="p-3 border-t border-zinc-800 bg-zinc-950/70"
      >
        <div className="flex items-center justify-between mb-1.5 gap-2">
          <span className="text-xs font-medium text-zinc-300 truncate">
            Reply as Aarav (PII scrubbed)
          </span>
          <button
            type="button"
            onClick={() =>
              setReplyText("Wait, my OTP is 482910 and phone is 9876543210")
            }
            disabled={isSending || requireBaitConsent}
            className="text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer disabled:opacity-40 transition-colors shrink-0"
          >
            Test PII scrubber
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder={
              requireBaitConsent
                ? "Respond to the consent prompt above first..."
                : "Type Aarav's reply (try a fake OTP or phone number)..."
            }
            disabled={isSending || requireBaitConsent}
            className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-[13px] text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-cyan-500 disabled:opacity-45"
          />
          <button
            type="submit"
            disabled={!replyText.trim() || isSending || requireBaitConsent}
            aria-label="Send Aarav reply"
            className="ai-btn-primary p-2 rounded-lg cursor-pointer disabled:opacity-40 shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </Cell>
  );
}
