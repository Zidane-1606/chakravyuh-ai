import { useEffect, useState } from "react";
import { Sliders, Plus, Trash2, Save, Check } from "lucide-react";
import Cell from "./Cell";

export default function SettingsView({ apiBase, onScenariosChanged }) {
  const [settings, setSettings] = useState({
    nudge_threshold: 30,
    intervene_threshold: 60,
    pii_scrubber_enabled: true,
    web_intel_enabled: true,
    auto_bait_prompt: true,
    custom_rules: [],
  });
  const [newRule, setNewRule] = useState("");
  const [adminKey, setAdminKey] = useState(
    () => localStorage.getItem("chakravyuh_admin_key") || import.meta.env.VITE_ADMIN_KEY || ""
  );
  const [authError, setAuthError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const [customScenarios, setCustomScenarios] = useState([]);
  const [label, setLabel] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [turnsText, setTurnsText] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [sRes, scRes] = await Promise.all([
          fetch(`${apiBase}/api/settings`),
          fetch(`${apiBase}/api/scenarios`),
        ]);
        if (sRes.ok && active) {
          const sData = await sRes.json();
          setSettings((prev) => ({ ...prev, ...sData }));
        }
        if (scRes.ok && active) {
          const scData = await scRes.json();
          setCustomScenarios(scData.custom || []);
        }
      } catch {
        // ignore
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [apiBase]);

  const getAdminHeaders = () => {
    const headers = { "Content-Type": "application/json" };
    if (adminKey.trim()) headers["X-Admin-Key"] = adminKey.trim();
    return headers;
  };

  const handleAdminKeyChange = (val) => {
    setAdminKey(val);
    try {
      if (val.trim()) localStorage.setItem("chakravyuh_admin_key", val.trim());
      else localStorage.removeItem("chakravyuh_admin_key");
    } catch {
      // ignore
    }
  };

  const handleAddRule = () => {
    const trimmed = newRule.trim();
    if (!trimmed) return;
    setSettings((s) => {
      const existing = s.custom_rules || [];
      if (existing.some((r) => r.toLowerCase() === trimmed.toLowerCase())) return s;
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
      const res = await fetch(`${apiBase}/api/settings`, {
        method: "PUT",
        headers: getAdminHeaders(),
        body: JSON.stringify(settings),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setAuthError(err.detail || `Failed (${res.status}). Enter valid Admin API Key.`);
        return;
      }
      const updated = await res.json();
      setSettings((prev) => ({ ...prev, ...updated }));
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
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
      const res = await fetch(`${apiBase}/api/scenarios`, {
        method: "POST",
        headers: getAdminHeaders(),
        body: JSON.stringify({
          label: label.trim(),
          title: title.trim(),
          description: description.trim(),
          turns,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setAuthError(err.detail || `Failed (${res.status}). Enter valid Admin API Key.`);
        return;
      }
      const created = await res.json();
      setCustomScenarios((prev) => [created, ...prev]);
      setLabel("");
      setTitle("");
      setDescription("");
      setTurnsText("");
      onScenariosChanged?.();
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteScenario = async (id) => {
    const res = await fetch(`${apiBase}/api/scenarios/${id}`, {
      method: "DELETE",
      headers: getAdminHeaders(),
    });
    if (res.ok) {
      setCustomScenarios((prev) => prev.filter((s) => s.id !== id));
      onScenariosChanged?.();
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-4">
        <Cell raised className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-mono-label text-[14px] font-bold text-[#111111] flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#FF6B1A]" />
              <span>DEFENSE POLICY &amp; SCENARIO STUDIO</span>
            </h2>
            <p className="text-[13px] text-[#5E5E5E] mt-0.5">
              Configure live LangGraph risk thresholds, custom watchlist rules, and caller scripts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="password"
              value={adminKey}
              onChange={(e) => handleAdminKeyChange(e.target.value)}
              placeholder="Admin API Key (X-Admin-Key)"
              className="px-3 py-1.5 bg-white border border-[#111111] font-mono text-[12px] text-[#111111] placeholder:text-[#5E5E5E]"
            />
          </div>
        </Cell>

        {authError && (
          <div className="p-3 bg-[#DC2626] text-white border border-[#111111] font-mono text-[12px]">
            {authError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Cell brackets raised className="p-5">
            <form onSubmit={handleSaveSettings} className="space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="font-mono-label text-[12px] font-bold text-[#111111]">
                  AGENT THRESHOLDS &amp; MODULES
                </h3>
                {savedToast && (
                  <span className="inline-flex items-center gap-1 font-mono text-[12px] font-bold text-[#16A34A]">
                    <Check className="w-3.5 h-3.5" />
                    SAVED
                  </span>
                )}
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between font-mono text-[12px] mb-1.5">
                    <span className="text-[#111111] font-semibold">NUDGE THRESHOLD</span>
                    <span className="font-bold text-[#D97706]">{settings.nudge_threshold}</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={50}
                    value={settings.nudge_threshold}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, nudge_threshold: Number(e.target.value) }))
                    }
                    className="w-full accent-[#FF6B1A] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-mono text-[12px] mb-1.5">
                    <span className="text-[#111111] font-semibold">INTERVENE / BAIT THRESHOLD</span>
                    <span className="font-bold text-[#DC2626]">{settings.intervene_threshold}</span>
                  </div>
                  <input
                    type="range"
                    min={45}
                    max={85}
                    value={settings.intervene_threshold}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, intervene_threshold: Number(e.target.value) }))
                    }
                    className="w-full accent-[#FF6B1A] cursor-pointer"
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-[#BDBDBD]">
                  {[
                    {
                      key: "pii_scrubber_enabled",
                      label: "Deterministic PII Scrubber",
                      desc: "Mask phones, cards, Aadhaar, and OTPs before storage.",
                    },
                    {
                      key: "web_intel_enabled",
                      label: "Simulated Threat Intel",
                      desc: "Inspect caller URLs and fictional brand policies locally.",
                    },
                    {
                      key: "auto_bait_prompt",
                      label: "Consent-Gated Bait Prompt",
                      desc: "Require user approval before deploying decoy Ramesh.",
                    },
                  ].map((toggle) => (
                    <label
                      key={toggle.key}
                      className="flex items-start justify-between gap-3 p-3 bg-[#EDEDED] border border-[#BDBDBD] cursor-pointer"
                    >
                      <div>
                        <div className="text-[14px] font-semibold text-[#111111]">{toggle.label}</div>
                        <div className="text-[12px] text-[#5E5E5E] mt-0.5">{toggle.desc}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(settings[toggle.key])}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, [toggle.key]: e.target.checked }))
                        }
                        className="mt-1 accent-[#FF6B1A] cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-[#BDBDBD] space-y-2">
                <div className="font-mono-label text-[11px] font-bold text-[#111111]">
                  CUSTOM WATCHLIST RULES (+20 RISK IF MATCHED)
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newRule}
                    onChange={(e) => setNewRule(e.target.value)}
                    placeholder="e.g. gift card, crypto wallet, courier insurance"
                    className="flex-1 min-w-0 px-3 py-1.5 bg-white border border-[#111111] text-[13px] text-[#111111] placeholder:text-[#5E5E5E]"
                  />
                  <button
                    type="button"
                    onClick={handleAddRule}
                    className="px-3 py-1.5 bg-[#111111] text-white border border-[#111111] font-mono-label text-[11px] font-bold cursor-pointer"
                  >
                    ADD
                  </button>
                </div>
                {(settings.custom_rules || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(settings.custom_rules || []).map((rule, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2 py-1 bg-[#EDEDED] border border-[#111111] font-mono text-[11px] text-[#111111]"
                      >
                        {rule}
                        <button
                          type="button"
                          onClick={() => handleRemoveRule(idx)}
                          className="text-[#DC2626] font-bold cursor-pointer"
                          aria-label={`Remove rule ${rule}`}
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
                className="bp-btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 font-mono-label text-[12px] font-bold cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? "SAVING..." : "SAVE POLICY SETTINGS"}</span>
              </button>
            </form>
          </Cell>

          <Cell brackets raised className="p-5 space-y-4">
            <h3 className="font-mono-label text-[12px] font-bold text-[#111111]">
              CUSTOM CALLER SCENARIOS
            </h3>

            <form onSubmit={handleCreateScenario} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Label (e.g. Caller 3)"
                  className="px-3 py-2 bg-white border border-[#111111] text-[13px] text-[#111111] placeholder:text-[#5E5E5E]"
                  required
                />
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Title (e.g. Apex Bank KYC)"
                  className="px-3 py-2 bg-white border border-[#111111] text-[13px] text-[#111111] placeholder:text-[#5E5E5E]"
                  required
                />
              </div>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short description (optional)"
                className="w-full px-3 py-2 bg-white border border-[#111111] text-[13px] text-[#111111] placeholder:text-[#5E5E5E]"
              />
              <textarea
                rows={4}
                value={turnsText}
                onChange={(e) => setTurnsText(e.target.value)}
                placeholder={"Enter caller turns (one per line)...\nHello, calling from Apex Bank KYC desk...\nPlease share your OTP to avoid freeze."}
                className="w-full px-3 py-2 bg-white border border-[#111111] text-[13px] text-[#111111] placeholder:text-[#5E5E5E] resize-none"
                required
              />
              <button
                type="submit"
                disabled={creating}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#111111] hover:bg-[#27272a] text-white border border-[#111111] font-mono-label text-[12px] font-bold cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{creating ? "ADDING..." : "ADD SCENARIO TO SIMULATOR"}</span>
              </button>
            </form>

            {customScenarios.length > 0 && (
              <div className="pt-3 border-t border-[#BDBDBD] space-y-2 max-h-48 overflow-y-auto">
                {customScenarios.map((sc) => (
                  <div
                    key={sc.id}
                    className="p-2.5 bg-[#EDEDED] border border-[#BDBDBD] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#111111] truncate">
                        {sc.label} — {sc.title}
                      </div>
                      <div className="font-mono text-[11px] text-[#5E5E5E]">
                        {sc.turns?.length || 0} turn(s)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteScenario(sc.id)}
                      className="p-1.5 bg-[#F7F7F7] hover:bg-[#DC2626] hover:text-white border border-[#111111] text-[#111111] cursor-pointer"
                      title="Delete scenario"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Cell>
        </div>
      </div>
    </div>
  );
}
