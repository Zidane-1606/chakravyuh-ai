import { useState, useEffect, useCallback } from "react";
import {
  Shield,
  RotateCcw,
  AlertTriangle,
  LayoutDashboard,
  Activity,
  History,
  Radar,
  FileText,
  Sliders,
  Play,
} from "lucide-react";
import Cell from "./components/Cell";
import NeuralFace from "./components/NeuralFace";
import AgentPipelineStrip from "./components/AgentPipelineStrip";
import CallerPane from "./components/CallerPane";
import UserPane from "./components/UserPane";
import ForensicsPane from "./components/ForensicsPane";
import IncidentReportModal from "./components/IncidentReportModal";
import HomeView from "./components/HomeView";
import HistoryView from "./components/HistoryView";
import IntelView from "./components/IntelView";
import ReportsView from "./components/ReportsView";
import SettingsView from "./components/SettingsView";
import {
  API_BASE,
  apiFetch,
  getStoredSessionTokens,
  saveSessionToken,
} from "./utils/api";

const NAV_ITEMS = [
  { id: "home", label: "Overview", shortLabel: "Overview", icon: LayoutDashboard },
  { id: "simulator", label: "Live Monitoring", shortLabel: "Live Monitor", icon: Activity },
  { id: "history", label: "Session History", shortLabel: "History", icon: History },
  { id: "intel", label: "Threat Intelligence", shortLabel: "Threat Intel", icon: Radar },
  { id: "reports", label: "Incident Reports", shortLabel: "Reports", icon: FileText },
  { id: "settings", label: "Settings", shortLabel: "Settings", icon: Sliders },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("home");
  const [scripts, setScripts] = useState({});
  const [orderContext, setOrderContext] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [sessionToken, setSessionToken] = useState(null);
  const [activeCallId, setActiveCallId] = useState("call-1");
  const [callsSummary, setCallsSummary] = useState([]);
  const [callsMap, setCallsMap] = useState({});
  const [callerLabel, setCallerLabel] = useState("Caller 1");
  const [nextTurnIndex, setNextTurnIndex] = useState(0);
  const [turnCount, setTurnCount] = useState(0);

  const [messages, setMessages] = useState([]);
  const [riskScore, setRiskScore] = useState(10);
  const [_scoreHistory, setScoreHistory] = useState([]);
  const [defenseTier, setDefenseTier] = useState("OBSERVE");
  const [nudgeMessage, setNudgeMessage] = useState(null);
  const [safeReplyChips, setSafeReplyChips] = useState([]);
  const [requireBaitConsent, setRequireBaitConsent] = useState(false);
  const [baitModeActive, setBaitModeActive] = useState(false);
  const [baitAutoDisengaged, setBaitAutoDisengaged] = useState(false);
  const [baitTurns, setBaitTurns] = useState(0);
  const [decoyPersona, setDecoyPersona] = useState("Ramesh, Pune");
  const [evidenceLedger, setEvidenceLedger] = useState([]);
  const [extractedIocs, setExtractedIocs] = useState([]);
  const [webIntel, setWebIntel] = useState([]);
  const [piiProtectedTotal, setPiiProtectedTotal] = useState(0);
  const [engineUsed, setEngineUsed] = useState("local_fallback");
  const [liveIntel, setLiveIntel] = useState(false);

  const [isSending, setIsSending] = useState(false);
  const [fullDemoPendingConsent, setFullDemoPendingConsent] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportData, setReportData] = useState(null);
  const [backendOnline, setBackendOnline] = useState(true);
  const [errorBanner, setErrorBanner] = useState(null);
  const [failedTurn, setFailedTurn] = useState(null);
  const [reportError, setReportError] = useState(null);

  const startFreshSession = useCallback(async (label = "Caller 1") => {
    setErrorBanner(null);
    setFailedTurn(null);
    setReportError(null);
    setFullDemoPendingConsent(null);
    setCallerLabel(label);
    setActiveCallId("call-1");
    setCallsSummary([]);
    setCallsMap({});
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
    setBaitAutoDisengaged(false);
    setBaitTurns(0);
    setEvidenceLedger([]);
    setExtractedIocs([]);
    setWebIntel([]);
    setPiiProtectedTotal(0);

    try {
      const res = await fetch(`${API_BASE}/api/session/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caller_label: label }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSessionId(data.session_id);
      if (data.session_token) {
        setSessionToken(data.session_token);
        saveSessionToken(data.session_id, data.session_token);
      }
      if (data.call_id) setActiveCallId(data.call_id);
      if (data.calls) setCallsSummary(data.calls);
      if (data.order_context) setOrderContext(data.order_context);
      setBackendOnline(true);
      return data;
    } catch {
      setBackendOnline(false);
      setErrorBanner(
        "Cannot reach Chakravyuh backend. Confirm the API server is live."
      );
      return null;
    }
  }, []);

  const syncViewFromCallObj = useCallback((callObj) => {
    if (!callObj) return;
    setActiveCallId(callObj.call_id || "call-1");
    setCallerLabel(callObj.caller_label || "Caller 1");
    setTurnCount(callObj.turn || 0);
    setNextTurnIndex(
      (callObj.messages || []).filter((m) => m.sender === "caller").length
    );
    setMessages(
      (callObj.messages || []).map((m, idx) => ({
        id: `${callObj.call_id}-${m.turn}-${m.sender}-${idx}`,
        turn: m.turn,
        sender: m.sender,
        text: m.text,
        piiRedactedCount: m.piiRedactedCount || 0,
      }))
    );
    setRiskScore(callObj.risk_score ?? 10);
    setScoreHistory(callObj.score_history || []);
    setDefenseTier(callObj.defense_tier || "OBSERVE");
    setNudgeMessage(callObj.nudge_message || null);
    setSafeReplyChips(callObj.safe_reply_chips || []);
    setRequireBaitConsent(Boolean(callObj.require_bait_consent));
    setBaitModeActive(Boolean(callObj.bait_mode_active));
    setBaitAutoDisengaged(Boolean(callObj.bait_auto_disengaged));
    setBaitTurns(callObj.bait_turns || 0);
    setEvidenceLedger(callObj.evidence_ledger || []);
    setExtractedIocs(callObj.extracted_iocs || []);
    setWebIntel(callObj.web_intel || []);
    if (callObj.engine) setEngineUsed(callObj.engine);
  }, []);

  const applyAgentState = (data, nextMessagesOverride = null) => {
    const cid = data.call_id || activeCallId || "call-1";
    setActiveCallId(cid);
    if (data.calls) setCallsSummary(data.calls);
    if (typeof data.turn === "number") setTurnCount(data.turn);
    setRiskScore(data.risk_score ?? 10);
    setScoreHistory(data.score_history || []);
    setDefenseTier(data.defense_tier || "OBSERVE");
    setNudgeMessage(data.nudge_message || null);
    setSafeReplyChips(data.safe_reply_chips || []);
    setRequireBaitConsent(Boolean(data.require_bait_consent));
    setBaitModeActive(Boolean(data.bait_mode_active));
    setBaitAutoDisengaged(Boolean(data.bait_auto_disengaged));
    if (typeof data.bait_turns === "number") setBaitTurns(data.bait_turns);
    if (data.decoy_persona) setDecoyPersona(data.decoy_persona);
    if (data.engine) setEngineUsed(data.engine);
    setEvidenceLedger(data.evidence_ledger || []);
    setExtractedIocs(data.extracted_iocs || []);
    setWebIntel(data.web_intel || []);
    if (typeof data.pii_protected_total === "number") {
      setPiiProtectedTotal(data.pii_protected_total);
    }

    setCallsMap((prev) => ({
      ...prev,
      [cid]: {
        ...(prev[cid] || {}),
        call_id: cid,
        call_number: data.call_number || prev[cid]?.call_number || 1,
        caller_label: data.caller_label || callerLabel,
        turn: data.turn ?? prev[cid]?.turn ?? 0,
        messages: nextMessagesOverride ?? prev[cid]?.messages ?? messages,
        risk_score: data.risk_score ?? 10,
        score_history: data.score_history || [],
        defense_tier: data.defense_tier || "OBSERVE",
        nudge_message: data.nudge_message || null,
        safe_reply_chips: data.safe_reply_chips || [],
        require_bait_consent: Boolean(data.require_bait_consent),
        bait_mode_active: Boolean(data.bait_mode_active),
        bait_auto_disengaged: Boolean(data.bait_auto_disengaged),
        bait_turns: data.bait_turns ?? prev[cid]?.bait_turns ?? 0,
        evidence_ledger: data.evidence_ledger || [],
        extracted_iocs: data.extracted_iocs || [],
        web_intel: data.web_intel || [],
        engine: data.engine || engineUsed,
      },
    }));
  };

  const startNewCallInSession = useCallback(
    async (label, overrideSessionId = null) => {
      const targetSessionId = overrideSessionId || sessionId;
      if (!targetSessionId) return startFreshSession(label);
      setErrorBanner(null);
      try {
        const res = await apiFetch(
          `/api/session/${targetSessionId}/call/start`,
          {
            method: "POST",
            sessionId: targetSessionId,
            sessionToken,
            body: JSON.stringify({ caller_label: label }),
          }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const freshCall = {
          call_id: data.call_id,
          call_number: data.call_number,
          caller_label: label,
          turn: 0,
          messages: [],
          risk_score: 10,
          score_history: [],
          defense_tier: "OBSERVE",
          nudge_message: null,
          safe_reply_chips: [],
          require_bait_consent: false,
          bait_mode_active: false,
          bait_auto_disengaged: false,
          bait_turns: 0,
          evidence_ledger: [],
          extracted_iocs: [],
          web_intel: [],
        };
        setCallsMap((prev) => ({ ...prev, [data.call_id]: freshCall }));
        if (data.calls) setCallsSummary(data.calls);
        syncViewFromCallObj(freshCall);
        return data;
      } catch {
        setErrorBanner("Could not start a new call thread in this session.");
        return null;
      }
    },
    [sessionId, sessionToken, startFreshSession, syncViewFromCallObj]
  );

  const handleSelectCallTab = useCallback(
    (callId) => {
      const target = callsMap[callId];
      if (target) syncViewFromCallObj(target);
    },
    [callsMap, syncViewFromCallObj]
  );

  const refreshScripts = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/demo-scripts`);
      if (!res.ok) return;
      const data = await res.json();
      setScripts(data.scripts || {});
      if (data.order_context) setOrderContext(data.order_context);
    } catch {
      // ignore
    }
  }, []);

  const openSessionById = useCallback(
    async (id) => {
      setErrorBanner(null);
      try {
        const res = await apiFetch(`/api/session/${id}`, { sessionId: id });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setSessionId(data.session_id);
        setSessionToken(getStoredSessionTokens()[data.session_id] || null);
        setPiiProtectedTotal(data.pii_protected_total || 0);
        if (data.calls) {
          setCallsMap(data.calls);
          const ordered = Object.values(data.calls).sort(
            (a, b) => (a.call_number || 1) - (b.call_number || 1)
          );
          setCallsSummary(
            ordered.map((c) => ({
              call_id: c.call_id,
              call_number: c.call_number || 1,
              caller_label: c.caller_label,
              defense_tier: c.defense_tier,
              risk_score: c.risk_score,
              peak_risk: c.peak_risk,
              turn: c.turn,
              score_history: c.score_history || [],
            }))
          );
          const targetCall =
            data.calls[data.active_call_id] || ordered[ordered.length - 1];
          syncViewFromCallObj(targetCall);
        }
        setActiveTab("simulator");
      } catch {
        setErrorBanner("Could not load session from history.");
      }
    },
    [syncViewFromCallObj]
  );

  const handleLaunchSimulator = useCallback(
    async (label) => {
      await startFreshSession(label);
      setActiveTab("simulator");
    },
    [startFreshSession]
  );

  const bootApp = useCallback(async () => {
    try {
      const [scriptsRes, healthRes] = await Promise.all([
        fetch(`${API_BASE}/api/demo-scripts`),
        fetch(`${API_BASE}/api/health`),
      ]);
      if (!scriptsRes.ok) throw new Error(`HTTP ${scriptsRes.status}`);
      const data = await scriptsRes.json();
      setScripts(data.scripts || {});
      if (data.order_context) setOrderContext(data.order_context);
      if (healthRes.ok) {
        const h = await healthRes.json();
        setLiveIntel(Boolean(h.live_intel));
      }
      setBackendOnline(true);
      await startFreshSession("Caller 1");
      return true;
    } catch {
      setBackendOnline(false);
      setErrorBanner(
        "Backend offline. Confirm your FastAPI server is running and reachable."
      );
      return false;
    }
  }, [startFreshSession]);

  useEffect(() => {
    let active = true;
    async function init() {
      if (active) await bootApp();
    }
    init();
    return () => {
      active = false;
    };
  }, [bootApp]);

  const handleRetryConnection = useCallback(async () => {
    setErrorBanner(null);
    await bootApp();
  }, [bootApp]);

  const handleSendMessage = async (sender, text, isScriptedTurn = false) => {
    if (isSending) return false;
    if (!sessionId) {
      const msg =
        "No active call session. Reconnect to the backend and retry.";
      setFailedTurn({ sender, text, isScriptedTurn, message: msg });
      setErrorBanner(msg);
      return false;
    }

    setIsSending(true);
    setErrorBanner(null);
    setFailedTurn(null);

    try {
      const res = await apiFetch(`/api/session/${sessionId}/message`, {
        method: "POST",
        sessionId,
        sessionToken,
        body: JSON.stringify({
          sender,
          text,
          call_id: activeCallId,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setBackendOnline(true);

      const nextMsgs = [
        ...messages,
        {
          id: `${data.call_id}-${data.turn}-${sender}-${Date.now()}`,
          turn: data.turn,
          sender: data.sender,
          text: data.redacted_text,
          piiRedactedCount: data.pii_redacted_count || 0,
        },
      ];
      if (data.bait_reply) {
        nextMsgs.push({
          id: `${data.call_id}-${data.turn}-bait-${Date.now() + 1}`,
          turn: data.turn,
          sender: "bait_agent",
          text: data.bait_reply,
          piiRedactedCount: 0,
        });
      }
      setMessages(nextMsgs);
      applyAgentState(data, nextMsgs);

      if (sender === "caller" && isScriptedTurn) {
        setNextTurnIndex((idx) => idx + 1);
      }
      return true;
    } catch (err) {
      const reason = err?.message?.includes("timed out")
        ? "Request timed out waiting for the backend. Retry to resend this turn."
        : "Failed to process turn. Check that your FastAPI server is reachable.";
      setFailedTurn({ sender, text, isScriptedTurn, message: reason });
      setErrorBanner(reason);
      return false;
    } finally {
      setIsSending(false);
    }
  };

  const handleRetryFailedTurn = async () => {
    if (!failedTurn || isSending) return;
    if (!sessionId) {
      const reconnected = await bootApp();
      if (!reconnected) return;
    }
    const { sender, text, isScriptedTurn } = failedTurn;
    await handleSendMessage(sender, text, isScriptedTurn);
  };

  const playCaller2Demo = async (sid, tok) => {
    const call2 = await startNewCallInSession("Caller 2", sid);
    if (!call2?.call_id) return;
    const cid = call2.call_id;
    let localMsgs = [];
    const script2 = scripts["Caller 2"]?.turns || [];
    for (let j = 0; j < script2.length; j += 1) {
      const res2 = await apiFetch(`/api/session/${sid}/message`, {
        method: "POST",
        sessionId: sid,
        sessionToken: tok,
        body: JSON.stringify({
          sender: "caller",
          text: script2[j],
          call_id: cid,
        }),
      });
      if (!res2.ok) throw new Error(`HTTP ${res2.status}`);
      const d2 = await res2.json();
      localMsgs = [
        ...localMsgs,
        {
          id: `${cid}-${d2.turn}-caller-${j}`,
          turn: d2.turn,
          sender: "caller",
          text: d2.redacted_text,
          piiRedactedCount: 0,
        },
      ];
      setMessages(localMsgs);
      setNextTurnIndex(j + 1);
      applyAgentState(d2, localMsgs);
    }
  };

  const handleRunFullDemo = async () => {
    if (isSending) return;
    setActiveTab("simulator");
    setIsSending(true);
    setErrorBanner(null);
    setFullDemoPendingConsent(null);

    try {
      const started = await startFreshSession("Caller 1");
      if (!started?.session_id) return;
      const sid = started.session_id;
      const tok = started.session_token || null;
      const cid = started.call_id || "call-1";
      let localMsgs = [];
      let reachedConsent = false;

      const script1 = scripts["Caller 1"]?.turns || [];
      for (let i = 0; i < script1.length; i += 1) {
        const res = await apiFetch(`/api/session/${sid}/message`, {
          method: "POST",
          sessionId: sid,
          sessionToken: tok,
          body: JSON.stringify({
            sender: "caller",
            text: script1[i],
            call_id: cid,
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const d = await res.json();
        localMsgs = [
          ...localMsgs,
          {
            id: `${cid}-${d.turn}-caller-${i}`,
            turn: d.turn,
            sender: "caller",
            text: d.redacted_text,
            piiRedactedCount: 0,
          },
        ];
        setMessages(localMsgs);
        setNextTurnIndex(i + 1);
        applyAgentState(d, localMsgs);
        if (d.require_bait_consent) {
          reachedConsent = true;
          break;
        }
      }

      if (reachedConsent) {
        setFullDemoPendingConsent({ sid, tok, call1Id: cid });
      } else {
        await playCaller2Demo(sid, tok);
      }
    } catch {
      setErrorBanner("Could not complete two-caller demo.");
    } finally {
      setIsSending(false);
    }
  };

  const handleBaitConsent = async (approved) => {
    if (!sessionId || isSending) return;
    setIsSending(true);
    setErrorBanner(null);

    try {
      const res = await apiFetch(`/api/session/${sessionId}/bait-consent`, {
        method: "POST",
        sessionId,
        sessionToken,
        body: JSON.stringify({
          approved,
          call_id: activeCallId,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      let nextMsgs = messages;
      if (approved && data.bait_reply) {
        nextMsgs = [
          ...messages,
          {
            id: `${data.call_id}-${data.turn}-bait-takeover-${Date.now()}`,
            turn: data.turn,
            sender: "bait_agent",
            text: data.bait_reply,
            piiRedactedCount: 0,
          },
        ];
        setMessages(nextMsgs);
      }
      applyAgentState(data, nextMsgs);

      if (fullDemoPendingConsent && fullDemoPendingConsent.sid === sessionId) {
        const { sid, tok } = fullDemoPendingConsent;
        setFullDemoPendingConsent(null);
        await playCaller2Demo(sid, tok);
      }
    } catch {
      setErrorBanner("Could not update Bait Mode consent. Please retry.");
    } finally {
      setIsSending(false);
    }
  };

  const fetchIncidentReport = async () => {
    if (!sessionId || isExporting) return null;
    setIsExporting(true);
    setReportError(null);
    try {
      const res = await apiFetch(`/api/session/${sessionId}/report`, {
        method: "POST",
        sessionId,
        sessionToken,
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setReportData(data);
      return data;
    } catch {
      setReportError("Could not generate report.");
      setErrorBanner("Could not generate incident report.");
      return null;
    } finally {
      setIsExporting(false);
    }
  };

  const handleOpenReportModal = async () => {
    const data = await fetchIncidentReport();
    if (data) setReportModalOpen(true);
  };

  const handleDownloadMd = () => {
    if (!reportData) return;
    const blob = new Blob([reportData.summary_markdown || ""], {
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
  };

  const peakOverall = Math.max(
    riskScore,
    ...callsSummary.map((c) => c.peak_risk || 10)
  );
  const redFlagCount = evidenceLedger.filter(
    (e) => (Number(e.delta) || 0) > 0
  ).length;
  const latestLedgerEntry =
    evidenceLedger.length > 0
      ? evidenceLedger[evidenceLedger.length - 1]
      : null;
  const lastDelta = Number(latestLedgerEntry?.delta) || 0;
  const latestSignalSummary = latestLedgerEntry
    ? `Latest signal (${lastDelta > 0 ? `+${lastDelta}` : lastDelta}): ${
        latestLedgerEntry.signal
      }`
    : "Ready for Turn 1 — awaiting caller input";

  // Normalized scripts dictionary for CallerPane
  const callerScriptsMap = Object.fromEntries(
    Object.entries(scripts).map(([k, v]) => [k, v?.turns || []])
  );
  // Map Caller 1 (Scammer) / Caller 2 (Genuine) / Caller 3 (Coercion) keys cleanly
  const normalizedScripts = {
    "Caller 1 (Scammer)": callerScriptsMap["Caller 1"] || [],
    "Caller 2 (Genuine)": callerScriptsMap["Caller 2"] || [],
    "Caller 3 (Coercion)": callerScriptsMap["Caller 3"] || [],
    ...callerScriptsMap,
  };

  const allCallsIocs = Array.from(
    new Set(
      Object.values(callsMap).flatMap((c) => c.extracted_iocs || [])
    )
  );
  const allCallsLedger = Object.values(callsMap)
    .sort((a, b) => (a.call_number || 1) - (b.call_number || 1))
    .flatMap((c) =>
      (c.evidence_ledger || []).map((e) => ({
        ...e,
        call_number: c.call_number || 1,
      }))
    );

  return (
    <div
      data-tier={defenseTier}
      className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100"
    >
      {/* Top Command Bar */}
      <header className="sticky top-0 z-30 bg-zinc-950/90 backdrop-blur-md border-b border-zinc-800 px-3 sm:px-5 py-2 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 2xl:gap-5 min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab("home")}
            className="flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Shield className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="font-display text-[15px] font-semibold text-zinc-100 leading-none whitespace-nowrap">
              Chakravyuh AI
            </span>
          </button>

          {/* Navigation Tabs */}
          <nav className="hidden xl:flex items-center gap-0.5 min-w-0">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? "bg-cyan-500/10 text-zinc-100 border border-cyan-500/40"
                      : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 border border-transparent"
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      active ? "text-cyan-400" : "text-zinc-400"
                    }`}
                  />
                  <span className="2xl:hidden">{item.shortLabel}</span>
                  <span className="hidden 2xl:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Consolidated Status & Demo Action */}
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md border text-xs font-medium whitespace-nowrap ${
              !backendOnline
                ? "bg-red-500/10 border-red-500/40 text-red-400"
                : engineUsed !== "gemini"
                ? "bg-amber-500/10 border-amber-500/40 text-amber-300"
                : "bg-zinc-900 border-zinc-800 text-zinc-200"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                !backendOnline
                  ? "bg-red-400"
                  : engineUsed === "gemini"
                  ? "bg-cyan-400"
                  : "bg-amber-400"
              }`}
            />
            <span>
              {!backendOnline
                ? "Offline"
                : `Live · ${engineUsed === "gemini" ? "Gemini" : "Local engine"} · ${
                    liveIntel ? "Live intel" : "Sandboxed"
                  }`}
            </span>
          </span>

          <button
            type="button"
            onClick={() => startFreshSession("Caller 1")}
            disabled={isSending}
            title="Reset session"
            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-100 cursor-pointer disabled:opacity-40 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleRunFullDemo}
            disabled={isSending}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-40 transition-colors"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>Run full demo</span>
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Navigation Strip */}
      <div className="xl:hidden bg-zinc-900/90 border-b border-zinc-800 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium whitespace-nowrap cursor-pointer border transition-colors ${
                active
                  ? "bg-cyan-500/10 text-zinc-100 border-cyan-500/40"
                  : "text-zinc-400 border-transparent hover:text-zinc-100"
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 ${
                  active ? "text-cyan-400" : "text-zinc-400"
                }`}
              />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Global Error Banner */}
      {errorBanner && (
        <div className="mx-4 sm:mx-6 mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[13px] text-zinc-100">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {(failedTurn || !backendOnline || !sessionId) && (
              <button
                type="button"
                onClick={
                  failedTurn ? handleRetryFailedTurn : handleRetryConnection
                }
                disabled={isSending}
                className="px-2.5 py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-cyan-400 cursor-pointer disabled:opacity-40"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-xs font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      {activeTab === "home" && (
        <HomeView
          orderContext={orderContext}
          defenseTier={defenseTier}
          riskScore={riskScore}
          isSending={isSending}
          onLaunchSimulator={handleLaunchSimulator}
          onRunFullDemo={handleRunFullDemo}
          onOpenSession={openSessionById}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === "simulator" && (
        <main className="flex-1 p-3 sm:px-4 sm:py-3 space-y-2.5 max-w-[1600px] w-full mx-auto">
          {/* Compact Neural Monitor Header */}
          <Cell className="p-2 sm:px-4 sm:py-2 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <NeuralFace
                defenseTier={defenseTier}
                size="compact"
                isProcessing={isSending}
              />
              <div className="min-w-0 space-y-1">
                <span className="font-mono text-xs text-zinc-300 block truncate">
                  Protecting {orderContext?.user_name || "Aarav Sharma"} ·{" "}
                  {orderContext?.order_id || "#IND-4821"}
                </span>
                <p className="text-[13.5px] text-zinc-100 truncate">
                  {latestSignalSummary}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-right">
                <div className="text-xs font-medium text-zinc-400">
                  Red flags
                </div>
                <div className="font-mono text-base font-semibold text-amber-300 tabular-nums">
                  {redFlagCount}
                  {lastDelta > 0 && (
                    <span className="text-xs text-amber-400 ml-1">
                      (+{lastDelta})
                    </span>
                  )}
                </div>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-right">
                <div className="text-xs font-medium text-zinc-400">
                  IOCs &amp; PII
                </div>
                <div className="font-mono text-base font-semibold text-cyan-300 tabular-nums">
                  {extractedIocs.length} IOC · {piiProtectedTotal} PII
                </div>
              </div>
            </div>
          </Cell>

          {/* LangGraph Pipeline Strip */}
          <AgentPipelineStrip
            isSending={isSending}
            turnCount={turnCount}
            baitModeActive={baitModeActive}
            baitTurns={baitTurns}
            piiProtectedTotal={piiProtectedTotal}
            webIntelCount={webIntel.length}
            riskScore={riskScore}
            lastDelta={lastDelta}
            defenseTier={defenseTier}
            orderId={orderContext?.order_id || "#IND-4821"}
          />

          {/* 3-Column Monitoring Workspace */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-stretch lg:h-[calc(100vh-228px)] lg:min-h-[420px]">
            <div className="md:col-span-1 lg:col-span-3 min-h-0 lg:h-full lg:overflow-hidden">
              <CallerPane
                callerLabel={
                  callerLabel === "Caller 1"
                    ? "Caller 1 (Scammer)"
                    : callerLabel === "Caller 2"
                    ? "Caller 2 (Genuine)"
                    : callerLabel === "Caller 3"
                    ? "Caller 3 (Coercion)"
                    : callerLabel
                }
                onSwitchCaller={(key) => {
                  const shortLabel = key.startsWith("Caller 1")
                    ? "Caller 1"
                    : key.startsWith("Caller 2")
                    ? "Caller 2"
                    : key.startsWith("Caller 3")
                    ? "Caller 3"
                    : key;
                  startNewCallInSession(shortLabel);
                }}
                scripts={normalizedScripts}
                nextTurnIndex={nextTurnIndex}
                onSendCallerMessage={(text, isScripted = true) =>
                  handleSendMessage("caller", text, isScripted)
                }
                onRunFullDemo={handleRunFullDemo}
                isSending={isSending}
                baitModeActive={baitModeActive}
                redFlagCount={redFlagCount}
                lastDelta={lastDelta}
                backendOnline={backendOnline}
                hasActiveSession={Boolean(sessionId)}
                failedTurn={failedTurn}
                onRetryFailedTurn={handleRetryFailedTurn}
                onRetryConnection={handleRetryConnection}
              />
            </div>

            <div className="md:col-span-1 lg:col-span-5 min-h-0 lg:h-full lg:overflow-hidden">
              <UserPane
                messages={messages}
                orderContext={orderContext}
                defenseTier={defenseTier}
                nudgeMessage={nudgeMessage}
                safeReplyChips={safeReplyChips}
                requireBaitConsent={requireBaitConsent}
                baitModeActive={baitModeActive}
                baitAutoDisengaged={baitAutoDisengaged}
                baitTurns={baitTurns}
                decoyPersona={decoyPersona}
                riskScore={riskScore}
                calls={callsSummary}
                activeCallId={activeCallId}
                onSelectCall={handleSelectCallTab}
                onSendUserMessage={(text) => handleSendMessage("user", text)}
                onBaitConsent={handleBaitConsent}
                isSending={isSending}
                piiProtectedTotal={piiProtectedTotal}
                failedTurn={failedTurn}
                onRetryFailedTurn={handleRetryFailedTurn}
                onDismissFailedTurn={() => setFailedTurn(null)}
              />
            </div>

            <div className="md:col-span-2 lg:col-span-4 min-h-0 lg:h-full lg:overflow-hidden">
              <ForensicsPane
                riskScore={riskScore}
                peakRisk={peakOverall}
                defenseTier={defenseTier}
                extractedIocs={extractedIocs}
                webIntel={webIntel}
                evidenceLedger={evidenceLedger}
                calls={callsSummary}
                allCallsIocs={allCallsIocs}
                allCallsLedger={allCallsLedger}
                onOpenReportModal={handleOpenReportModal}
                isExporting={isExporting}
                hasMessages={messages.length > 0}
                reportError={reportError}
              />
            </div>
          </div>
        </main>
      )}

      {activeTab === "history" && (
        <HistoryView
          onOpenSession={openSessionById}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === "intel" && (
        <IntelView
          onOpenSession={openSessionById}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === "reports" && (
        <ReportsView
          currentSessionId={sessionId}
          onOpenSession={openSessionById}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === "settings" && (
        <SettingsView onScenariosChanged={refreshScripts} />
      )}

      <IncidentReportModal
        report={reportData}
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        onDownloadMd={handleDownloadMd}
      />
    </div>
  );
}
