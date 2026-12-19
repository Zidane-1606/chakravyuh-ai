import { useState, useEffect, useRef } from "react";
import { Send, Lock } from "lucide-react";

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
          className="inline-flex items-center gap-1 mx-0.5 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 font-mono text-[11px] font-medium align-middle"
        >
          <Lock className="w-2.5 h-2.5 shrink-0" />
          {part.slice(1, -1)}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

const TIER_PILL = {
  OBSERVE: "bg-zinc-800/80 text-zinc-300 border-zinc-700",
  NUDGE: "bg-amber-500/15 text-amber-300 border-amber-500/40",
  INTERVENE: "bg-red-500/15 text-red-300 border-red-500/40",
  BAIT: "bg-cyan-500/15 text-cyan-300 border-cyan-500/40",
};

const TIER_LABEL = {
  OBSERVE: "Observe",
  NUDGE: "Nudge · Caution",
  INTERVENE: "Intervene · High Risk",
  BAIT: "Bait Active",
};

export default function UserPane({
  messages,
  orderContext,
  defenseTier,
  nudgeMessage,
  safeReplyChips,
  requireBaitConsent,
  baitModeActive,
  onSendUserMessage,
  onBaitConsent,
  isSending,
  piiProtectedTotal,
}) {
  const [replyText, setReplyText] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, nudgeMessage, requireBaitConsent]);

  const order = orderContext?.order;
  const pillStyle = TIER_PILL[defenseTier] || TIER_PILL.OBSERVE;
  const pillLabel = TIER_LABEL[defenseTier] || TIER_LABEL.OBSERVE;

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || isSending) return;
    onSendUserMessage(trimmed);
    setReplyText("");
  };

  const handleTestPii = () => {
    if (isSending) return;
    onSendUserMessage(
      "Wait, my OTP is 482910 and my phone number is 9876543210 — is that what you need?"
    );
  };

  return (
    <div className="flex flex-col h-full">
      {/* Center Hero Header (Single Defense Status Pill Lives Here) */}
      <div className="px-5 py-3 border-b border-zinc-800/80 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-medium text-zinc-100 truncate">
            {orderContext?.user_name || "Aarav Sharma"}&apos;s Call Shield
          </h2>
          <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
            {order ? (
              <>
                <span className="font-mono text-zinc-400">
                  {order.order_id}
                </span>
                {" · "}
                {order.item}
                {" · "}
                {order.payment_status}
              </>
            ) : (
              "Zero-leak PII scrubber active"
            )}
            {" · "}
            {piiProtectedTotal || 0} PII masked
          </p>
        </div>

        <span
          className={`text-[11px] font-medium px-2.5 py-1 rounded-full border shrink-0 ${pillStyle}`}
        >
          {pillLabel}
        </span>
      </div>

      {/* Live Conversation Transcript */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <p className="text-sm font-medium text-zinc-200">
              Standing by for incoming call
            </p>
            <p className="text-[13px] text-zinc-500 mt-1.5 max-w-md leading-relaxed">
              Click <span className="text-zinc-200">Send Turn 1</span> in the
              left panel to simulate the call. Every turn is checked against
              policy and scrubbed for confidential PII.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isCaller = msg.sender === "caller";
            const isBait = msg.sender === "bait_agent";

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  isCaller ? "items-start" : "items-end"
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1 px-0.5 text-[11px] text-zinc-500">
                  {isCaller ? (
                    <span>Incoming Caller · Turn {msg.turn}</span>
                  ) : isBait ? (
                    <span className="text-cyan-400">
                      Chakravyuh Bait AI · Stalling
                    </span>
                  ) : (
                    <span>
                      Aarav (Protected)
                      {msg.piiRedactedCount > 0
                        ? ` · ${msg.piiRedactedCount} PII masked`
                        : ""}
                    </span>
                  )}
                </div>

                <div
                  className={`max-w-[82%] rounded-xl px-4 py-2.5 text-[13px] leading-relaxed border ${
                    isCaller
                      ? "bg-[#141417] border-zinc-800 text-zinc-100 rounded-tl-xs"
                      : isBait
                      ? "bg-cyan-500/10 border-cyan-500/35 text-zinc-100 rounded-tr-xs"
                      : "bg-zinc-900 border-zinc-700/80 text-zinc-100 rounded-tr-xs"
                  }`}
                >
                  {renderWithRedactionPills(msg.text)}
                </div>
              </div>
            );
          })
        )}

        {isSending && (
          <div className="text-[11px] text-zinc-500 px-1">
            Evaluating turn and checking threat intelligence...
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Consent-Gated Bait Mode Takeover Prompt */}
      {requireBaitConsent && !baitModeActive && (
        <div className="mx-5 mb-3 p-3.5 rounded-lg bg-[#141417] border border-red-500/40 space-y-2.5">
          <div>
            <p className="text-[13px] font-semibold text-red-300">
              High-risk scam detected — hand off to Bait AI?
            </p>
            <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
              Chakravyuh will stall the caller using a decoy persona to extract
              fake UPI handles and links. Zero real user data is shared.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onBaitConsent(true)}
              disabled={isSending}
              className="px-3.5 py-1.5 rounded-md bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-semibold text-[13px] transition-colors cursor-pointer disabled:opacity-40"
            >
              Approve Bait Mode
            </button>
            <button
              type="button"
              onClick={() => onBaitConsent(false)}
              disabled={isSending}
              className="px-3 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[13px] transition-colors cursor-pointer disabled:opacity-40"
            >
              Keep Control
            </button>
          </div>
        </div>
      )}

      {/* Active Bait Status Strip */}
      {baitModeActive && (
        <div className="mx-5 mb-3 px-3.5 py-2 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-between gap-2">
          <span className="text-[13px] text-cyan-200">
            Bait persona active — safely stalling caller
          </span>
          <button
            type="button"
            onClick={() => onBaitConsent(false)}
            disabled={isSending}
            className="px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[11px] font-medium cursor-pointer"
          >
            Disengage
          </button>
        </div>
      )}

      {/* Private Nudge + Safe Reply Chips */}
      {nudgeMessage && !baitModeActive && (
        <div
          className={`mx-5 mb-3 p-3.5 rounded-lg border space-y-2.5 ${
            defenseTier === "INTERVENE"
              ? "bg-red-500/8 border-red-500/30"
              : "bg-amber-500/8 border-amber-500/30"
          }`}
        >
          <p className="text-[13px] text-zinc-200 leading-relaxed">
            <span
              className={`text-[11px] font-semibold uppercase tracking-wider mr-2 ${
                defenseTier === "INTERVENE"
                  ? "text-red-400"
                  : "text-amber-400"
              }`}
            >
              Shield Tip
            </span>
            {nudgeMessage}
          </p>

          {safeReplyChips?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {safeReplyChips.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => !isSending && onSendUserMessage(chip)}
                  disabled={isSending}
                  className="text-left text-[11px] px-2.5 py-1.5 rounded-md bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 hover:border-cyan-500/50 text-zinc-300 transition-colors cursor-pointer disabled:opacity-40"
                >
                  &ldquo;{chip}&rdquo;
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Aarav's Reply Composer */}
      <form
        onSubmit={handleSubmit}
        className="px-5 py-3 border-t border-zinc-800/80 bg-[#09090b] space-y-2"
      >
        <div className="flex items-center justify-between text-[11px] text-zinc-500">
          <span>Reply as Aarav (auto-scrubbed before leaving device)</span>
          <button
            type="button"
            onClick={handleTestPii}
            disabled={isSending}
            className="text-cyan-400 hover:text-cyan-300 font-medium transition-colors cursor-pointer disabled:opacity-40"
          >
            Test OTP/Phone redaction
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Type Aarav's reply (try entering a fake OTP or phone number)..."
            disabled={isSending}
            className="flex-1 bg-zinc-900 border border-zinc-800 focus:border-cyan-500/60 focus:outline-none rounded-lg px-3 py-2 text-[13px] text-zinc-100 placeholder:text-zinc-600"
          />
          <button
            type="submit"
            disabled={isSending || !replyText.trim()}
            className="px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-zinc-950 font-semibold transition-colors cursor-pointer shrink-0 flex items-center justify-center"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}