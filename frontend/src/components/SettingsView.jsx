import { useEffect, useState, useCallback } from "react";
import { Sliders, Plus, Trash2, Save, Check, KeyRound } from "lucide-react";
import Cell from "./Cell";
import SectionLabel from "./SectionLabel";
import {
  apiFetch,
  AuthError,
  getRuntimeAdminKey,
  setRuntimeAdminKey,
} from "../utils/api";

export default function SettingsView({ onScenariosChanged }) {
  const [settings, setSettings] = useState({
    nudge_threshold: 30,
    intervene_threshold: 60,
    pii_scrubber_enabled: true,
    web_intel_enabled: true,
    auto_bait_prompt: true,
    custom_rules: [],
  });
  const [newRule, setNewRule] = useState("");
  const [adminKey, setAdminKey] = useState(() => getRuntimeAdminKey());
  const [authError, setAuthError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const [customScenarios, setCustomScenarios] = useState([]);
  const [label, setLabel] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [turnsText, setTurnsText] = useState("");
  const [creating, setCreating] = useState(false);

  const loadSettingsData = useCallback(async () => {
    try {
      const [sRes, scRes] = await Promise.all([
        apiFetch("/api/settings"),
        apiFetch("/api/scenarios"),
      ]);
      if (sRes.ok) {
        const sData = await sRes.json();
        setSettings((prev) => ({ ...prev, ...sData }));
      }
      if (scRes.ok) {
        const scData = await scRes.json();
        setCustomScenarios(scData.custom || []);
      }
      setAuthError(null);
    } catch (err) {
      if (err instanceof AuthError) {
        setAuthError(err.message);
      }
    }
  }, []);

  useEffect(() => {
    loadSettingsData();
  }, [loadSettingsData]);

  const handleAdminKeyChange = (val) => {
    setAdminKey(val);
    setRuntimeAdminKey(val);
  };

  const handleAddRule = () => {
    const trimmed = newRule.trim();
    if (!trimmed) return;
    setSettings((s) => {
      const existing = s.custom_rules || [];
      if (existing.some((r) => r.toLowerCase() === trimmed.toLowerCase()))
        return s;
      return { ...s, custom_rules: [...existing, trimmed] };
    });
    setNewRule("");
  };

  const handleRemoveRule = (idx) => {
    setSettings((s) => ({
      ...s,
      custom_rules: (s.custom_rules || []).filter((_, i) => i !== idx),
    }));
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    setAuthError(null);
    try {
      const res = await apiFetch("/api/settings", {
        method: "PUT",
        body: JSON.stringify(settings),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setAuthError(
          err.detail || `Failed (${res.status}). Enter valid Admin API Key.`
        );
        return;
      }
      const updated = await res.json();
      setSettings((prev) => ({ ...prev, ...updated }));
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateScenario = async (e) => {
    e.preventDefault();
    const turns = turnsText
      .split("\n")
      .map((t) => t.trim())
      .filter(Boolean);
    if (!label.trim() || !title.trim() || turns.length === 0) return;

    setCreating(true);
    setAuthError(null);
    try {
      const res = await apiFetch("/api/scenarios", {
        method: "POST",
        body: JSON.stringify({
          label: label.trim(),
          title: title.trim(),
          description: description.trim(),
          turns,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setAuthError(
          err.detail || `Failed (${res.status}). Enter valid Admin API Key.`
        );
        return;
      }
      const created = await res.json();
      setCustomScenarios((prev) => [created, ...prev]);
      setLabel("");
      setTitle("");
      setDescription("");
      setTurnsText("");
      onScenariosChanged?.();
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteScenario = async (id) => {
    try {
      const res = await apiFetch(`/api/scenarios/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setCustomScenarios((prev) => prev.filter((s) => s.id !== id));
        onScenariosChanged?.();
      }
    } catch (err) {
      setAuthError(err.message);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-4">
        <Cell className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-cyan-400" />
              <SectionLabel label="Defense policy & scenario studio" />
            </div>
            <p className="text-[13px] text-zinc-300 mt-1">
              Configure live LangGraph risk thresholds, privacy controls, custom
              watchlist rules, and caller scripts.
            </p>
          </div>
          {savedToast && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-500/45 text-xs font-semibold">
              <Check className="w-3.5 h-3.5" />
              Policy saved
            </span>
          )}
        </Cell>

        {authError && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/45 font-mono text-xs font-medium text-zinc-100">
            Auth error: {authError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Policy & Thresholds Form */}
          <Cell className="p-4 space-y-4">
            <SectionLabel label="Risk thresholds & privacy controls" />
            <form onSubmit={handleSaveSettings} className="space-y-4">
              {/* Admin Key */}
              <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800 space-y-2">
                <label className="text-xs font-medium text-cyan-300 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                  Runtime admin API key (sessionStorage only)
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={adminKey}
                    onChange={(e) => handleAdminKeyChange(e.target.value)}
                    placeholder="Optional unless REQUIRE_AUTH=true"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 font-mono text-xs text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="button"
                    onClick={loadSettingsData}
                    className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-cyan-300 cursor-pointer"
                  >
                    Reload
                  </button>
                </div>
              </div>

              {/* Sliders */}
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-zinc-300">Nudge threshold</span>
                    <span className="font-mono text-cyan-400">
                      {settings.nudge_threshold}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={55}
                    value={settings.nudge_threshold}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        nudge_threshold: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-zinc-300">Intervene threshold</span>
                    <span className="font-mono text-amber-400">
                      {settings.intervene_threshold}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={90}
                    value={settings.intervene_threshold}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        intervene_threshold: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-amber-400"
                  />
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2">
                {[
                  {
                    key: "pii_scrubber_enabled",
                    label: "Deterministic PII scrubber",
                    desc: "Mask OTP, phone, card, Aadhaar, PAN, and UPI before LLM/storage.",
                  },
                  {
                    key: "web_intel_enabled",
                    label: "Simulated threat intel",
                    desc: "Inspect suspicious domains against sandboxed lookalike rules.",
                  },
                  {
                    key: "auto_bait_prompt",
                    label: "Consent-gated bait prompt",
                    desc: "Pause replies at Intervene threshold and ask user before baiting.",
                  },
                ].map((t) => (
                  <label
                    key={t.key}
                    className="flex items-start justify-between gap-3 p-3 rounded-lg bg-zinc-950/80 border border-zinc-800 cursor-pointer"
                  >
                    <div>
                      <div className="text-[13px] font-medium text-zinc-100">
                        {t.label}
                      </div>
                      <div className="text-xs text-zinc-300">{t.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(settings[t.key])}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          [t.key]: e.target.checked,
                        }))
                      }
                      className="mt-1 accent-cyan-400 w-4 h-4 cursor-pointer"
                    />
                  </label>
                ))}
              </div>

              {/* Custom Rules */}
              <div className="space-y-2">
                <SectionLabel label="Custom watchlist rules (+25 risk)" />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newRule}
                    onChange={(e) => setNewRule(e.target.value)}
                    placeholder="e.g. customs clearance fee"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-[13px] text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddRule}
                    className="px-3 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
                {(settings.custom_rules || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {settings.custom_rules.map((rule, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/40 font-mono text-xs text-zinc-100"
                      >
                        {rule}
                        <button
                          type="button"
                          onClick={() => handleRemoveRule(idx)}
                          className="text-zinc-300 hover:text-amber-400 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="ai-btn-primary w-full py-2 px-4 rounded-lg inline-flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? "Saving..." : "Save defense policy"}</span>
              </button>
            </form>
          </Cell>

          {/* Custom Scenarios */}
          <Cell className="p-4 space-y-4">
            <SectionLabel label="Custom caller scenarios" />
            <form onSubmit={handleCreateScenario} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Label (e.g. Caller 4)"
                  className="px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-[13px] text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-cyan-500"
                />
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Short title"
                  className="px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-[13px] text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-cyan-500"
                />
              </div>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Scenario description"
                className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-[13px] text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-cyan-500"
              />
              <textarea
                rows={4}
                value={turnsText}
                onChange={(e) => setTurnsText(e.target.value)}
                placeholder="One caller turn per line..."
                className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-[13px] text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                disabled={creating}
                className="w-full py-2 px-4 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 hover:border-cyan-500/45 text-xs font-semibold text-cyan-300 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{creating ? "Creating..." : "Create scenario"}</span>
              </button>
            </form>

            <div className="pt-3 border-t border-zinc-800 space-y-2">
              <SectionLabel
                label="Saved custom scenarios"
                meta={`${customScenarios.length} saved`}
              />
              {customScenarios.length === 0 ? (
                <p className="font-mono text-xs text-zinc-300">
                  No custom scenarios saved yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {customScenarios.map((sc) => (
                    <div
                      key={sc.id}
                      className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-zinc-100 truncate">
                          {sc.label} — {sc.title}
                        </div>
                        <div className="font-mono text-xs text-zinc-400">
                          {(sc.turns || []).length} turns
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteScenario(sc.id)}
                        className="p-1.5 rounded-lg bg-zinc-900 hover:bg-red-500/20 border border-zinc-800 text-zinc-400 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Cell>
        </div>
      </div>
    </div>
  );
}
