import { useEffect, useRef, useState } from "react";

const TIER_GLOW = {
  OBSERVE: { hex: "#06B6D4", rgb: "6, 182, 212", label: "Monitoring nominal" },
  NUDGE: { hex: "#22D3EE", rgb: "34, 211, 238", label: "Anomalous cue detected" },
  INTERVENE: { hex: "#F59E0B", rgb: "245, 158, 11", label: "High-risk threat gated" },
  BAIT: { hex: "#EF4444", rgb: "239, 68, 68", label: "Decoy persona engaged" },
};

// Normalized [-1..1] anatomical 3D facial wireframe landmarks (x, y, z, group)
const BASE_NODES = [
  // Crown & Forehead
  [0, -0.82, 0.15],
  [-0.24, -0.78, 0.12], [0.24, -0.78, 0.12],
  [-0.46, -0.66, 0.04], [0.46, -0.66, 0.04],
  [-0.60, -0.45, -0.08], [0.60, -0.45, -0.08],
  [0, -0.58, 0.28],
  [-0.25, -0.54, 0.25], [0.25, -0.54, 0.25],
  [-0.45, -0.44, 0.15], [0.45, -0.44, 0.15],

  // Brow ridge & Glabella
  [0, -0.34, 0.36],
  [-0.16, -0.36, 0.34], [0.16, -0.36, 0.34],
  [-0.36, -0.34, 0.28], [0.36, -0.34, 0.28],
  [-0.52, -0.26, 0.12], [0.52, -0.26, 0.12],

  // Eye sockets & irises
  [-0.28, -0.22, 0.31], [0.28, -0.22, 0.31],
  [-0.18, -0.21, 0.32], [0.18, -0.21, 0.32],
  [-0.38, -0.20, 0.26], [0.38, -0.20, 0.26],
  [-0.28, -0.15, 0.31], [0.28, -0.15, 0.31],

  // Nose bridge & tip
  [0, -0.18, 0.42],
  [0, -0.02, 0.50],
  [0, 0.11, 0.55],
  [-0.10, 0.13, 0.42], [0.10, 0.13, 0.42],

  // Cheekbones & temples
  [-0.58, -0.10, -0.06], [0.58, -0.10, -0.06],
  [-0.44, 0.02, 0.26], [0.44, 0.02, 0.26],
  [-0.28, 0.06, 0.35], [0.28, 0.06, 0.35],
  [-0.56, 0.16, 0.02], [0.56, 0.16, 0.02],

  // Lips & philtrum
  [0, 0.22, 0.45],
  [0, 0.30, 0.47],
  [-0.17, 0.32, 0.38], [0.17, 0.32, 0.38],
  [0, 0.37, 0.44],
  [0, 0.44, 0.42],

  // Jawline & chin
  [-0.48, 0.38, 0.06], [0.48, 0.38, 0.06],
  [-0.34, 0.58, 0.16], [0.34, 0.58, 0.16],
  [-0.18, 0.72, 0.28], [0.18, 0.72, 0.28],
  [0, 0.77, 0.34],

  // Neck neural collar
  [-0.26, 0.88, 0.02], [0.26, 0.88, 0.02],
  [0, 0.94, 0.12],
];

// Build wireframe edges between anatomically close nodes
const EDGES = [];
for (let i = 0; i < BASE_NODES.length; i += 1) {
  for (let j = i + 1; j < BASE_NODES.length; j += 1) {
    const dx = BASE_NODES[i][0] - BASE_NODES[j][0];
    const dy = BASE_NODES[i][1] - BASE_NODES[j][1];
    const dz = BASE_NODES[i][2] - BASE_NODES[j][2];
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < 0.34) {
      EDGES.push([i, j]);
    }
  }
}

// Deterministic ambient halo particles
const HALO_PARTICLES = Array.from({ length: 34 }, (_, idx) => {
  const angle = (idx / 34) * Math.PI * 2;
  const radius = 0.78 + ((idx * 17) % 10) * 0.032;
  return {
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * (radius * 1.05),
    z: (((idx * 13) % 10) - 5) * 0.06,
    phase: idx * 0.65,
    size: idx % 3 === 0 ? 2.1 : 1.3,
  };
});

export default function NeuralFace({
  defenseTier = "OBSERVE",
  size = "hero",
  isProcessing = false,
}) {
  const canvasRef = useRef(null);
  const tierRef = useRef(defenseTier);
  const procRef = useRef(isProcessing);
  const [reducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)
  );

  useEffect(() => {
    tierRef.current = defenseTier;
    procRef.current = isProcessing;
  }, [defenseTier, isProcessing]);

  const dim = size === "compact" ? 84 : 280;
  const glow = TIER_GLOW[defenseTier] || TIER_GLOW.OBSERVE;

  useEffect(() => {
    if (reducedMotion) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = dim * dpr;
    canvas.height = dim * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    const start = performance.now();

    const render = (now) => {
      const t = (now - start) * 0.001;
      const activeGlow = TIER_GLOW[tierRef.current] || TIER_GLOW.OBSERVE;
      const speed = procRef.current ? 1.5 : 0.7;

      ctx.clearRect(0, 0, dim, dim);

      const cx = dim / 2;
      const cy = dim / 2;
      const scale = dim * 0.41;
      const rotY = Math.sin(t * 0.45 * speed) * 0.22;
      const rotX = Math.cos(t * 0.35 * speed) * 0.07;

      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const project = (x, y, z) => {
        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;
        const persp = 2.4 / (2.4 - z2);
        return {
          px: cx + x1 * scale * persp,
          py: cy + y2 * scale * persp,
          depth: z2,
        };
      };

      const projected = BASE_NODES.map((n, idx) => {
        const drift = Math.sin(t * 1.1 + idx * 0.4) * 0.008;
        return project(n[0] + drift, n[1], n[2]);
      });

      // Neural wireframe edges
      ctx.lineWidth = size === "compact" ? 0.65 : 0.85;
      for (let k = 0; k < EDGES.length; k += 1) {
        const [a, b] = EDGES[k];
        const p1 = projected[a];
        const p2 = projected[b];
        const alpha = Math.max(0.08, Math.min(0.42, 0.24 + (p1.depth + p2.depth) * 0.16));
        ctx.strokeStyle = `rgba(34, 211, 238, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(p1.px, p1.py);
        ctx.lineTo(p2.px, p2.py);
        ctx.stroke();
      }

      // Facial landmark particles
      for (let i = 0; i < projected.length; i += 1) {
        const p = projected[i];
        const isEye = i >= 19 && i <= 26;
        const r = isEye
          ? (size === "compact" ? 1.9 : 2.6)
          : (size === "compact" ? 1.3 : 1.9) + Math.max(0, p.depth * 0.7);
        ctx.fillStyle = isEye ? activeGlow.hex : i % 3 === 0 ? "#F4F4F5" : "#22D3EE";
        ctx.beginPath();
        ctx.arc(p.px, p.py, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ambient halo particles & faint links
      for (let h = 0; h < HALO_PARTICLES.length; h += 1) {
        const hp = HALO_PARTICLES[h];
        const fx = hp.x + Math.sin(t * 0.6 + hp.phase) * 0.04;
        const fy = hp.y + Math.cos(t * 0.5 + hp.phase) * 0.04;
        const proj = project(fx, fy, hp.z);
        ctx.fillStyle =
          h % 4 === 0
            ? `rgba(${activeGlow.rgb}, 0.55)`
            : "rgba(34, 211, 238, 0.35)";
        ctx.beginPath();
        ctx.arc(proj.px, proj.py, hp.size * (size === "compact" ? 0.75 : 1), 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [dim, reducedMotion, size]);

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      {/* Soft radial blue/tier illumination */}
      <div
        aria-hidden="true"
        className="absolute rounded-full pointer-events-none"
        style={{
          width: `${dim * 0.92}px`,
          height: `${dim * 0.92}px`,
          background: `radial-gradient(circle, rgba(${glow.rgb}, 0.20) 0%, rgba(9, 9, 11, 0) 70%)`,
          transition: "background 300ms ease",
        }}
      />

      {reducedMotion ? (
        <svg
          width={dim}
          height={dim}
          viewBox="0 0 220 220"
          fill="none"
          aria-label={`Chakravyuh neural defense face (${defenseTier})`}
        >
          <polygon
            points="110,24 156,42 174,90 162,150 110,190 58,150 46,90 64,42"
            stroke="#22D3EE"
            strokeOpacity="0.45"
            strokeWidth="1"
          />
          <polyline points="64,42 110,68 156,42" stroke="#22D3EE" strokeOpacity="0.35" strokeWidth="0.9" />
          <polyline points="46,90 110,115 174,90" stroke="#22D3EE" strokeOpacity="0.35" strokeWidth="0.9" />
          <line x1="110" y1="24" x2="110" y2="190" stroke="#22D3EE" strokeOpacity="0.3" strokeWidth="0.9" />
          <circle cx="84" cy="90" r="3.5" fill={glow.hex} />
          <circle cx="136" cy="90" r="3.5" fill={glow.hex} />
        </svg>
      ) : (
        <canvas
          ref={canvasRef}
          style={{ width: `${dim}px`, height: `${dim}px` }}
          aria-label={`Chakravyuh neural defense face (${defenseTier})`}
        />
      )}

      {size === "hero" && (
        <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-900 border border-zinc-800">
          <span
            className="w-2 h-2 rounded-full animate-pulse"
            style={{ backgroundColor: glow.hex }}
          />
          <span className="text-xs text-zinc-200">
            {glow.label}
          </span>
        </div>
      )}
    </div>
  );
}
