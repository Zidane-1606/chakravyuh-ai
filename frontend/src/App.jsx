import { useState, useEffect, useCallback } from "react";
import { Shield, RotateCcw, AlertTriangle } from "lucide-react";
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

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#09090b] text-zinc-100">
      {/* Top Bar */}
      <header className="h-13 px-4 sm:px-5 border-b border-zinc-800/90 bg-[#09090b] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Shield className="w-4 h-4 text-cyan-400 shrink-0" />
          <h1 className="text-sm font-semibold tracking-tight text-zinc-100 whitespace-nowrap">
            Chakravyuh AI
          </h1>
          <span className="hidden md:inline text-zinc-700">/</span>
          <p className="hidden md:block text-[11px] text-zinc-500 truncate">
            Real-time call defense · Gemini &amp; Olostep
          </p>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          {sessionId && (
            <span className="hidden sm:inline text-[11px] font-mono text-zinc-500">
              {sessionId}
            </span>
          )}

          <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                backendOnline ? "bg-emerald-400" : "bg-red-500"
              }`}
            />
            <span>{backendOnline ? "Live" : "Offline"}</span>
          </div>

          <button
            type="button"
            onClick={() => startFreshSession(callerLabel)}
            disabled={isSending}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 transition-colors cursor-pointer disabled:opacity-40"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      </header>

      {/* Error Banner */}
      {errorBanner && (
        <div className="px-4 py-2 border-b border-red-500/30 bg-red-500/10 text-red-300 text-[13px] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => startFreshSession(callerLabel)}
            className="text-[11px] font-medium px-2.5 py-1 rounded bg-red-500/20 hover:bg-red-500/30 text-red-200 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Flush 3-Column Workspace: Quiet Left Rail | Hero Center | Quiet Right Rail */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
        <aside className="lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-800/90 bg-[#0c0c0e] lg:h-full min-h-0">
          <CallerPane
            callerLabel={callerLabel}
            onSwitchCaller={(label) => startFreshSession(label)}
            scripts={scripts}
            nextTurnIndex={nextTurnIndex}
            onSendCallerMessage={(text, isScripted) =>
              handleSendMessage("caller", text, isScripted)
            }
            isSending={isSending}
            callSeconds={callSeconds}
            baitModeActive={baitModeActive}
          />
        </aside>

        <section className="flex-1 min-w-0 bg-[#09090b] lg:h-full min-h-0">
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
        </section>

        <aside className="lg:w-84 shrink-0 border-t lg:border-t-0 lg:border-l border-zinc-800/90 bg-[#0c0c0e] lg:h-full min-h-0">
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
        </aside>
      </main>
    </div>
  );
}