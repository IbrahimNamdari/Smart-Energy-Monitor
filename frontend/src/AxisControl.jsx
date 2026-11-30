import { useRef } from "react";

export function AxisControl({ axis, value, min, max, onChange, onReset }) {
  const drag = useRef(null);
  const horizontal = axis === "Time";
  const clamp = (n) => Math.max(min, Math.min(max, n));
  const position = (e) => horizontal ? e.clientX : e.clientY;
  const hint = `${axis} scale: drag to zoom, double-click to reset`;
  return <div role="slider" tabIndex={0} aria-label={hint} title={hint}
    aria-orientation={horizontal ? "horizontal" : "vertical"}
    aria-valuenow={value} aria-valuemin={min} aria-valuemax={max}
    aria-valuetext={horizontal ? `${Math.round(value / 1000)} seconds` : `${value.toFixed(1)} kilowatts`}
    className={`axis-control absolute touch-none select-none ${horizontal
      ? "bottom-0 left-[65px] right-6 h-9 cursor-ew-resize"
      : "bottom-9 left-0 top-4 w-[65px] cursor-ns-resize"}`}
    onPointerDown={e => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { origin: position(e), value };
    }}
    onPointerMove={e => {
      if (drag.current) onChange(clamp(drag.current.value * Math.exp((drag.current.origin - position(e)) / 160)));
    }}
    onLostPointerCapture={() => { drag.current = null; }}
    onDoubleClick={onReset}
    onKeyDown={e => {
      if (["Home", "Enter"].includes(e.key)) { e.preventDefault(); onReset(); }
      if (["ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        onChange(clamp(value * (["ArrowRight", "ArrowUp"].includes(e.key) ? 0.8 : 1.25)));
      }
    }} />;
}
