export default function SectionLabel({ children, meta }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="font-mono-label text-[12px] font-semibold text-[#111111]">
        {children}
      </span>
      {meta && (
        <span className="font-mono text-[12px] text-[#5E5E5E]">{meta}</span>
      )}
    </div>
  );
}
