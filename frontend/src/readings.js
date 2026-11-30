const palette = {
  "Hydraulic Lift #1": "#3b82f6",
  "CNC Milling Center": "#10b981",
  "Air Compressor": "#f59e0b",
  "Paint Booth Exhaust": "#8b5cf6",
  "Welding Station": "#ef4444",
  "Dust Collector": "#0891b2",
  Television: "#f59e0b",
  Refrigerator: "#10b981",
  "Washing Machine": "#3b82f6",
  mobile: "#ef4444",
};

export const deviceColor = (name) => Object.hasOwn(palette, name) ? palette[name] : "#64748b";
export const deviceLabel = (name) => name === "Hydraulic Lift #1" ? "Hydraulic Lift 1" : name;

export function warning(row, previous) {
  if (!row || row.unit !== "kW") return "";
  if (row.value > row.threshold_kw) return "High consumption";
  if (row.value < (row.low_kw ?? row.threshold_kw * 0.2)) return "Low consumption";
  if (previous && previous.report_id === row.report_id && Math.abs(row.value - previous.value) >= row.delta_kw)
    return "Significant load change";
  return "";
}

export function readingColor(row) {
  if (!row || row.unit !== "kW") return "text-slate-700";
  if (row.value > row.threshold_kw) return "text-red-700";
  if (row.value < (row.low_kw ?? row.threshold_kw * 0.2)) return "text-violet-700";
  if (row.value >= (row.warning_kw ?? row.threshold_kw * 0.9)) return "text-amber-700";
  return "text-emerald-700";
}
