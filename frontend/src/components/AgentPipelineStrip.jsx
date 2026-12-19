import {
  Lock,
  PackageCheck,
  Globe,
  Activity,
  GitBranch,
  Bot,
} from "lucide-react";

export default function AgentPipelineStrip({
  isSending,
  turnCount = 0,
  baitModeActive = false,
  baitTurns = 0,
  piiProtectedTotal = 0,
  webIntelCount = 0,
  riskScore = 10,
  lastDelta = 0,
  defenseTier = "OBSERVE",
  orderId = "#IND-4821",
}) {
  const activeStageId = isSending
    ? "risk"
    : baitModeActive
    ? "bait"
    : turnCount > 0 && lastDelta > 0
    ? "risk"
    : turnCount > 0
    ? "router"
    : "scrub";

  const stages = [
    {
      id: "scrub",
      label: "PII scrub",
      icon: Lock,
      status: piiProtectedTotal > 0 ? `${piiProtectedTotal} masked` : "Clean",
    },
    {
      id: "order",
      label: "Order verify",
      icon: PackageCheck,
      status: turnCount > 0 ? orderId : "Ready",
    },
    {
      id: "intel",
      label: "Threat intel",
      icon: Globe,
      status: webIntelCount > 0 ? `${webIntelCount} flagged` : "0 checks",
    },
    {
      id: "risk",
      label: "Risk eval",
      icon: Activity,
      status: isSending
        ? "Scoring..."
        : turnCount > 0
        ? lastDelta > 0
          ? `+${lastDelta}`
          : lastDelta < 0
          ? `${lastDelta}`
          : `${riskScore}/100`
        : `${riskScore}/100`,
    },
    {
      id: "router",
      label: "Policy router",
      icon: GitBranch,
      status: defenseTier,
    },
    {
      id: "bait",
      label: "Bait persona",
      icon: Bot,
      status: baitModeActive ? `Turn ${baitTurns}/8` : "Standby",
    },
  ];

  return (
    <div className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 overflow-hidden">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y lg:divide-y-0 sm:divide-x divide-zinc-800">
        {stages.map((stage) => {
          const Icon = stage.icon;
          const isCurrent = stage.id === activeStageId;
          const isBaitInactive = stage.id === "bait" && !baitModeActive;

          return (
            <div
              key={stage.id}
              className={`px-3 py-2 flex items-center justify-between gap-2 transition-colors border-t-2 ${
                isCurrent
                  ? "bg-cyan-500/10 border-t-cyan-400"
                  : "bg-transparent border-t-transparent"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isCurrent
                      ? "text-cyan-400"
                      : isBaitInactive
                      ? "text-zinc-400"
                      : "text-zinc-300"
                  }`}
                />
                <span
                  className={`text-xs font-medium truncate ${
                    isCurrent
                      ? "text-zinc-100"
                      : isBaitInactive
                      ? "text-zinc-400"
                      : "text-zinc-200"
                  }`}
                >
                  {stage.label}
                </span>
              </div>
              <span
                className={`font-mono text-xs shrink-0 ${
                  isCurrent ? "text-cyan-300" : "text-zinc-400"
                }`}
              >
                {stage.status}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
