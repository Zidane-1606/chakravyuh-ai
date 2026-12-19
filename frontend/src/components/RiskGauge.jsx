const ZONES = [
  { label: "OBSERVE", min: 0, max: 29, color: "#16A34A" },
  { label: "NUDGE", min: 30, max: 59, color: "#D97706" },
  { label: "INTERVENE", min: 60, max: 84, color: "#DC2626" },
  { label: "BAIT", min: 85, max: 100, color: "#7C3AED" },
];

export default function RiskGauge({ score = 10, defenseTier = "OBSERVE" }) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-4 gap-1">
        {ZONES.map((z) => {
          const isReached = clamped >= z.min;
          const isActive =
            (defenseTier === z.label) ||
            (clamped >= z.min && clamped <= z.max);
          const span = z.max - z.min + 1;
          const fillPct =
            clamped <= z.min
              ? 0
              : clamped >= z.max
              ? 100
              : Math.round(((clamped - z.min) / span) * 100);

          return (
            <div key={z.label} className="space-y-1">
              <div className="h-3 bg-[#E4E4E4] border border-[#111111] relative overflow-hidden">
                <div
                  className="h-full"
                  style={{
                    width: `${isReached ? Math.max(15, fillPct) : 0}%`,
                    backgroundColor: z.color,
                    transition: "width 220ms ease-out",
                  }}
                />
              </div>
              <div
                className={`font-mono-label text-[11px] truncate ${
                  isActive ? "text-[#111111] font-bold" : "text-[#5E5E5E]"
                }`}
              >
                {z.label}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
