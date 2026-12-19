import { useState, useEffect, useCallback } from "react";
import {
  Shield,
  RotateCcw,
  Wifi,
  WifiOff,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import CallerPane from "./components/CallerPane";
import UserPane from "./components/UserPane";
import ForensicsPane from "./components/ForensicsPane";

const API_BASE = (
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

export default function App() {
  const [scripts, setScripts] = useState({});
  const [orderContext, setOrderContext] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [callerLabel, setCallerLabel] = useState("Caller 1");
  const [nextTurnIndex, setNextTurnIndex] = useState(0);
  const [turnCount, setTurnCount] = useState(0);

  const [messages, setMessages] = useState([]);
  const [riskScore, setRiskScore] = useState(10);
  const [scoreHistory, setScoreHistory] = useState([]);
  const [defenseTier, setDefenseTier] = useState("OBSERVE");
  const [nudgeMessage, setNudgeMessage] = useState(null);
  const [safeReplyChips, setSafeReplyChips] = useState([]);
  const [requireBaitConsent, setRequireBaitConsent] = useState(false);
  const [baitModeActive, setBaitModeActive] = useState(false);
  const [evidenceLedger, setEvidenceLedger] = useState([]);
  const [extractedIocs, setExtractedIocs] = useState([]);
  const [webIntel, setWebIntel] = useState([]);
  const [piiProtectedTotal, setPiiProtectedTotal] = useState(0);

  const [isSending, setIsSending] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [backendOnline, setBackendOnline] = useState(true);
  const [errorBanner, setErrorBanner] = useState(null);
  const [callSeconds, setCallSeconds] = useState(0);

  const buildSnapshot = () => ({
    caller_label: callerLabel,
    turn: turnCount,
    pii_protected_total: piiProtectedTotal,
    messages: messages.map((m) => ({
      turn: m.turn,
      sender: m.sender,
      text: m.text,
    })),
    risk_score: riskScore,
    score_history: scoreHistory,
    defense_tier: defenseTier,
    nudge_message: nudgeMessage,
    safe_reply_chips: safeReplyChips,
    require_bait_consent: requireBaitConsent,
    bait_mode_active: baitModeActive,
    evidence_ledger: evidenceLedger,
    extracted_iocs: extractedIocs,
    web_intel: webIntel,
  });

  const startFreshSession = useCallback(async (label) => {
    setErrorBanner(null);
    setCallerLabel(label);
    setNextTurnIndex(0);
    setTurnCount(0);
    setMessages([]);
    setRiskScore(10);
    setScoreHistory([]);
    setDefenseTier("OBSERVE");
    setNudgeMessage(null);
    setSafeReplyChips([]);
    setRequireBaitConsent(false);
    setBaitModeActive(false);
    setEvidenceLedger([]);
    setExtractedIocs([]);
    setWebIntel([]);
    setPiiProtectedTotal(0);
    setCallSeconds(0);

    try {
      const res = await fetch(`${API_BASE}/api/session/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caller_label: label }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSessionId(data.session_id);
      if (data.order_context) setOrderContext(data.order_context);
      setBackendOnline(true);
    } catch {
      setBackendOnline(false);
      setErrorBanner(
        "Cannot reach Chakravyuh backend. Confirm the API server is live."
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const res = await fetch(`${API_BASE}/api/demo-scripts`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!active) return;
        setScripts(data.scripts || {});
        if (data.order_context) setOrderContext(data.order_context);
        setBackendOnline(true);
        await startFreshSession("Caller 1");
      } catch {
        if (!active) return;
        setBackendOnline(false);
        setErrorBanner(
          "Backend offline. Confirm your FastAPI server is running and reachable."
        );
      }
    }
    boot();
    return () => {
      active = false;
    };
  }, [startFreshSession]);

  useEffect(() => {
    const id = setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [sessionId]);

  const applyAgentState = (data) => {
    if (typeof data.turn === "number") setTurnCount(data.turn);
    setRiskScore(data.risk_score ?? 10);
    setScoreHistory(data.score_history || []);
    setDefenseTier(data.defense_tier || "OBSERVE");
    setNudgeMessage(data.nudge_message || null);
    setSafeReplyChips(data.safe_reply_chips || []);
    setRequireBaitConsent(Boolean(data.require_bait_consent));
    setBaitModeActive(Boolean(data.bait_mode_active));
    setEvidenceLedger(data.evidence_ledger || []);
    setExtractedIocs(data.extracted_iocs || []);
    setWebIntel(data.web_intel || []);
    if (typeof data.pii_protected_total === "number") {
      setPiiProtectedTotal(data.pii_protected_total);
    }
  };

  const handleSendMessage = async (sender, text, isScriptedTurn = false) => {
    if (!sessionId || isSending) return;
    setIsSending(true);
    setErrorBanner(null);

    try {
      const res = await fetch(`${API_BASE}/api/session/${sessionId}/message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sender,
          text,
          snapshot: buildSnapshot(),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      applyAgentState(data);
      setBackendOnline(true);

      setMessages((prev) => {
        const next = [
          ...prev,
          {
            id: `${data.turn}-${sender}-${Date.now()}`,
            turn: data.turn,
            sender: data.sender,
            text: data.redacted_text,
            piiRedactedCount: data.pii_redacted_count || 0,
          },
        ];

        if (data.bait_reply) {
          next.push({
            id: `${data.turn}-bait-${Date.now() + 1}`,
            turn: data.turn,
            sender: "bait_agent",
            text: data.bait_reply,
            piiRedactedCount: 0,
          });
        }
        return next;
      });

      if (sender === "caller" && isScriptedTurn) {
        setNextTurnIndex((idx) => idx + 1);
      }
    } catch {
      setErrorBanner(
        "Failed to process turn. Check that your FastAPI server is still running."
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleBaitConsent = async (approved) => {
    if (!sessionId || isSending) return;
    setIsSending(true);
    setErrorBanner(null);

    try {
      const res = await fetch(
        `${API_BASE}/api/session/${sessionId}/bait-consent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            approved,
            snapshot: buildSnapshot(),
          }),
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      applyAgentState(data);

      if (approved && data.bait_reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `${data.turn}-bait-takeover-${Date.now()}`,
            turn: data.turn,
            sender: "bait_agent",
            text: data.bait_reply,
            piiRedactedCount: 0,
          },
        ]);
      }
    } catch {
      setErrorBanner("Could not update Bait Mode consent. Please retry.");
    } finally {
      setIsSending(false);
    }
  };

  const handleDownloadReport = async () => {
    if (!sessionId || isExporting) return;
    setIsExporting(true);
    try {
      const res = await fetch(`${API_BASE}/api/session/${sessionId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshot: buildSnapshot() }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const blob = new Blob([data.summary_markdown || ""], {
        type: "text/markdown;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `chakravyuh-incident-${sessionId}.md`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      setErrorBanner("Could not generate incident report.");
    } finally {
      setIsExporting(false);
    }
  };

  const ambientGlow =
    defenseTier === "BAIT"
      ? "from-violet-950/50 via-slate-950 to-slate-950"
      : defenseTier === "INTERVENE"
      ? "from-rose-950/50 via-slate-950 to-slate-950"
      : defenseTier === "NUDGE"
      ? "from-amber-950/35 via-slate-950 to-slate-950"
      : "from-cyan-950/35 via-slate-950 to-slate-950";

  return (
    <div
      className={`min-h-screen lg:h-screen flex flex-col bg-gradient-to-br ${ambientGlow} text-slate-100 transition-colors duration-500`}
    >
      {/* Top Cyber-Command Navbar */}
      <header className="px-4 sm:px-6 py-3 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center text-slate-950 shadow-lg shadow-cyan-500/20">
            <Shield className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-white">
                CHAKRAVYUH <span className="text-cyan-400">AI</span>
              </h1>
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/35 text-indigo-300">
                <Sparkles className="w-2.5 h-2.5" />
                Gemini + Olostep Intel
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Real-Time Anti-Scam Shield, Zero-Leak Scrubber &amp; Consent-Gated Bait Agent
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {sessionId && (
            <span className="hidden md:inline-block text-[11px] font-mono text-slate-400 bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-800">
              SID: {sessionId}
            </span>
          )}

          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-lg border ${
              backendOnline
                ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300"
                : "bg-rose-500/15 border-rose-500/40 text-rose-300"
            }`}
          >
            {backendOnline ? (
              <Wifi className="w-3.5 h-3.5" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" />
            )}
            <span>{backendOnline ? "Engine Live" : "Offline"}</span>
          </span>

          <button
            type="button"
            onClick={() => startFreshSession(callerLabel)}
            disabled={isSending}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Call</span>
          </button>
        </div>
      </header>

      {/* Error Banner */}
      {errorBanner && (
        <div className="mx-4 mt-3 px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/50 text-rose-200 text-xs flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => startFreshSession(callerLabel)}
            className="px-2.5 py-1 rounded-md bg-rose-500/25 hover:bg-rose-500/35 text-rose-100 font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* 3-Pane Cyber-Command Workspace */}
      <main className="flex-1 min-h-0 p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 overflow-y-auto lg:overflow-hidden">
        <div className="lg:col-span-3 min-h-[500px] lg:min-h-0 lg:h-full">
          <CallerPane
            callerLabel={callerLabel}
            onSwitchCaller={(label) => startFreshSession(label)}
            scripts={scripts}
            nextTurnIndex={nextTurnIndex}
            onSendCallerMessage={(text, isScripted) =>
              handleSendMessage("caller", text, isScripted)
            }
            isSending={isSending}
            defenseTier={defenseTier}
            callSeconds={callSeconds}
            baitModeActive={baitModeActive}
          />
        </div>

        <div className="lg:col-span-5 min-h-[560px] lg:min-h-0 lg:h-full">
          <UserPane
            messages={messages}
            orderContext={orderContext}
            defenseTier={defenseTier}
            nudgeMessage={nudgeMessage}
            safeReplyChips={safeReplyChips}
            requireBaitConsent={requireBaitConsent}
            baitModeActive={baitModeActive}
            onSendUserMessage={(text) => handleSendMessage("user", text, false)}
            onBaitConsent={handleBaitConsent}
            isSending={isSending}
            piiProtectedTotal={piiProtectedTotal}
          />
        </div>

        <div className="lg:col-span-4 min-h-[520px] lg:min-h-0 lg:h-full">
          <ForensicsPane
            riskScore={riskScore}
            scoreHistory={scoreHistory}
            defenseTier={defenseTier}
            extractedIocs={extractedIocs}
            webIntel={webIntel}
            evidenceLedger={evidenceLedger}
            onDownloadReport={handleDownloadReport}
            isExporting={isExporting}
            hasMessages={messages.length > 0}
          />
        </div>
      </main>
    </div>
  );
}