export default function CornerBrackets({
  size = 10,
  color = "#111111",
  markerCorner = null,
}) {
  const s = `${size}px`;
  const border = `1.5px solid ${color}`;

  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0"
        style={{ width: s, height: s, borderTop: border, borderLeft: border }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0"
        style={{ width: s, height: s, borderTop: border, borderRight: border }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0"
        style={{ width: s, height: s, borderBottom: border, borderLeft: border }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0"
        style={{ width: s, height: s, borderBottom: border, borderRight: border }}
      />
      {markerCorner && (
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
    </>
  );
}
