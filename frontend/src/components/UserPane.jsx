import { useState, useEffect, useRef } from "react";
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Bot,
  Send,
  Lock,
  Sparkles,
  AlertOctagon,
  Package,
  User,
} from "lucide-react";

const REDACTION_SPLIT_RE = /(\[REDACTED_[A-Z0-9_]+\])/g;

function renderWithRedactionPills(text) {
  const parts = String(text || "").split(REDACTION_SPLIT_RE);
  return parts.map((part, idx) => {
    if (part.startsWith("[REDACTED_") && part.endsWith("]")) {
      return (
        <span
          key={idx}
          className="inline-flex items-center gap-1 mx-0.5 px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-mono text-[10px] font-semibold tracking-tight align-middle shadow-sm shadow-emerald-500/15"
        >
          <Lock className="w-2.5 h-2.5 shrink-0" />
          {part.slice(1, -1)}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

const TIER_STYLES = {
  OBSERVE: {
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
    border: "border-slate-800/90",
    label: "OBSERVE • SAFE",
  },
  NUDGE: {
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/50",
    border: "border-amber-500/40",
    label: "NUDGE • CAUTION",
  },
  INTERVENE: {
    badge: "bg-rose-500/20 text-rose-200 border-rose-500/60 animate-pulse",
    border: "border-rose-500/50",
    label: "INTERVENE • HIGH RISK",
  },
  BAIT: {
    badge: "bg-violet-500/20 text-violet-200 border-violet-500/60",
    border: "border-violet-500/50",
    label: "CHAKRAVYUH BAIT ACTIVE",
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

  const tierCfg = TIER_STYLES[defenseTier] || TIER_STYLES.OBSERVE;
  const order = orderContext?.order;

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
    <section
      className={`flex flex-col h-full bg-slate-900/75 backdrop-blur-md border ${tierCfg.border} rounded-2xl overflow-hidden shadow-xl transition-colors duration-300`}
    >
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-800/80 bg-slate-950/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-slate-800/90 border border-slate-700/70 flex items-center justify-center text-emerald-400">
            {defenseTier === "INTERVENE" ? (
              <ShieldAlert className="w-4 h-4 text-rose-400" />
            ) : defenseTier === "BAIT" ? (
              <Bot className="w-4 h-4 text-violet-400" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            )}
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100 tracking-wide">
              {orderContext?.user_name || "Aarav Sharma"}&apos;s Protected Shield
            </h2>
            <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-emerald-400" />
              Zero-Leak PII Scrubber ({piiProtectedTotal || 0} item
              {piiProtectedTotal === 1 ? "" : "s"} masked)
            </p>
          </div>
        </div>

        <span
          className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${tierCfg.badge}`}
        >
          {tierCfg.label}
        </span>
      </div>

      {/* Ground-Truth Order Verification Bar */}
      {order && (
        <div className="px-4 py-2 bg-slate-950/45 border-b border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 text-slate-300">
            <Package className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="font-mono font-semibold text-cyan-300">
              {order.order_id}
            </span>
            <span className="text-slate-500">•</span>
            <span className="truncate max-w-[180px] sm:max-w-none">
              {order.item}
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-medium text-[10px]">
            {order.payment_status}
          </span>
        </div>
      )}

      {/* Live Conversation Transcript */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-8">
            <div className="w-12 h-12 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center mb-3">
              <Shield className="w-6 h-6 text-cyan-400" />
            </div>
            <h3 className="text-sm font-semibold text-slate-200">
              Chakravyuh Real-Time Shield Standing By
            </h3>
            <p className="text-xs text-slate-400 mt-1.5 max-w-sm leading-relaxed">
              Click <strong className="text-cyan-300">Send Turn 1</strong> on
              the left panel to begin the incoming call simulation. Every turn
              is cross-checked against official policy and scrubbed for
              confidential PII.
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
                <div className="flex items-center gap-1.5 mb-1 px-1 text-[10px] text-slate-400">
                  {isCaller ? (
                    <>
                      <span className="font-semibold text-slate-300">
                        Incoming Caller
                      </span>
                      <span>• Turn {msg.turn}</span>
                    </>
                  ) : isBait ? (
                    <>
                      <Bot className="w-3 h-3 text-violet-400" />
                      <span className="font-semibold text-violet-300">
                        Chakravyuh Bait AI (Stalling Scammer)
                      </span>
                    </>
                  ) : (
                    <>
                      <User className="w-3 h-3 text-cyan-400" />
                      <span className="font-semibold text-cyan-300">
                        Aarav (Protected)
                      </span>
                      {msg.piiRedactedCount > 0 && (
                        <span className="text-emerald-400 font-medium">
                          • {msg.piiRedactedCount} PII masked
                        </span>
                      )}
                    </>
                  )}
                </div>

                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                    isCaller
                      ? "bg-slate-800/85 border-slate-700/80 text-slate-100 rounded-tl-sm"
                      : isBait
                      ? "bg-violet-600/20 border-violet-500/50 text-violet-100 rounded-tr-sm shadow-md shadow-violet-500/10"
                      : "bg-cyan-500/15 border-cyan-500/40 text-cyan-50 rounded-tr-sm"
                  }`}
                >
                  {renderWithRedactionPills(msg.text)}
                </div>
              </div>
            );
          })
        )}

        {isSending && (
          <div className="flex items-center gap-2 text-xs text-cyan-300 px-2 py-1">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
            <span>Evaluating call turn &amp; checking live threat intel...</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Consent-Gated Bait Mode Takeover Prompt */}
      {requireBaitConsent && !baitModeActive && (
        <div className="mx-3 mb-2 p-3.5 rounded-xl bg-gradient-to-r from-rose-950/90 to-violet-950/90 border border-rose-500/60 shadow-lg shadow-rose-500/15 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertOctagon className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-xs font-bold text-rose-100 uppercase tracking-wide">
                High-Risk Scam Detected — Approve Bait Takeover?
              </h3>
              <p className="text-[11px] text-slate-200 mt-0.5 leading-snug">
                Let Chakravyuh AI take over as a decoy persona to stall the
                scammer and extract their fake UPI/links for forensics. Zero
                real user data will ever be shared.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onBaitConsent(true)}
              disabled={isSending}
              className="flex-1 py-2 px-3 rounded-lg bg-violet-500 hover:bg-violet-400 text-slate-950 font-bold text-xs transition-all cursor-pointer disabled:opacity-50"
            >
              Approve Bait Mode
            </button>
            <button
              type="button"
              onClick={() => onBaitConsent(false)}
              disabled={isSending}
              className="py-2 px-3 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-medium transition-all cursor-pointer disabled:opacity-50"
            >
              Keep Control
            </button>
          </div>
        </div>
      )}

      {/* Active Bait Mode Status Bar */}
      {baitModeActive && (
        <div className="mx-3 mb-2 px-3.5 py-2.5 rounded-xl bg-violet-500/20 border border-violet-400/50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-violet-100">
            <Bot className="w-4 h-4 text-violet-300 shrink-0 animate-bounce" />
            <span>
              <strong>Bait Persona Active</strong> — safely stalling caller
            </span>
          </div>
          <button
            type="button"
            onClick={() => onBaitConsent(false)}
            disabled={isSending}
            className="px-2.5 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-violet-400/40 text-violet-200 text-[11px] font-medium cursor-pointer"
          >
            Disengage
          </button>
        </div>
      )}

      {/* Private Nudge + Safe Reply Chips */}
      {nudgeMessage && !baitModeActive && (
        <div
          className={`mx-3 mb-2 p-3 rounded-xl border space-y-2 ${
            defenseTier === "INTERVENE"
              ? "bg-rose-500/15 border-rose-500/40"
              : "bg-amber-500/15 border-amber-500/40"
          }`}
        >
          <div className="flex items-start gap-2">
            <Sparkles
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                defenseTier === "INTERVENE" ? "text-rose-400" : "text-amber-400"
              }`}
            />
            <p className="text-[11px] text-slate-100 leading-snug">
              <strong className="uppercase tracking-wide mr-1">
                Private Shield Tip:
              </strong>
              {nudgeMessage}
            </p>
          </div>

          {safeReplyChips?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {safeReplyChips.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => !isSending && onSendUserMessage(chip)}
                  disabled={isSending}
                  className="text-left text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-700 hover:border-cyan-400/60 text-cyan-200 transition-all cursor-pointer disabled:opacity-50"
                >
                  &ldquo;{chip}&rdquo;
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Aarav's Reply Box + 1-Click PII Scrubber Test */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-slate-800/80 bg-slate-950/70 space-y-2"
      >
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] text-slate-400">
            Reply as Aarav (Auto-Scrubbed Before Leaving Device)
          </span>
          <button
            type="button"
            onClick={handleTestPii}
            disabled={isSending}
            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Lock className="w-2.5 h-2.5" />
            Test OTP/Phone Redaction
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Type Aarav's reply (try typing a fake OTP or phone number)..."
            disabled={isSending}
            className="flex-1 bg-slate-900/90 border border-slate-700/80 focus:border-emerald-500/70 focus:outline-none rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={isSending || !replyText.trim()}
            className="p-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold transition-all cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </section>
  );
}