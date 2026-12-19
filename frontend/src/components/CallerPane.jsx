import { useState, useRef } from "react";
import { Mic, MicOff, Send, Play } from "lucide-react";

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

  return (
    <div className="flex flex-col h-full">
      {/* Quiet Rail Header */}
      <div className="px-4 py-3 border-b border-zinc-800/80 flex items-baseline justify-between">
        <h2 className="text-sm font-medium text-zinc-100">Caller Simulator</h2>
        <span className="text-[11px] font-mono text-zinc-500">
          {formatTimer(callSeconds)}
        </span>
      </div>

      {/* Scrollable Rail Sections */}
      <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/70">
        {/* Persona Selector */}
        <div className="p-4 space-y-2.5">
          <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Demo Persona
          </span>
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-zinc-950 border border-zinc-800/90">
            <button
              type="button"
              onClick={() => onSwitchCaller("Caller 1")}
              disabled={isSending}
              className={`px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer ${
                callerLabel === "Caller 1"
                  ? "bg-zinc-800 text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <div className="text-[13px] font-medium leading-tight">
                Caller 1
              </div>
              <div className="text-[11px] text-zinc-400 mt-0.5">Scammer</div>
            </button>

            <button
              type="button"
              onClick={() => onSwitchCaller("Caller 2")}
              disabled={isSending}
              className={`px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer ${
                callerLabel === "Caller 2"
                  ? "bg-zinc-800 text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <div className="text-[13px] font-medium leading-tight">
                Caller 2
              </div>
              <div className="text-[11px] text-zinc-400 mt-0.5">Genuine</div>
            </button>
          </div>
          {activeScript?.description && (
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              {activeScript.description}
            </p>
          )}
        </div>

        {/* Scripted Stepper */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Script Stepper
            </span>
            <span className="text-[11px] font-mono text-zinc-500">
              {Math.min(nextTurnIndex + 1, turns.length)} / {turns.length || 0}
            </span>
          </div>

          <div className="flex gap-1">
            {turns.map((_, idx) => (
              <div
                key={idx}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  idx < nextTurnIndex
                    ? "bg-cyan-500"
                    : idx === nextTurnIndex
                    ? "bg-cyan-500/40"
                    : "bg-zinc-800"
                }`}
              />
            ))}
          </div>

          {hasNextTurn ? (
            <>
              <p className="text-[13px] text-zinc-300 leading-relaxed border-l-2 border-zinc-700 pl-2.5">
                &ldquo;{upcomingText}&rdquo;
              </p>
              <button
                type="button"
                onClick={handleSendNext}
                disabled={isSending}
                className="w-full py-2 px-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-zinc-950 font-semibold text-[13px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>
                  {isSending
                    ? "Analyzing..."
                    : `Send Turn ${nextTurnIndex + 1}`}
                </span>
              </button>
            </>
          ) : (
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              Script complete. Type a custom line below or switch personas.
            </p>
          )}
        </div>

        {/* Olostep Live Probe */}
        <div className="p-4 space-y-2.5">
          <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Web Probe
          </span>
          <p className="text-[11px] text-zinc-500 leading-relaxed">
            Inject a real-world India Post phishing claim to trigger Olostep URL
            sandboxing.
          </p>
          <button
            type="button"
            onClick={() =>
              !isSending && onSendCallerMessage(LIVE_OLOSTEP_PROBE, false)
            }
            disabled={isSending}
            className="w-full py-2 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-40"
          >
            Inject India Post Scam
          </button>
        </div>

        {baitModeActive && (
          <div className="p-4">
            <p className="text-[11px] text-cyan-400 leading-relaxed">
              Bait active — decoy AI is stalling the caller while extracting
              IOCs.
            </p>
          </div>
        )}
      </div>

      {/* Custom Caller Input */}
      <form
        onSubmit={handleCustomSubmit}
        className="p-3 border-t border-zinc-800/80 bg-[#09090b] space-y-1.5"
      >
        <div className="flex items-center justify-between text-[11px] text-zinc-500 px-0.5">
          <span>Custom caller line</span>
          {isListening && <span className="text-red-400">Listening...</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleVoiceInput}
            title="Speak as caller (Chrome/Edge)"
            className={`p-2 rounded-lg border transition-colors cursor-pointer shrink-0 ${
              isListening
                ? "bg-red-500/15 border-red-500/50 text-red-400"
                : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {isListening ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>
          <input
            type="text"
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            placeholder="Speak or type..."
            disabled={isSending}
            className="flex-1 min-w-0 bg-zinc-900 border border-zinc-800 focus:border-cyan-500/60 focus:outline-none rounded-lg px-2.5 py-2 text-[13px] text-zinc-100 placeholder:text-zinc-600"
          />
          <button
            type="submit"
            disabled={isSending || !customText.trim()}
            className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 text-zinc-300 border border-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}