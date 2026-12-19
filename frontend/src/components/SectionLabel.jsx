export default function SectionLabel({ label, children, meta }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-zinc-300">
        {label || children}
      </span>
      {meta && (
        <span className="font-mono text-xs text-zinc-400">{meta}</span>
      )}
    </div>
  );
}
