const ZONES = [
  { label: "Observe", tier: "OBSERVE", min: 0, max: 29, color: "#06B6D4" },
  { label: "Nudge", tier: "NUDGE", min: 30, max: 59, color: "#22D3EE" },
  { label: "Intervene", tier: "INTERVENE", min: 60, max: 84, color: "#F59E0B" },
  { label: "Bait", tier: "BAIT", min: 85, max: 100, color: "#EF4444" },
];

export default function RiskGauge({ score = 10, defenseTier = "OBSERVE" }) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-4 gap-2">
        {ZONES.map((z) => {
          const isReached = clamped >= z.min;
          const isActive =
            defenseTier === z.tier ||
            (clamped >= z.min && clamped <= z.max);
          const span = z.max - z.min + 1;
          const fillPct =
            clamped <= z.min
              ? 0
              : clamped >= z.max
              ? 100
              : Math.round(((clamped - z.min) / span) * 100);

          return (
            <div key={z.tier} className="space-y-1.5">
              <div className="h-2 rounded-full bg-zinc-950 border border-zinc-800 relative overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${isReached ? Math.max(16, fillPct) : 0}%`,
                    backgroundColor: z.color,
                    transition: "width 240ms ease-out",
                  }}
                />
              </div>
              <div
                className={`text-xs leading-tight ${
                  isActive ? "font-semibold" : "text-zinc-400"
                }`}
                style={isActive ? { color: z.color } : undefined}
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
