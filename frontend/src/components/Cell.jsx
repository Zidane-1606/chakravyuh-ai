export default function Cell({
  children,
  className = "",
  raised = false,
  hover = false,
  flashKey = null,
}) {
  return (
    <div
      key={flashKey || undefined}
      className={`ai-panel ${hover ? "ai-panel-hover" : ""} ${
        raised ? "bg-zinc-900/95" : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}
