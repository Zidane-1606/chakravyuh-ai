import {
  Lock,
  PackageCheck,
  Globe,
  Activity,
  GitBranch,
  Bot,
} from "lucide-react";

const STAGES = [
  { id: "scrub", label: "PII SCRUB", icon: Lock },
  { id: "order", label: "ORDER VERIFY", icon: PackageCheck },
  { id: "intel", label: "THREAT INTEL", icon: Globe },
  { id: "risk", label: "RISK EVAL", icon: Activity },
  { id: "router", label: "POLICY ROUTER", icon: GitBranch },
  { id: "bait", label: "BAIT PERSONA", icon: Bot },
];

export default function AgentPipelineStrip({
  isSending,
  turnCount,
  baitModeActive,
  hasWebIntel,
}) {
  // Determine which stage most recently ran
  const activeStageId = isSending
    ? "risk"
    : baitModeActive
    ? "bait"
    : hasWebIntel && turnCount > 0
    ? "intel"
    : turnCount > 0
    ? "router"
    : "scrub";

  return (
    <div className="w-full overflow-x-auto border-t border-[#BDBDBD] bg-[#EDEDED]">
      <div className="grid grid-cols-6 min-w-[720px] divide-x divide-[#BDBDBD]">
        {STAGES.map((stage, idx) => {
          const Icon = stage.icon;
          const isCurrent = stage.id === activeStageId;
          const isBaitInactive = stage.id === "bait" && !baitModeActive;

          return (
            <div
              key={stage.id}
              className={`px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                isCurrent
                  ? "bg-[#F7F7F7] border-t-2 border-t-[#FF6B1A]"
                  : "bg-[#EDEDED] border-t-2 border-t-transparent"
              } ${isBaitInactive ? "opacity-55" : ""}`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isCurrent ? "text-[#FF6B1A]" : "text-[#111111]"
                  }`}
                />
                <span className="font-mono-label text-[11px] font-semibold text-[#111111] truncate">
                  {stage.label}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {isCurrent && (
                  <span className="w-2 h-2 bg-[#FF6B1A] animate-pulse inline-block" />
                )}
                <span className="font-mono text-[11px] text-[#5E5E5E]">
                  0{idx + 1}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
