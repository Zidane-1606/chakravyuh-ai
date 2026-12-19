import CornerBrackets from "./CornerBrackets";

export default function Cell({
  children,
  className = "",
  raised = false,
  brackets = false,
  markerCorner = null,
  flashKey = null,
}) {
  return (
    <div
      key={flashKey || undefined}
      className={`relative border border-[#BDBDBD] ${
        raised ? "bg-[#F7F7F7]" : "bg-[#EDEDED]"
      } ${flashKey ? "animate-cell-flash" : ""} ${className}`}
    >
      {brackets && <CornerBrackets markerCorner={markerCorner} />}
      {!brackets && markerCorner && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute w-2 h-2 bg-[#FF6B1A] ${
            markerCorner === "top-right"
              ? "top-1.5 right-1.5"
              : markerCorner === "top-left"
              ? "top-1.5 left-1.5"
              : markerCorner === "bottom-right"
              ? "bottom-1.5 right-1.5"
              : "bottom-1.5 left-1.5"
          }`}
        />
      )}
      {children}
    </div>
  );
}
