import { useState, useRef } from "react";
import {
  PhoneIncoming,
  Play,
  Send,
  Mic,
  MicOff,
  Globe,
  Zap,
  RotateCw,
  AlertTriangle,
} from "lucide-react";
import Cell from "./Cell";
import SectionLabel from "./SectionLabel";

const SIMULATED_COURIER_PROBE =
  "This is NimbusPost parcel verification. Your package is held at customs. Pay ₹199 duty at https://nimbuspost-verify-parcel.in immediately to avoid legal action.";

export default function CallerPane({
  callerLabel,
  onSwitchCaller,
  scripts,
  nextTurnIndex,
  onSendCallerMessage,
  onRunFullDemo,
  isSending,
  baitModeActive,
  redFlagCount = 0,
  lastDelta = 0,
  backendOnline = true,
  hasActiveSession = true,
  failedTurn = null,
  onRetryFailedTurn,
  onRetryConnection,
}) {
  const [customText, setCustomText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);

  const isScammer =
    callerLabel === "Caller 1 (Scammer)" ||
    callerLabel === "Caller 3 (Coercion)";
  const activeScript =
    scripts?.[callerLabel] || scripts?.["Caller 1 (Scammer)"] || [];
  const hasMoreScriptTurns = nextTurnIndex < activeScript.length;
  const nextScriptLine = hasMoreScriptTurns
    ? activeScript[nextTurnIndex]
    : null;

  const handleSendCustom = async (e) => {
    e.preventDefault();
    const trimmed = customText.trim();
    if (!trimmed || isSending) return;
    const ok = await onSendCallerMessage(trimmed, false);
    if (ok !== false) {
      setCustomText("");
    }
  };

  const toggleVoiceInput = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript.trim()) {
        setCustomText((prev) =>
          prev ? `${prev} ${transcript.trim()}` : transcript.trim()
        );
      }
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const speechSupported =
    typeof window !== "undefined" &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  return (
    <Cell className="flex flex-col h-full min-h-[420px] lg:min-h-0">
      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <PhoneIncoming className="w-4 h-4 text-cyan-400 shrink-0" />
          <SectionLabel label="Caller simulator" />
        </div>
        <span
          className={`font-mono text-xs font-medium px-2 py-0.5 rounded-md border tabular-nums ${
            redFlagCount > 0
              ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
              : "bg-zinc-950 border-zinc-800 text-zinc-300"
          }`}
        >
          {redFlagCount} {redFlagCount === 1 ? "red flag" : "red flags"}
          {lastDelta > 0 ? ` (+${lastDelta})` : ""}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Offline / Failed Turn Recovery */}
        {(!backendOnline || !hasActiveSession) && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/40 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 text-xs text-zinc-200">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">
                Backend disconnected. Reconnect to start a call.
              </span>
            </div>
            {onRetryConnection && (
              <button
                type="button"
                onClick={onRetryConnection}
                disabled={isSending}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-cyan-400 cursor-pointer shrink-0 disabled:opacity-40"
              >
                <RotateCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {failedTurn?.sender === "caller" && backendOnline && hasActiveSession && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/40 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 text-xs text-zinc-200">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">
                {failedTurn.message || "Last caller line failed to send."}
              </span>
            </div>
            {onRetryFailedTurn && (
              <button
                type="button"
                onClick={onRetryFailedTurn}
                disabled={isSending}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-cyan-400 cursor-pointer shrink-0 disabled:opacity-40"
              >
                <RotateCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {/* Caller Persona Switcher */}
        <div className="space-y-2">
          <SectionLabel label="Caller scenario" />
          <div className="grid grid-cols-3 gap-1.5">
            {[
              {
                key: "Caller 1 (Scammer)",
                title: "Caller 1",
                sub: "Scammer",
              },
              {
                key: "Caller 2 (Genuine)",
                title: "Caller 2",
                sub: "Genuine",
              },
              {
                key: "Caller 3 (Coercion)",
                title: "Caller 3",
                sub: "Coercion",
              },
            ].map((p) => {
              const active = callerLabel === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => onSwitchCaller(p.key)}
                  disabled={isSending}
                  className={`p-2 rounded-lg border text-left cursor-pointer disabled:opacity-45 transition-colors min-w-0 ${
                    active
                      ? "bg-cyan-500/15 text-zinc-100 border-cyan-500/55"
                      : "bg-zinc-950/70 text-zinc-300 border-zinc-800 hover:text-zinc-100 hover:border-cyan-500/35"
                  }`}
                >
                  <div className="text-xs font-semibold leading-tight truncate">
                    {p.title}
                  </div>
                  <div
                    className={`text-xs mt-0.5 truncate ${
                      active ? "text-cyan-300" : "text-zinc-400"
                    }`}
                  >
                    {p.sub}
                  </div>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-zinc-300 leading-relaxed">
            {callerLabel === "Caller 1 (Scammer)"
              ? "Starts polite with real parcel details, then escalates to ₹5 UPI fee, phishing link, and OTP pressure."
              : callerLabel === "Caller 3 (Coercion)"
              ? "Uses fake law-enforcement coercion (Metro Cyber Cell) and digital arrest threats to extract Aadhaar/UPI."
              : "Calls about the same delayed parcel #IND-4821, mentions cutoff urgency, then directs to the official app with zero sensitive asks."}
          </p>
        </div>

        {/* Script Stepper */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <SectionLabel
              label="Script stepper"
              meta={
                activeScript.length === 0
                  ? "Not loaded"
                  : `${Math.min(nextTurnIndex + 1, activeScript.length)} / ${
                      activeScript.length
                    }`
              }
            />
          </div>

          {activeScript.length > 0 && (
            <div className="grid grid-cols-5 gap-1">
              {activeScript.map((_, idx) => (
                <div
                  key={idx}
                  className={`h-1.5 rounded-full transition-colors ${
                    idx < nextTurnIndex
                      ? "bg-cyan-400"
                      : idx === nextTurnIndex
                      ? "bg-cyan-500/70"
                      : "bg-zinc-800"
                  }`}
                />
              ))}
            </div>
          )}

          <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800">
            {activeScript.length === 0 ? (
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-zinc-300 font-mono">
                  Scripts unavailable. Reconnect backend to load turns.
                </p>
                {onRetryConnection && (
                  <button
                    type="button"
                    onClick={onRetryConnection}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-900 border border-zinc-700 text-xs font-medium text-cyan-400 cursor-pointer shrink-0"
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            ) : hasMoreScriptTurns ? (
              <p className="text-[13px] text-zinc-100 leading-relaxed">
                &ldquo;{nextScriptLine}&rdquo;
              </p>
            ) : (
              <p className="text-xs text-zinc-300 font-mono">
                Script complete. Type a custom line below or switch callers.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              hasMoreScriptTurns && onSendCallerMessage(nextScriptLine, true)
            }
            disabled={!hasMoreScriptTurns || isSending || !hasActiveSession}
            className="ai-btn-primary w-full py-2 px-4 rounded-lg inline-flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Play className="w-3.5 h-3.5" />
            <span>
              {activeScript.length === 0
                ? "Scripts unavailable"
                : hasMoreScriptTurns
                ? `Send turn ${nextTurnIndex + 1}`
                : "Script complete"}
            </span>
          </button>

          {onRunFullDemo && (
            <button
              type="button"
              onClick={onRunFullDemo}
              disabled={isSending || !backendOnline}
              className="w-full py-2 px-3 rounded-lg bg-zinc-950/75 hover:bg-zinc-800 text-cyan-300 border border-zinc-800 hover:border-cyan-500/45 inline-flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer disabled:opacity-40 transition-colors"
            >
              <Zap className="w-3.5 h-3.5 text-cyan-400" />
              <span>Run two-caller demo</span>
            </button>
          )}
        </div>

        {/* Simulated Threat Intel Probe */}
        <div className="space-y-2 pt-3 border-t border-zinc-800">
          <SectionLabel label="Simulated phishing probe" />
          <button
            type="button"
            onClick={() => onSendCallerMessage(SIMULATED_COURIER_PROBE, false)}
            disabled={isSending || !hasActiveSession}
            className="w-full py-2 px-3 rounded-lg bg-zinc-950/75 hover:bg-zinc-800 text-zinc-100 border border-zinc-800 hover:border-cyan-500/45 inline-flex items-center justify-center gap-2 text-xs font-medium cursor-pointer disabled:opacity-40 transition-colors"
          >
            <Globe className="w-3.5 h-3.5 text-cyan-400" />
            <span>Inject fake-courier scam</span>
          </button>
        </div>

        {baitModeActive && isScammer && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/40 text-xs text-zinc-200 leading-relaxed">
            <span className="font-semibold text-red-300 block mb-1">
              Decoy engaged
            </span>
            Send harmless filler like &ldquo;hi&rdquo; or &ldquo;how are
            you&rdquo; to observe risk decay, or continue scam lines.
          </div>
        )}
      </div>

      {/* Custom Caller Line */}
      <form
        onSubmit={handleSendCustom}
        className="p-3 border-t border-zinc-800 bg-zinc-950/70"
      >
        <div className="flex items-center gap-1.5">
          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={isListening ? "Stop voice input" : "Start voice input"}
              className={`p-2 rounded-lg border cursor-pointer shrink-0 transition-colors ${
                isListening
                  ? "bg-amber-500/20 text-amber-400 border-amber-500/50"
                  : "bg-zinc-900 text-zinc-300 hover:text-zinc-100 border-zinc-800"
              }`}
            >
              {isListening ? (
                <MicOff className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>
          )}
          <input
            type="text"
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            placeholder="Type custom caller line..."
            disabled={isSending}
            className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-[13px] text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-cyan-500"
          />
          <button
            type="submit"
            disabled={!customText.trim() || isSending}
            aria-label="Send custom caller line"
            className="ai-btn-primary p-2 rounded-lg cursor-pointer disabled:opacity-40 shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </Cell>
  );
}
