const TIER_CONFIG = {
  OBSERVE: {
    color: "#16A34A",
    speech: "Watching. Nothing unusual.",
  },
  NUDGE: {
    color: "#D97706",
    speech: "Asked for a fee. Stay alert.",
  },
  INTERVENE: {
    color: "#DC2626",
    speech: "Looks like a scam. Your call.",
  },
  BAIT: {
    color: "#7C3AED",
    speech: "Decoy active. Stalling the caller.",
  },
};

export default function Mascot({ defenseTier = "OBSERVE" }) {
  const cfg = TIER_CONFIG[defenseTier] || TIER_CONFIG.OBSERVE;
  const isNudge = defenseTier === "NUDGE";
  const isIntervene = defenseTier === "INTERVENE";
  const isBait = defenseTier === "BAIT";
  const isObserve = !isNudge && !isIntervene && !isBait;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div className="relative shrink-0">
        <svg
          width="116"
          height="112"
          viewBox="0 0 116 112"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label={`Chakravyuh defense mascot in ${defenseTier} mode`}
          className="block"
        >
          <defs>
            <linearGradient id="botBody" x1="16" y1="8" x2="100" y2="88" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="65%" stopColor="#E9E9E9" />
              <stop offset="100%" stopColor="#D2D2D2" />
            </linearGradient>
            <linearGradient id="botPedestal" x1="34" y1="90" x2="82" y2="108" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#DFDFDF" />
              <stop offset="100%" stopColor="#BDBDBD" />
            </linearGradient>
            <pattern id="visorGrid" width="8" height="8" patternUnits="userSpaceOnUse">
              <path d="M 8 0 L 0 0 0 8" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="0.8" />
            </pattern>
            <filter id="visorGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="2.5" floodColor={cfg.color} floodOpacity="0.45" />
            </filter>
          </defs>

          {/* Side Ear Knobs */}
          <rect x="6" y="38" width="10" height="24" rx="2" fill="#D4D4D4" stroke="#111111" strokeWidth="1.5" />
          <rect x="100" y="38" width="10" height="24" rx="2" fill="#D4D4D4" stroke="#111111" strokeWidth="1.5" />
          <circle cx="11" cy="50" r="2.5" fill={cfg.color} style={{ transition: "fill 300ms ease" }} />
          <circle cx="105" cy="50" r="2.5" fill={cfg.color} style={{ transition: "fill 300ms ease" }} />

          {/* Antenna */}
          <line x1="58" y1="6" x2="58" y2="16" stroke="#111111" strokeWidth="2" />
          <rect x="54" y="2" width="8" height="6" rx="1" fill="#FF6B1A" stroke="#111111" strokeWidth="1.2" />

          {/* Rounded-Square 3D Robot Head */}
          <rect
            x="16"
            y="16"
            width="84"
            height="68"
            rx="12"
            fill="url(#botBody)"
            stroke="#111111"
            strokeWidth="2"
          />

          {/* Glowing Visor Frame */}
          <rect
            x="23"
            y="24"
            width="70"
            height="46"
            rx="7"
            fill="#111111"
            stroke={cfg.color}
            strokeWidth={isIntervene ? "3.5" : "3"}
            filter="url(#visorGlow)"
            className={isIntervene ? "animate-pulse" : ""}
            style={{ transition: "stroke 300ms ease" }}
          />
          <rect x="25" y="26" width="66" height="42" rx="5" fill="url(#visorGrid)" />

          {/* Eyes */}
          <g
            style={{ transition: "transform 300ms ease" }}
            transform={isNudge ? "translate(2, 1)" : "translate(0, 0)"}
          >
            {isObserve && (
              <>
                <circle cx="44" cy="47" r="6.5" fill={cfg.color} className="mascot-blink" />
                <circle cx="72" cy="47" r="6.5" fill={cfg.color} className="mascot-blink" />
                <circle cx="42" cy="45" r="2" fill="#FFFFFF" />
                <circle cx="70" cy="45" r="2" fill="#FFFFFF" />
              </>
            )}

            {isNudge && (
              <>
                <rect x="37" y="44" width="13" height="6" rx="2" fill={cfg.color} />
                <rect x="65" y="44" width="13" height="6" rx="2" fill={cfg.color} />
              </>
            )}

            {isIntervene && (
              <>
                <circle cx="44" cy="47" r="8" fill={cfg.color} />
                <circle cx="72" cy="47" r="8" fill={cfg.color} />
                <circle cx="44" cy="47" r="3" fill="#FFFFFF" />
                <circle cx="72" cy="47" r="3" fill="#FFFFFF" />
              </>
            )}

            {isBait && (
              <>
                {/* Decoy Mask / Glasses Overlay */}
                <rect x="34" y="40" width="19" height="13" rx="2" fill="#1E1B4B" stroke="#C4B5FD" strokeWidth="1.6" />
                <rect x="63" y="40" width="19" height="13" rx="2" fill="#1E1B4B" stroke="#C4B5FD" strokeWidth="1.6" />
                <line x1="53" y1="46" x2="63" y2="46" stroke="#C4B5FD" strokeWidth="1.8" />
                <circle cx="43.5" cy="46.5" r="3" fill={cfg.color} />
                <circle cx="72.5" cy="46.5" r="3" fill={cfg.color} />
              </>
            )}
          </g>

          {/* Intervene Shield Badge */}
          {isIntervene && (
            <g transform="translate(82, 6)">
              <path
                d="M12 0L22 4V11C22 17.5 17.5 22.5 12 24C6.5 22.5 2 17.5 2 11V4L12 0Z"
                fill="#DC2626"
                stroke="#111111"
                strokeWidth="1.5"
              />
              <path d="M12 7V13M12 16V17" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="square" />
            </g>
          )}

          {/* Neck + Pedestal Block */}
          <rect x="49" y="84" width="18" height="6" fill="#BDBDBD" stroke="#111111" strokeWidth="1.5" />
          <rect
            x="32"
            y="90"
            width="52"
            height="16"
            rx="2"
            fill="url(#botPedestal)"
            stroke="#111111"
            strokeWidth="1.8"
          />
          <rect x="38" y="95" width="8" height="5" fill={cfg.color} style={{ transition: "fill 300ms ease" }} />
          <line x1="52" y1="97.5" x2="76" y2="97.5" stroke="#111111" strokeWidth="1.5" />
        </svg>
      </div>

      {/* Speech Label */}
      <div className="bg-[#F7F7F7] border border-[#111111] px-3 py-2 max-w-[230px]">
        <div className="flex items-center gap-1.5 mb-1">
          <span
            className="w-2 h-2 inline-block shrink-0"
            style={{ backgroundColor: cfg.color, transition: "background-color 300ms ease" }}
          />
          <span className="font-mono-label text-[11px] text-[#5E5E5E] font-semibold">
            AGENT STATUS
          </span>
        </div>
        <p className="font-mono text-[12px] text-[#111111] leading-snug font-medium">
          {cfg.speech}
        </p>
      </div>
    </div>
  );
}
