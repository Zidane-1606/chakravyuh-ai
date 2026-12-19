import { ShieldAlert } from "lucide-react";
import SectionLabel from "./SectionLabel";

export default function ConsentCard({
  reason,
  onApprove,
  onKeepControl,
  isSending,
}) {
  return (
    <div className="mx-4 mb-3 p-4 rounded-xl bg-zinc-900 border border-amber-500/45 animate-fade-slide">
      <div className="space-y-3">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            <SectionLabel label="Consent gate — user reply paused" />
          </div>
          <h3 className="font-display text-base font-semibold text-zinc-100 leading-snug">
            Suspicious pattern detected — explicit consent required
          </h3>
          <p className="text-[13px] text-zinc-300 mt-1 leading-relaxed">
            {reason ||
              "Caller violated official policy with urgent payment, link, or OTP demands. Hand off to decoy Ramesh?"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onApprove}
            disabled={isSending}
            className="px-4 py-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-zinc-100 border border-red-500/60 text-xs font-semibold cursor-pointer disabled:opacity-40 transition-colors"
          >
            Approve bait mode
          </button>
          <button
            type="button"
            onClick={onKeepControl}
            disabled={isSending}
            className="px-4 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-zinc-100 border border-zinc-700 text-xs font-medium cursor-pointer disabled:opacity-40 transition-colors"
          >
            Keep me in control
          </button>
        </div>
      </div>
    </div>
  );
}
