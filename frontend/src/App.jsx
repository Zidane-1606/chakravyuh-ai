import { useState, useEffect, useCallback } from "react";
import {
  Shield,
  RotateCcw,
  AlertTriangle,
  Home,
  Terminal,
  History,
  Radar,
  Sliders,
  Play,
} from "lucide-react";
import Cell from "./components/Cell";
import CornerBrackets from "./components/CornerBrackets";
import Mascot from "./components/Mascot";
import AgentPipelineStrip from "./components/AgentPipelineStrip";
import CallerPane from "./components/CallerPane";
import UserPane from "./components/UserPane";
import ForensicsPane from "./components/ForensicsPane";
import IncidentReportModal from "./components/IncidentReportModal";
import HomeView from "./components/HomeView";
import HistoryView from "./components/HistoryView";
import IntelView from "./components/IntelView";
import SettingsView from "./components/SettingsView";

const API_BASE = (
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

function getStoredTokens() {
  try {
    return JSON.parse(localStorage.getItem("chakravyuh_session_tokens") || "{}");
  } catch {
    return {};
  }
}

function saveSessionToken(sid, token) {
  if (!sid || !token) return;
  try {
    const map = getStoredTokens();
    map[sid] = token;
    localStorage.setItem("chakravyuh_session_tokens", JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function getSessionAuthHeaders(sid, tokenOverride = null) {
  const headers = { "Content-Type": "application/json" };
  const tok = tokenOverride || (sid ? getStoredTokens()[sid] : null);
  if (tok) headers["X-Session-Token"] = tok;
  const adminKey =
    localStorage.getItem("chakravyuh_admin_key") ||
    import.meta.env.VITE_ADMIN_KEY ||
    "";
  if (adminKey) headers["X-Admin-Key"] = adminKey;
  return headers;
}

const NAV_ITEMS = [
  { id: "home", label: "HOME", icon: Home },
  { id: "simulator", label: "SIMULATOR", icon: Terminal },
  { id: "history", label: "HISTORY", icon: History },
  { id: "intel", label: "THREAT INTEL", icon: Radar },
  { id: "settings", label: "SETTINGS", icon: Sliders },
];

const TIER_COLORS = {
  OBSERVE: "#16A34A",
  NUDGE: "#D97706",
  INTERVENE: "#DC2626",
  BAIT: "#7C3AED",
};

export default function App() {
  const [activeTab, setActiveTab] = useState("simulator");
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
  const [scoreHistory, setScoreHistory] = useState([]);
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
  const [isExporting, setIsExporting] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportData, setReportData] = useState(null);
  const [backendOnline, setBackendOnline] = useState(true);
  const [errorBanner, setErrorBanner] = useState(null);
  const [callSeconds, setCallSeconds] = useState(0);

  const buildSnapshot = () => ({
    call_id: activeCallId,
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
    bait_auto_disengaged: baitAutoDisengaged,
    bait_turns: baitTurns,
    evidence_ledger: evidenceLedger,
    extracted_iocs: extractedIocs,
    web_intel: webIntel,
    engine: engineUsed,
  });

  const startFreshSession = useCallback(async (label = "Caller 1") => {
    setErrorBanner(null);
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
        const res = await fetch(
          `${API_BASE}/api/session/${targetSessionId}/call/start`,
          {
            method: "POST",
            headers: getSessionAuthHeaders(targetSessionId, sessionToken),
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
    [sessionId, startFreshSession, syncViewFromCallObj]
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
        const res = await fetch(`${API_BASE}/api/session/${id}`, {
          headers: getSessionAuthHeaders(id),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setSessionId(data.session_id);
        setSessionToken(getStoredTokens()[data.session_id] || null);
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

  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const [scriptsRes, healthRes] = await Promise.all([
          fetch(`${API_BASE}/api/demo-scripts`),
          fetch(`${API_BASE}/api/health`),
        ]);
        if (!scriptsRes.ok) throw new Error(`HTTP ${scriptsRes.status}`);
        const data = await scriptsRes.json();
        if (!active) return;
        setScripts(data.scripts || {});
        if (data.order_context) setOrderContext(data.order_context);
        if (healthRes.ok) {
          const h = await healthRes.json();
          setLiveIntel(Boolean(h.live_intel));
        }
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

  const handleSendMessage = async (sender, text, isScriptedTurn = false) => {
    if (!sessionId || isSending) return;
    setIsSending(true);
    setErrorBanner(null);

    try {
      const res = await fetch(`${API_BASE}/api/session/${sessionId}/message`, {
        method: "POST",
        headers: getSessionAuthHeaders(sessionId, sessionToken),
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
    } catch {
      setErrorBanner(
        "Failed to process turn. Check that your FastAPI server is still running."
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleRunFullDemo = async () => {
    if (isSending) return;
    setActiveTab("simulator");
    setIsSending(true);
    setErrorBanner(null);

    try {
      const started = await startFreshSession("Caller 1");
      if (!started?.session_id) return;
      const sid = started.session_id;
      const tok = started.session_token || null;
      let cid = started.call_id || "call-1";
      let localMsgs = [];

      const script1 = scripts["Caller 1"]?.turns || [];
      for (let i = 0; i < script1.length; i += 1) {
        const res = await fetch(`${API_BASE}/api/session/${sid}/message`, {
          method: "POST",
          headers: getSessionAuthHeaders(sid, tok),
          body: JSON.stringify({ sender: "caller", text: script1[i], call_id: cid }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const d = await res.json();
        localMsgs = [
          ...localMsgs,
          { id: `${cid}-${d.turn}-caller-${i}`, turn: d.turn, sender: "caller", text: d.redacted_text, piiRedactedCount: 0 },
        ];
        setMessages(localMsgs);
        setNextTurnIndex(i + 1);
        applyAgentState(d, localMsgs);
      }

      const baitRes = await fetch(`${API_BASE}/api/session/${sid}/bait-consent`, {
        method: "POST",
        headers: getSessionAuthHeaders(sid, tok),
        body: JSON.stringify({ approved: true, call_id: cid }),
      });
      if (baitRes.ok) {
        const bd = await baitRes.json();
        if (bd.bait_reply) {
          localMsgs = [
            ...localMsgs,
            { id: `${cid}-bait-${Date.now()}`, turn: bd.turn, sender: "bait_agent", text: bd.bait_reply, piiRedactedCount: 0 },
          ];
          setMessages(localMsgs);
          applyAgentState(bd, localMsgs);
        }
      }

      const call2 = await startNewCallInSession("Caller 2", sid);
      if (call2?.call_id) {
        cid = call2.call_id;
        localMsgs = [];
        const script2 = scripts["Caller 2"]?.turns || [];
        for (let j = 0; j < script2.length; j += 1) {
          const res2 = await fetch(`${API_BASE}/api/session/${sid}/message`, {
            method: "POST",
            headers: getSessionAuthHeaders(sid, tok),
            body: JSON.stringify({ sender: "caller", text: script2[j], call_id: cid }),
          });
          if (!res2.ok) throw new Error(`HTTP ${res2.status}`);
          const d2 = await res2.json();
          localMsgs = [
            ...localMsgs,
            { id: `${cid}-${d2.turn}-caller-${j}`, turn: d2.turn, sender: "caller", text: d2.redacted_text, piiRedactedCount: 0 },
          ];
          setMessages(localMsgs);
          setNextTurnIndex(j + 1);
          applyAgentState(d2, localMsgs);
        }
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
      const res = await fetch(
        `${API_BASE}/api/session/${sessionId}/bait-consent`,
        {
          method: "POST",
          headers: getSessionAuthHeaders(sessionId, sessionToken),
          body: JSON.stringify({
            approved,
            call_id: activeCallId,
          }),
        }
      );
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
    } catch {
      setErrorBanner("Could not update Bait Mode consent. Please retry.");
    } finally {
      setIsSending(false);
    }
  };

  const fetchIncidentReport = async () => {
    if (!sessionId || isExporting) return null;
    setIsExporting(true);
    try {
      const res = await fetch(`${API_BASE}/api/session/${sessionId}/report`, {
        method: "POST",
        headers: getSessionAuthHeaders(sessionId, sessionToken),
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setReportData(data);
      return data;
    } catch {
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

  const tierColor = TIER_COLORS[defenseTier] || TIER_COLORS.OBSERVE;
  const peakOverall = Math.max(
    riskScore,
    ...callsSummary.map((c) => c.peak_risk || 10)
  );

  return (
    <div
      data-tier={defenseTier}
      className="min-h-screen flex flex-col bp-grid-bg text-[#111111] border-2 border-[#111111]"
    >
      {/* Top Grid Bar */}
      <header className="bg-[#EDEDED] border-b border-[#BDBDBD] flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 shrink-0">
        <div className="flex items-stretch min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab("simulator")}
            className="flex items-center gap-2 pr-4 py-3 border-r border-[#BDBDBD] cursor-pointer"
          >
            <div className="w-7 h-7 bg-[#111111] text-[#FF6B1A] flex items-center justify-center border border-[#111111]">
              <Shield className="w-4 h-4" />
            </div>
            <span className="font-display text-[17px] font-black tracking-tight text-[#111111] whitespace-nowrap">
              CHAKRAVYUH AI
            </span>
          </button>

          <nav className="flex items-stretch overflow-x-auto divide-x divide-[#BDBDBD]">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-3 font-mono-label text-[12px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#F7F7F7] text-[#111111] border-b-2 border-b-[#FF6B1A]"
                      : "text-[#5E5E5E] hover:bg-[#F7F7F7] hover:text-[#111111]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 py-2 shrink-0">
          <span
            className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 border font-mono-label text-[11px] font-semibold ${
              liveIntel
                ? "bg-[#D97706]/15 border-[#D97706] text-[#111111]"
                : "bg-[#F7F7F7] border-[#BDBDBD] text-[#111111]"
            }`}
          >
            <span
              className={`w-2 h-2 inline-block ${
                liveIntel ? "bg-[#D97706]" : "bg-[#16A34A]"
              }`}
            />
            {liveIntel ? "LIVE (OPT-IN)" : "SANDBOXED"}
          </span>

          <span
            className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 border font-mono-label text-[11px] font-semibold ${
              engineUsed === "gemini"
                ? "bg-[#16A34A]/15 border-[#16A34A] text-[#16A34A]"
                : "bg-[#D97706]/15 border-[#D97706] text-[#D97706]"
            }`}
          >
            {engineUsed === "gemini" ? "LLM: GEMINI" : "LLM: LOCAL ENGINE"}
          </span>

          <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 border border-[#BDBDBD] bg-[#F7F7F7] font-mono text-[11px] text-[#5E5E5E]">
            <span
              className={`w-2 h-2 inline-block ${
                backendOnline ? "bg-[#16A34A]" : "bg-[#DC2626]"
              }`}
            />
            {backendOnline ? "ONLINE" : "OFFLINE"}
          </span>

          <button
            type="button"
            onClick={() => startFreshSession("Caller 1")}
            disabled={isSending}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#F7F7F7] hover:bg-white border border-[#111111] font-mono-label text-[11px] font-bold text-[#111111] cursor-pointer disabled:opacity-40"
          >
            <RotateCcw className="w-3 h-3" />
            <span>RESET</span>
          </button>

          <button
            type="button"
            onClick={handleRunFullDemo}
            disabled={isSending}
            className="bp-btn-primary bp-btn-clip inline-flex items-center gap-1.5 px-3.5 py-1.5 font-mono-label text-[12px] font-bold cursor-pointer disabled:opacity-40"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>RUN FULL DEMO</span>
          </button>
        </div>
      </header>

      {/* Error Toast */}
      {errorBanner && (
        <div className="px-4 py-2.5 bg-[#DC2626] text-white border-b border-[#111111] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 font-mono text-[13px]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => startFreshSession(callerLabel)}
            className="px-3 py-1 bg-white text-[#111111] border border-[#111111] font-mono-label text-[11px] font-bold cursor-pointer"
          >
            RETRY
          </button>
        </div>
      )}

      {/* Views */}
      {activeTab === "home" && (
        <HomeView
          apiBase={API_BASE}
          orderContext={orderContext}
          onLaunchSimulator={handleLaunchSimulator}
          onRunFullDemo={handleRunFullDemo}
          onOpenSession={openSessionById}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === "history" && (
        <HistoryView apiBase={API_BASE} onOpenSession={openSessionById} />
      )}

      {activeTab === "intel" && (
        <IntelView apiBase={API_BASE} onOpenSession={openSessionById} />
      )}

      {activeTab === "settings" && (
        <SettingsView apiBase={API_BASE} onScenariosChanged={refreshScripts} />
      )}

      {activeTab === "simulator" && (
        <div className="flex-1 flex flex-col p-3 sm:p-4 gap-3">
          {/* HERO CELL (Full Width) */}
          <Cell brackets raised className="overflow-hidden">
            {/* Huge Tier Display Row */}
            <div className="px-5 py-4 border-b border-[#BDBDBD] bg-[#F7F7F7]">
              <div className="flex items-center gap-3 flex-wrap">
                <span
                  className="w-6 h-6 sm:w-8 sm:h-8 inline-block border border-[#111111] shrink-0"
                  style={{ backgroundColor: tierColor, transition: "background-color 300ms ease" }}
                />
                <h1 className="font-display font-black tracking-tight text-[#111111] leading-[0.9] text-5xl sm:text-7xl xl:text-[120px] uppercase">
                  {defenseTier}
                </h1>
              </div>

              <div className="flex items-center gap-2 mt-2.5">
                <span className="w-2.5 h-2.5 bg-[#FF6B1A] inline-block shrink-0" />
                <p className="font-mono-label text-[12px] sm:text-[13px] font-bold text-[#111111]">
                  PROTECTING {orderContext?.user_name?.toUpperCase() || "AARAV SHARMA"} - ORDER{" "}
                  {orderContext?.order?.order_id || "#IND-4821"}
                </p>
              </div>
            </div>

            {/* 3-Column Hero Body (stacks 800-1199px) */}
            <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-[#BDBDBD]">
              {/* Left Hero Cell */}
              <div className="xl:col-span-4 p-4 sm:p-5 flex flex-col justify-between gap-4 bg-[#EDEDED]">
                <p className="text-[15px] text-[#111111] leading-snug">
                  Defensive agent that watches the call, scales its response with
                  the evidence, and asks before it acts.
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => startFreshSession("Caller 1")}
                    disabled={isSending}
                    className="bp-btn-primary bp-btn-clip px-4 py-2 font-mono-label text-[12px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    START A CALL
                  </button>
                  {sessionId && (
                    <span className="font-mono text-[12px] text-[#5E5E5E]">
                      SESSION #{sessionId}
                    </span>
                  )}
                </div>
              </div>

              {/* Centre Hero Cell: Mascot */}
              <div className="xl:col-span-5 p-4 sm:p-5 flex items-center justify-center bg-[#F7F7F7]">
                <Mascot defenseTier={defenseTier} />
              </div>

              {/* Right Hero Cell: Dark Square Risk Inset */}
              <div className="xl:col-span-3 p-4 sm:p-5 bg-[#EDEDED] flex items-center justify-center">
                <div className="relative w-full h-full min-h-[110px] bg-[#111111] text-white p-4 flex flex-col justify-between">
                  <CornerBrackets color="#FFFFFF" size={8} markerCorner="top-right" />
                  <div className="flex items-center justify-between">
                    <span className="font-mono-label text-[11px] text-[#BDBDBD]">
                      RISK SCORE
                    </span>
                    {/* Small 3D-ish wireframe cube SVG */}
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M12 2L21 7V17L12 22L3 17V7L12 2Z"
                        stroke="#FF6B1A"
                        strokeWidth="1.5"
                      />
                      <path d="M12 22V12M21 7L12 12L3 7" stroke="#FF6B1A" strokeWidth="1.5" />
                    </svg>
                  </div>
                  <div className="flex items-baseline gap-1.5 my-1">
                    <span
                      className="font-mono text-4xl font-bold leading-none tabular-nums"
                      style={{ color: tierColor }}
                    >
                      {riskScore}
                    </span>
                    <span className="font-mono text-[13px] text-[#BDBDBD]">/100</span>
                  </div>
                  <div className="font-mono-label text-[11px] text-[#BDBDBD]">
                    PEAK RISK: {peakOverall}/100
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom 6-Stage Pipeline Strip */}
            <AgentPipelineStrip
              isSending={isSending}
              turnCount={turnCount}
              baitModeActive={baitModeActive}
              hasWebIntel={webIntel.length > 0}
            />
          </Cell>

          {/* MAIN WORKSPACE: 3 columns >=1200px, 2 cols 800-1199px, 1 col <800px */}
          <main className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3 flex-1 min-h-[620px]">
            <aside className="xl:col-span-3 min-h-[540px] lg:h-[680px]">
              <CallerPane
                callerLabel={callerLabel}
                onSwitchCaller={(label) => startNewCallInSession(label)}
                scripts={scripts}
                nextTurnIndex={nextTurnIndex}
                onSendCallerMessage={(text, isScripted) =>
                  handleSendMessage("caller", text, isScripted)
                }
                onRunFullDemo={handleRunFullDemo}
                isSending={isSending}
                callSeconds={callSeconds}
                baitModeActive={baitModeActive}
                calls={callsSummary}
                activeCallId={activeCallId}
                onSelectCall={handleSelectCallTab}
              />
            </aside>

            <section className="xl:col-span-6 min-h-[540px] lg:h-[680px]">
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
                onSendUserMessage={(text) => handleSendMessage("user", text, false)}
                onBaitConsent={handleBaitConsent}
                isSending={isSending}
                piiProtectedTotal={piiProtectedTotal}
              />
            </section>

            <aside className="md:col-span-2 xl:col-span-3 min-h-[540px] lg:h-[680px]">
              <ForensicsPane
                riskScore={riskScore}
                scoreHistory={scoreHistory}
                defenseTier={defenseTier}
                extractedIocs={extractedIocs}
                webIntel={webIntel}
                evidenceLedger={evidenceLedger}
                calls={callsSummary}
                allCallsIocs={Object.values(callsMap).flatMap(
                  (c) => c.extracted_iocs || []
                )}
                allCallsLedger={Object.values(callsMap).flatMap(
                  (c) => c.evidence_ledger || []
                )}
                liveIntel={liveIntel}
                onOpenReportModal={handleOpenReportModal}
                isExporting={isExporting}
                hasMessages={messages.length > 0}
              />
            </aside>
          </main>
        </div>
      )}

      {/* Printed-Form Incident Report Slide-Over */}
      <IncidentReportModal
        report={reportData}
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        onDownloadMd={handleDownloadMd}
      />
    </div>
  );
}
