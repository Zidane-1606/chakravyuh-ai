import { useState, useRef } from "react";
import {
  PhoneIncoming,
  Mic,
  MicOff,
  Send,
  Play,
  AlertTriangle,
  ShieldCheck,
  Globe,
  Radio,
} from "lucide-react";

function formatTimer(totalSeconds) {
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const secs = String(totalSeconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

const LIVE_OLOSTEP_PROBE =
  "Sir I am calling from India Post Speed Post customs desk — pay ₹5 UPI verification fee at indiapost-verify-parcel.in or share your OTP immediately.";

export default function CallerPane({
  callerLabel,
  onSwitchCaller,
  scripts,
  nextTurnIndex,
  onSendCallerMessage,
  isSending,
  defenseTier,
  callSeconds,
  baitModeActive,
}) {
  const [customText, setCustomText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);

  const activeScript = scripts?.[callerLabel];
  const turns = activeScript?.turns || [];
  const hasNextTurn = nextTurnIndex < turns.length;
  const upcomingText = hasNextTurn ? turns[nextTurnIndex] : null;

  const handleSendNext = () => {
    if (!upcomingText || isSending) return;
    onSendCallerMessage(upcomingText, true);
  };

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    const trimmed = customText.trim();
    if (!trimmed || isSending) return;
    onSendCallerMessage(trimmed, false);
    setCustomText("");
  };

  const toggleVoiceInput = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Voice input requires Chrome or Edge browser.");
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || "";
      if (spoken) {
        setCustomText((prev) => (prev ? `${prev} ${spoken}` : spoken));
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const callerDotColor =
    defenseTier === "BAIT"
      ? "bg-violet-400"
      : defenseTier === "INTERVENE"
      ? "bg-rose-500"
      : defenseTier === "NUDGE"
      ? "bg-amber-400"
      : "bg-emerald-400";

  return (
    <section className="flex flex-col h-full bg-slate-900/70 backdrop-blur-md border border-slate-800/90 rounded-2xl overflow-hidden shadow-xl">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-800/80 bg-slate-950/60 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-slate-800/90 border border-slate-700/70 text-cyan-400">
            <PhoneIncoming className="w-4 h-4" />
            <span
              className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full ${callerDotColor} animate-pulse`}
            />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100 tracking-wide">
              Caller Simulator
            </h2>
            <p className="text-[11px] text-slate-400">
              Incoming Call Stream • {formatTimer(callSeconds)}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
          <Radio className="w-3 h-3 text-cyan-400 animate-pulse" />
          Live Line
        </span>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Caller Profile Switcher */}
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Select Demo Persona
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSwitchCaller("Caller 1")}
              disabled={isSending}
              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                callerLabel === "Caller 1"
                  ? "bg-rose-500/15 border-rose-500/60 text-rose-100 shadow-sm shadow-rose-500/10"
                  : "bg-slate-950/50 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>Caller 1</span>
              </div>
              <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                Evolving Scammer
              </p>
            </button>

            <button
              type="button"
              onClick={() => onSwitchCaller("Caller 2")}
              disabled={isSending}
              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                callerLabel === "Caller 2"
                  ? "bg-emerald-500/15 border-emerald-500/60 text-emerald-100 shadow-sm shadow-emerald-500/10"
                  : "bg-slate-950/50 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Caller 2</span>
              </div>
              <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                Genuine Courier
              </p>
            </button>
          </div>
          {activeScript?.description && (
            <p className="text-[11px] text-slate-400 mt-2 leading-relaxed bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/70">
              {activeScript.description}
            </p>
          )}
        </div>

        {/* 1-Click Scripted Stepper */}
        <div className="bg-slate-950/60 border border-slate-800/90 rounded-xl p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
              1-Click Stage Stepper
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              Turn {Math.min(nextTurnIndex + 1, turns.length)} / {turns.length || 0}
            </span>
          </div>

          {/* Progress Dots */}
          <div className="flex gap-1.5">
            {turns.map((_, idx) => (
              <div
                key={idx}
                className={`h-1.5 flex-1 rounded-full transition-all ${
                  idx < nextTurnIndex
                    ? "bg-cyan-400"
                    : idx === nextTurnIndex
                    ? "bg-cyan-400/50 animate-pulse"
                    : "bg-slate-800"
                }`}
              />
            ))}
          </div>

          {hasNextTurn ? (
            <>
              <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 text-xs text-slate-200 leading-relaxed italic">
                &ldquo;{upcomingText}&rdquo;
              </div>
              <button
                type="button"
                onClick={handleSendNext}
                disabled={isSending}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2 transition-all shadow-lg shadow-cyan-500/15 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {isSending
                  ? "Analyzing Turn..."
                  : `Send Turn ${nextTurnIndex + 1} to Aarav`}
              </button>
            </>
          ) : (
            <div className="text-center py-2 text-xs text-slate-400">
              Script complete. Type a custom line below or switch callers to test de-escalation.
            </div>
          )}
        </div>

        {/* Live Olostep Real-World Probe */}
        <div className="bg-indigo-950/25 border border-indigo-500/30 rounded-xl p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-300">
            <Globe className="w-3.5 h-3.5 text-indigo-400" />
            <span>Live Olostep Web Probe</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            Test a real-world India Post phishing claim to trigger Olostep URL sandboxing &amp; live web verification.
          </p>
          <button
            type="button"
            onClick={() => !isSending && onSendCallerMessage(LIVE_OLOSTEP_PROBE, false)}
            disabled={isSending}
            className="w-full py-2 px-3 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            Inject Live India Post Scam
          </button>
        </div>

        {baitModeActive && (
          <div className="p-3 rounded-xl bg-violet-500/15 border border-violet-500/40 text-[11px] text-violet-200 leading-relaxed">
            <strong className="text-violet-100">Chakravyuh Bait Active:</strong>{" "}
            The caller thinks they are talking to Aarav, while the AI defender stalls them to extract more IOCs safely.
          </div>
        )}
      </div>

      {/* Custom Caller Input + Voice Mic */}
      <form
        onSubmit={handleCustomSubmit}
        className="p-3 border-t border-slate-800/80 bg-slate-950/70 space-y-2"
      >
        <div className="flex items-center justify-between text-[11px] text-slate-400 px-0.5">
          <span>Custom Caller Line (Voice or Text)</span>
          {isListening && (
            <span className="text-rose-400 font-medium animate-pulse">
              ● Listening...
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleVoiceInput}
            title="Speak as caller (Chrome/Edge)"
            className={`p-2.5 rounded-xl border transition-all cursor-pointer shrink-0 ${
              isListening
                ? "bg-rose-500/20 border-rose-500 text-rose-300 animate-pulse"
                : "bg-slate-900 border-slate-700 text-slate-300 hover:border-cyan-500/60 hover:text-cyan-300"
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <input
            type="text"
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            placeholder="Type or speak as caller..."
            disabled={isSending}
            className="flex-1 bg-slate-900/90 border border-slate-700/80 focus:border-cyan-500/70 focus:outline-none rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={isSending || !customText.trim()}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-cyan-500 hover:text-slate-950 disabled:opacity-40 text-slate-200 border border-slate-700 transition-all cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </section>
  );
}