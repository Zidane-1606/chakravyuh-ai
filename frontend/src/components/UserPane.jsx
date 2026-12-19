import { useState, useEffect, useRef } from "react";
import { Send, Lock } from "lucide-react";
import Cell from "./Cell";
import CornerBrackets from "./CornerBrackets";
import ConsentCard from "./ConsentCard";

const REDACTION_SPLIT_RE = /([<[]REDACTED_[A-Z0-9_]+[>\]])/g;

function renderWithRedactionPills(text) {
  const parts = String(text || "").split(REDACTION_SPLIT_RE);
  return parts.map((part, idx) => {
    const isAngle = part.startsWith("<REDACTED_") && part.endsWith(">");
    const isSquare = part.startsWith("[REDACTED_") && part.endsWith("]");
    if (isAngle || isSquare) {
      return (
        <span
          key={idx}
          className="inline-flex items-center gap-1 mx-0.5 px-1.5 py-0.5 bg-[#FF6B1A]/15 border border-[#FF6B1A] text-[#111111] font-mono text-[12px] font-semibold align-middle"
        >
          <Lock className="w-3 h-3 shrink-0 text-[#FF6B1A]" />
          {part.slice(1, -1)}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

const TIER_BADGE = {
  OBSERVE: { bg: "bg-[#16A34A]/15", border: "border-[#16A34A]", text: "text-[#16A34A]", dot: "bg-[#16A34A]", label: "OBSERVE" },
  NUDGE: { bg: "bg-[#D97706]/15", border: "border-[#D97706]", text: "text-[#D97706]", dot: "bg-[#D97706]", label: "NUDGE" },
  INTERVENE: { bg: "bg-[#DC2626]/15", border: "border-[#DC2626]", text: "text-[#DC2626]", dot: "bg-[#DC2626]", label: "INTERVENE" },
  BAIT: { bg: "bg-[#7C3AED]/15", border: "border-[#7C3AED]", text: "text-[#7C3AED]", dot: "bg-[#7C3AED]", label: "BAIT" },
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
  calls,
  activeCallId,
  onSelectCall,
  onSendUserMessage,
  onBaitConsent,
  isSending,
  piiProtectedTotal,
}) {
  const [replyText, setReplyText] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, nudgeMessage, requireBaitConsent, isSending]);

  const order = orderContext?.order;
  const badge = TIER_BADGE[defenseTier] || TIER_BADGE.OBSERVE;
  const showConsentGate = requireBaitConsent && !baitModeActive && riskScore >= 60;

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || isSending || showConsentGate) return;
    onSendUserMessage(trimmed);
    setReplyText("");
  };

  const handleTestPii = () => {
    if (isSending || showConsentGate) return;
    onSendUserMessage(
      "Wait, my OTP is 482910 and my phone number is 9876543210 — is that what you need?"
    );
  };

  return (
    <Cell brackets className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#BDBDBD] bg-[#F7F7F7] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-[#FF6B1A] inline-block" />
            <h2 className="font-mono-label text-[13px] font-bold text-[#111111] truncate">
              AARAV&apos;S CALL SHIELD
            </h2>
          </div>
          <p className="font-mono text-[12px] text-[#5E5E5E] mt-0.5 truncate">
            {order
              ? `${order.item} (${order.order_id})`
              : "Zero-leak PII scrubber active"}
            {piiProtectedTotal > 0 && (
              <span className="text-[#111111] font-semibold">
                {" "}
                · {piiProtectedTotal} PII MASKED
              </span>
            )}
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 font-mono-label text-[12px] font-bold px-2.5 py-1 border shrink-0 ${badge.bg} ${badge.border} ${badge.text}`}
        >
          <span className={`w-2 h-2 ${badge.dot} inline-block`} />
          {badge.label}
        </span>
      </div>

      {/* Multi-Call Thread Tab Strip */}
      {calls?.length > 0 && (
        <div className="px-4 py-2 border-b border-[#BDBDBD] bg-[#EDEDED] flex items-center gap-2 overflow-x-auto shrink-0">
          {calls.map((c) => {
            const isSel = c.call_id === activeCallId;
            const roleTag =
              c.caller_label === "Caller 1"
                ? "Scammer"
                : c.caller_label === "Caller 2"
                ? "Genuine"
                : c.caller_label;
            return (
              <button
                key={c.call_id}
                type="button"
                onClick={() => onSelectCall?.(c.call_id)}
                className={`px-2.5 py-1 border font-mono-label text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isSel
                    ? "bg-[#111111] border-[#111111] text-white"
                    : "bg-[#F7F7F7] border-[#BDBDBD] text-[#111111] hover:border-[#FF6B1A]"
                }`}
              >
                {`Call ${c.call_number} - ${roleTag} - ${c.defense_tier}`}
              </button>
            );
          })}
        </div>
      )}

      {/* Bait Active Banner (Top of Chat) */}
      {baitModeActive && (
        <div className="mx-4 mt-3 px-3.5 py-2.5 bg-[#7C3AED]/10 border-2 border-[#7C3AED] flex flex-wrap items-center justify-between gap-2 shrink-0 animate-slide-in">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 bg-[#7C3AED] inline-block" />
            <span className="font-mono text-[12px] font-bold text-[#111111]">
              Bait persona: {decoyPersona || "Ramesh, Pune"} · Turn {baitTurns || 0}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onBaitConsent(false)}
            disabled={isSending}
            className="px-2.5 py-1 bg-[#F7F7F7] hover:bg-white border border-[#111111] font-mono-label text-[11px] font-bold text-[#111111] cursor-pointer"
          >
            DISENGAGE
          </button>
        </div>
      )}

      {/* Auto-Disengaged Banner */}
      {!baitModeActive && baitAutoDisengaged && (
        <div className="mx-4 mt-3 px-3.5 py-2 bg-[#F7F7F7] border border-dashed border-[#5E5E5E] text-center shrink-0 animate-slide-in">
          <span className="font-mono text-[12px] font-semibold text-[#5E5E5E]">
            Bait ended - caller went benign
          </span>
        </div>
      )}

      {/* Live Conversation Transcript */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 bg-[#E4E4E4]/50">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <div className="p-5 bg-[#F7F7F7] border border-[#BDBDBD] max-w-md space-y-2">
              <p className="font-mono-label text-[12px] font-bold text-[#111111]">
                STANDING BY FOR INCOMING CALL
              </p>
              <p className="text-[14px] text-[#5E5E5E] leading-relaxed">
                Click <span className="font-mono font-bold text-[#111111]">SEND TURN 1</span> in
                the left cell to simulate the call. Every turn is analyzed and
                scrubbed for confidential PII.
              </p>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isCaller = msg.sender === "caller";
            const isBait = msg.sender === "bait_agent";
            const isSystem = msg.sender === "system";

            if (isSystem) {
              return (
                <div
                  key={msg.id}
                  className="py-1.5 border-y border-dashed border-[#BDBDBD] text-center font-mono text-[12px] text-[#5E5E5E] animate-slide-in"
                >
                  {msg.text}
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className={`flex flex-col animate-slide-in ${
                  isCaller ? "items-start" : "items-end"
                }`}
              >
                <div className="flex items-center gap-2 mb-1 font-mono text-[11px] text-[#5E5E5E]">
                  {isCaller ? (
                    <span>CALLER · T{msg.turn}</span>
                  ) : isBait ? (
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#7C3AED]">
                      <span className="px-1.5 py-0.5 bg-[#7C3AED] text-white text-[10px]">
                        DECOY
                      </span>
                      RAMESH (STALLING)
                    </span>
                  ) : (
                    <span>
                      AARAV (PROTECTED)
                      {msg.piiRedactedCount > 0
                        ? ` · ${msg.piiRedactedCount} PII MASKED`
                        : ""}
                    </span>
                  )}
                </div>

                <div
                  className={`max-w-[84%] px-4 py-2.5 text-[15px] leading-relaxed ${
                    isCaller
                      ? "bg-white border border-[#111111] text-[#111111]"
                      : isBait
                      ? "bg-[#F7F7F7] border-2 border-[#7C3AED] text-[#111111]"
                      : "bg-[#111111] border border-[#111111] text-white"
                  }`}
                >
                  {renderWithRedactionPills(msg.text)}
                </div>
              </div>
            );
          })
        )}

        {/* Skeleton Typing Dots while Processing */}
        {isSending && (
          <div className="flex items-center gap-2 px-3 py-2 bg-[#F7F7F7] border border-[#BDBDBD] w-fit animate-slide-in">
            <span className="font-mono-label text-[11px] text-[#5E5E5E]">
              EVALUATING
            </span>
            <span className="flex gap-1">
              <span className="w-1.5 h-1.5 bg-[#FF6B1A] animate-pulse" />
              <span className="w-1.5 h-1.5 bg-[#FF6B1A] animate-pulse" />
              <span className="w-1.5 h-1.5 bg-[#FF6B1A] animate-pulse" />
            </span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Consent Card (INTERVENE) */}
      {showConsentGate && (
        <ConsentCard
          reason={nudgeMessage}
          onApprove={() => onBaitConsent(true)}
          onKeepControl={() => onBaitConsent(false)}
          isSending={isSending}
        />
      )}

      {/* Private Nudge Card (NUDGE) */}
      {nudgeMessage && !baitModeActive && !showConsentGate && (
        <div className="relative mx-4 mb-3 p-3.5 bg-[#F7F7F7] border-2 border-[#D97706] space-y-2.5 animate-slide-in">
          <CornerBrackets color="#D97706" size={8} />
          <p className="text-[14px] text-[#111111] leading-snug">
            <span className="font-mono-label text-[12px] font-bold text-[#D97706] mr-2">
              SHIELD NUDGE:
            </span>
            {nudgeMessage}
          </p>

          {safeReplyChips?.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {safeReplyChips.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={isSending}
                  onClick={() => onSendUserMessage(chip)}
                  className="text-left text-[13px] px-3 py-1.5 bg-white hover:bg-[#EDEDED] border border-[#111111] text-[#111111] font-medium transition-colors cursor-pointer disabled:opacity-40"
                >
                  &ldquo;{chip}&rdquo;
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* User Reply Bar */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-[#BDBDBD] bg-[#F7F7F7] space-y-1.5"
      >
        <div className="flex items-center justify-between font-mono-label text-[11px] text-[#5E5E5E]">
          <span>
            {showConsentGate
              ? "REPLY DISABLED — APPROVE OR KEEP CONTROL ABOVE"
              : "REPLY AS AARAV (AUTO-SCRUBBED)"}
          </span>
          <button
            type="button"
            onClick={handleTestPii}
            disabled={isSending || showConsentGate}
            className="text-[#FF6B1A] hover:underline font-bold cursor-pointer disabled:opacity-40"
          >
            Test OTP/Phone redaction
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            disabled={isSending || showConsentGate}
            placeholder={
              showConsentGate
                ? "Consent required before replying..."
                : "Type Aarav's reply (try entering a fake OTP or phone)..."
            }
            className="flex-1 min-w-0 px-3 py-2 bg-white border border-[#111111] text-[14px] text-[#111111] placeholder:text-[#5E5E5E] disabled:bg-[#E4E4E4] disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!replyText.trim() || isSending || showConsentGate}
            aria-label="Send Aarav reply"
            className="bp-btn-primary p-2 cursor-pointer disabled:opacity-40 shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </Cell>
  );
}
