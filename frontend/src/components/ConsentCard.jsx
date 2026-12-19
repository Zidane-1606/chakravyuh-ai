import CornerBrackets from "./CornerBrackets";

export default function ConsentCard({
  reason,
  onApprove,
  onKeepControl,
  isSending,
}) {
  return (
    <div className="relative mx-4 mb-3 p-4 bg-[#F7F7F7] border-2 border-[#DC2626] animate-slide-in">
      <CornerBrackets color="#DC2626" size={10} />

      <div className="space-y-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 bg-[#DC2626] inline-block" />
            <span className="font-mono-label text-[12px] font-bold text-[#DC2626]">
              CONSENT GATE · USER REPLY PAUSED
            </span>
          </div>
          <h3 className="font-display text-2xl font-black tracking-tight text-[#111111] leading-none">
            THIS LOOKS LIKE A SCAM
          </h3>
          <p className="text-[14px] text-[#5E5E5E] mt-1.5 leading-snug">
            {reason ||
              "Caller violated official policy with urgent payment, link, or OTP demands. Hand off to decoy Ramesh?"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onApprove}
            disabled={isSending}
            className="px-4 py-2 bg-[#7C3AED] hover:bg-[#6D28D9] text-white border border-[#111111] shadow-[2px_2px_0_#111111] font-mono-label text-[12px] font-bold cursor-pointer disabled:opacity-40 transition-colors"
          >
            APPROVE BAIT MODE
          </button>
          <button
            type="button"
            onClick={onKeepControl}
            disabled={isSending}
            className="px-4 py-2 bg-[#EDEDED] hover:bg-[#E4E4E4] text-[#111111] border border-[#111111] font-mono-label text-[12px] font-semibold cursor-pointer disabled:opacity-40 transition-colors"
          >
            KEEP ME IN CONTROL
          </button>
        </div>
      </div>
    </div>
  );
}
