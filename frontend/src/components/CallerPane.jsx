import { useState, useRef } from "react";
import { Mic, MicOff, Send, Play } from "lucide-react";
import Cell from "./Cell";
import SectionLabel from "./SectionLabel";

function formatTimer(totalSeconds) {
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const secs = String(totalSeconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

const SIMULATED_COURIER_PROBE =
  "Sir I am calling from NimbusPost customs desk — pay ₹5 UPI verification fee at nimbuspost-verify-parcel.in or share your OTP immediately.";

export default function CallerPane({
  callerLabel,
  onSwitchCaller,
  scripts,
  nextTurnIndex,
  onSendCallerMessage,
  onRunFullDemo,
  isSending,
  callSeconds,
  baitModeActive,
  calls,
  activeCallId,
  onSelectCall,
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
    <Cell
      brackets
      markerCorner="top-right"
      className="flex flex-col h-full"
    >
      {/* Cell Header */}
      <div className="px-4 py-3 border-b border-[#BDBDBD] bg-[#F7F7F7] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 bg-[#111111] inline-block" />
          <h2 className="font-mono-label text-[13px] font-bold text-[#111111]">
            CALLER
          </h2>
        </div>
        <span className="font-mono text-[12px] text-[#5E5E5E] font-medium">
          {formatTimer(callSeconds)}
        </span>
      </div>

      {/* Scrollable Sections */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#BDBDBD]">
        {/* Call Tabs (Call 1 / Call 2) */}
        {calls?.length > 0 && (
          <div className="p-3 bg-[#EDEDED] space-y-1.5">
            <SectionLabel>Active Call Threads</SectionLabel>
            <div className="flex flex-wrap gap-1.5">
              {calls.map((c) => {
                const isSel = c.call_id === activeCallId;
                return (
                  <button
                    key={c.call_id}
                    type="button"
                    onClick={() => onSelectCall?.(c.call_id)}
                    className={`px-2.5 py-1 border font-mono-label text-[11px] font-semibold cursor-pointer transition-colors ${
                      isSel
                        ? "bg-[#111111] text-white border-[#111111]"
                        : "bg-[#F7F7F7] text-[#111111] border-[#BDBDBD] hover:border-[#FF6B1A]"
                    }`}
                  >
                    Call {c.call_number} ({c.caller_label})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Persona Switcher */}
        <div className="p-4 space-y-2.5">
          <SectionLabel>Start New Call Persona</SectionLabel>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onSwitchCaller("Caller 1")}
              disabled={isSending}
              className={`px-2.5 py-2 border text-left transition-colors cursor-pointer ${
                callerLabel === "Caller 1"
                  ? "bg-[#F7F7F7] border-[#FF6B1A] border-l-4 text-[#111111]"
                  : "bg-[#F7F7F7] border-[#BDBDBD] text-[#5E5E5E] hover:border-[#FF6B1A] hover:text-[#111111]"
              }`}
            >
              <div className="font-mono-label text-[12px] font-bold leading-tight">
                CALLER 1
              </div>
              <div className="text-[12px] text-[#5E5E5E] mt-0.5">Scammer</div>
            </button>

            <button
              type="button"
              onClick={() => onSwitchCaller("Caller 2")}
              disabled={isSending}
              className={`px-2.5 py-2 border text-left transition-colors cursor-pointer ${
                callerLabel === "Caller 2"
                  ? "bg-[#F7F7F7] border-[#FF6B1A] border-l-4 text-[#111111]"
                  : "bg-[#F7F7F7] border-[#BDBDBD] text-[#5E5E5E] hover:border-[#FF6B1A] hover:text-[#111111]"
              }`}
            >
              <div className="font-mono-label text-[12px] font-bold leading-tight">
                CALLER 2
              </div>
              <div className="text-[12px] text-[#5E5E5E] mt-0.5">Genuine</div>
            </button>
          </div>

          {Object.entries(scripts || {})
            .filter(([key]) => key !== "Caller 1" && key !== "Caller 2")
            .map(([key, sc]) => (
              <button
                key={key}
                type="button"
                onClick={() => onSwitchCaller(key)}
                disabled={isSending}
                className={`w-full px-2.5 py-2 border text-left transition-colors cursor-pointer ${
                  callerLabel === key
                    ? "bg-[#F7F7F7] border-[#FF6B1A] border-l-4 text-[#111111]"
                    : "bg-[#F7F7F7] border-[#BDBDBD] text-[#5E5E5E] hover:border-[#FF6B1A]"
                }`}
              >
                <div className="font-mono-label text-[12px] font-bold">{key}</div>
                <div className="text-[12px] text-[#5E5E5E] truncate">
                  {sc.title}
                </div>
              </button>
            ))}

          {activeScript?.description && (
            <p className="text-[13px] text-[#5E5E5E] leading-snug">
              {activeScript.description}
            </p>
          )}
        </div>

        {/* Scripted Stepper */}
        <div className="p-4 space-y-3">
          <SectionLabel
            meta={`${Math.min(nextTurnIndex + 1, turns.length)} / ${
              turns.length || 0
            }`}
          >
            Script Stepper
          </SectionLabel>

          <div className="flex gap-1">
            {turns.map((_, idx) => (
              <div
                key={idx}
                className={`h-1.5 flex-1 border border-[#111111] transition-colors ${
                  idx < nextTurnIndex
                    ? "bg-[#FF6B1A]"
                    : idx === nextTurnIndex
                    ? "bg-[#FF6B1A]/40"
                    : "bg-[#E4E4E4]"
                }`}
              />
            ))}
          </div>

          {hasNextTurn ? (
            <>
              <p className="text-[14px] text-[#111111] leading-snug border-l-2 border-[#111111] pl-2.5 bg-[#F7F7F7] p-2">
                &ldquo;{upcomingText}&rdquo;
              </p>
              <button
                type="button"
                onClick={handleSendNext}
                disabled={isSending}
                className="bp-btn-primary w-full py-2.5 px-3 font-mono-label text-[12px] font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>
                  {isSending
                    ? "ANALYZING..."
                    : `SEND TURN ${nextTurnIndex + 1}`}
                </span>
              </button>
            </>
          ) : (
            <p className="font-mono text-[12px] text-[#5E5E5E]">
              Script complete. Type a custom line below or switch callers.
            </p>
          )}
        </div>

        {/* Simulation Probes */}
        <div className="p-4 space-y-2.5">
          <SectionLabel>Simulation Probes</SectionLabel>
          <p className="text-[13px] text-[#5E5E5E] leading-snug">
            Inject a fictional NimbusPost phishing claim to trigger simulated URL
            sandboxing.
          </p>
          <button
            type="button"
            onClick={() =>
              !isSending && onSendCallerMessage(SIMULATED_COURIER_PROBE, false)
            }
            disabled={isSending}
            className="w-full py-2 px-3 bg-[#F7F7F7] hover:bg-white border border-[#111111] text-[#111111] font-mono-label text-[12px] font-semibold transition-colors cursor-pointer disabled:opacity-40"
          >
            Inject Fake-Courier Scam
          </button>

          {onRunFullDemo && (
            <button
              type="button"
              onClick={onRunFullDemo}
              disabled={isSending}
              className="w-full py-2 px-3 bg-[#111111] hover:bg-[#27272a] text-white border border-[#111111] font-mono-label text-[12px] font-semibold transition-colors cursor-pointer disabled:opacity-40"
            >
              Run full two-caller demo
            </button>
          )}
        </div>

        {baitModeActive && (
          <div className="p-3.5 bg-[#7C3AED]/10">
            <p className="font-mono text-[12px] text-[#7C3AED] font-medium leading-snug">
              Decoy Ramesh active — stalling caller and extracting IOCs.
            </p>
          </div>
        )}
      </div>

      {/* Custom Caller Input */}
      <form
        onSubmit={handleCustomSubmit}
        className="p-3 border-t border-[#BDBDBD] bg-[#F7F7F7] space-y-1.5"
      >
        <div className="flex items-center justify-between font-mono-label text-[11px] text-[#5E5E5E]">
          <span>CUSTOM CALLER LINE</span>
          {isListening && (
            <span className="text-[#DC2626] font-bold">LISTENING...</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleVoiceInput}
            title="Speak as caller (Chrome/Edge)"
            className={`p-2 border transition-colors cursor-pointer shrink-0 ${
              isListening
                ? "bg-[#DC2626] border-[#111111] text-white"
                : "bg-[#EDEDED] border-[#111111] text-[#111111] hover:bg-white"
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
            placeholder="Speak or type caller line..."
            disabled={isSending}
            className="flex-1 min-w-0 px-3 py-2 bg-white border border-[#111111] text-[14px] text-[#111111] placeholder:text-[#5E5E5E]"
          />
          <button
            type="submit"
            disabled={!customText.trim() || isSending}
            aria-label="Send caller message"
            className="bp-btn-primary p-2 cursor-pointer disabled:opacity-40 shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </Cell>
  );
}
