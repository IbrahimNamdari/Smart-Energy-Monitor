import { useMemo, useRef, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AxisControl } from "./AxisControl";
import { deviceColor, deviceLabel } from "./readings";

const hour = 3600000;
const minute = 60000;
const seconds = new Intl.DateTimeFormat("en-GB", { timeStyle: "medium" });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const empty = [];

export function EnergyChart({ records, devices = empty, detail = false, archived = false, reportDay, settings }) {
  const [emptyTime] = useState(Date.now);
  const [view, setView] = useState({});
  const drag = useRef(null);
  const series = useMemo(() => [...new Set([...devices, ...records.map(r => r.device_name)])], [devices, records]);
  const latestTime = records.length ? Date.parse(records.at(-1).timestamp + "Z") : emptyTime;
  const earliestTime = records.length ? Date.parse(records[0].timestamp + "Z") : emptyTime;
  const dayStart = reportDay ? Date.parse(reportDay + "T00:00:00+03:30") : null;
  const dayEnd = dayStart === null ? null : dayStart + 24 * hour;
  const intervals = series.map(name => (settings?.[name]?.interval_seconds ?? 60) * 1000);
  const fastest = intervals.length ? Math.min(...intervals) : minute;
  const slowest = intervals.length ? Math.max(...intervals) : minute;
  const lead = 5 * minute;
  const defaultSpan = archived || !records.length ? 24 * hour : Math.max(5 * fastest, 3 * slowest) + lead;
  const sample = archived ? reportDay : records.at(-1)?.timestamp;
  const currentView = view.sample === sample ? view : {};
  const { timeSpan, pinnedEnd, powerMax } = currentView;
  const changeView = patch => setView({ ...currentView, ...patch, sample });
  const span = timeSpan ?? defaultSpan;
  const liveEnd = latestTime + Math.min(span / 2, Math.max(lead, span / 8));
  const tickSteps = [1000, 2000, 5000, 10000, 30000, minute, 2 * minute, 5 * minute, 15 * minute, hour, 3 * hour, 24 * hour];
  const tickStep = tickSteps.find(step => step >= span / 8) ?? Math.ceil(span / (8 * 24 * hour)) * 24 * hour;
  const minEnd = archived ? dayStart + span : Math.min(earliestTime, latestTime - 24 * hour) + Math.min(span, 24 * hour);
  const maxEnd = archived ? dayEnd : Infinity;
  const end = Math.max(minEnd, Math.min(maxEnd, pinnedEnd ?? (archived ? (span === defaultSpan ? dayEnd : latestTime) : liveEnd)));
  const start = end - span;
  const analyze = detail && !archived;
  const limits = records.at(-1) ?? settings?.[series[0]];
  const high = limits?.threshold_kw;
  const low = limits?.low_kw ?? high * 0.2;
  const { points, floor, ceiling } = useMemo(() => {
    const keys = new Map(series.map((name, i) => [name, `v${i}`]));
    const byTime = new Map();
    let max = -Infinity;
    let min = Infinity;
    for (const row of records) {
      const ms = Date.parse(row.timestamp + "Z");
      if (ms < start || ms > end) continue;
      const point = byTime.get(ms) ?? { ms };
      point[keys.get(row.device_name)] = row.value;
      byTime.set(ms, point);
      max = Math.max(max, row.value);
      min = Math.min(min, row.value);
    }
    // Empty boundary points keep Recharts axes visible without inventing measurements.
    if (!byTime.has(start)) byTime.set(start, { ms: start });
    if (!byTime.has(end)) byTime.set(end, { ms: end });
    const padding = Number.isFinite(min) ? Math.max((max - min) * 0.06, 0.1) : 0;
    const peak = Math.max(0, high ?? 0, max);
    const analyzeTop = Math.ceil(peak + Math.max(2, peak * 0.1));
    return { points: [...byTime.values()].sort((a, b) => a.ms - b.ms),
      floor: !analyze && Number.isFinite(min) ? Math.max(0, Math.floor((min - padding) * 10) / 10) : 0,
      ceiling: analyze ? analyzeTop : Number.isFinite(max) ? Math.ceil((max + padding) * 10) / 10 : 5 };

  }, [records, start, end, series, analyze, high]);
  const minTop = analyze ? ceiling : floor + 0.1;
  const top = Math.max(minTop, powerMax ?? ceiling);
  const ticks = [];
  for (let ms = (dayStart ?? 0) + Math.ceil((start - (dayStart ?? 0)) / tickStep) * tickStep; ms <= end; ms += tickStep) ticks.push(ms);
  const formatTick = ms => {
    if (archived && ms === dayEnd) return "24:00";
    if (archived) return new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", ...(span <= 5 * minute ? { second: "2-digit" } : {}) });
    if (span <= 5 * minute) return seconds.format(ms);
    if (span <= 24 * hour) return clock.format(ms);
    return new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };

  return <div>
    {!archived && <div className="mb-2 flex justify-end gap-1 text-sm">
      <span className="self-center text-slate-500">Time window</span>
      {[[minute, "Live 1 min"], [10 * minute, "10 min"], [12 * hour, "12 hours"], [24 * hour, "24 hours"]].map(([width, label]) =>
        <button key={width} aria-pressed={span === width}
          className="rounded-lg px-3 py-1 text-slate-600 aria-pressed:bg-slate-100 aria-pressed:font-semibold"
          onClick={() => { changeView({ timeSpan: width, pinnedEnd: null }); }}>{label}</button>)}
    </div>}
    <div className="energy-plot relative h-80 min-w-0 cursor-grab touch-pan-y select-none active:cursor-grabbing"
      onPointerDown={e => {
        if (e.button !== 0 || e.target.closest(".axis-control")) return;
        drag.current = { x: e.clientX, end, width: Math.max(1, e.currentTarget.clientWidth - 89) };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e => {
        if (!drag.current) return;
        const offset = (drag.current.x - e.clientX) * span / drag.current.width;
        changeView({ pinnedEnd: Math.max(minEnd, Math.min(maxEnd, drag.current.end + offset)) });
      }}
      onLostPointerCapture={() => { drag.current = null; }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 18, right: 24, bottom: 6, left: 0 }}>
          <CartesianGrid stroke="#edf2f7" vertical={false} />
          <XAxis type="number" dataKey="ms" domain={[start, end]} ticks={ticks} allowDataOverflow minTickGap={20}
            tickFormatter={formatTick} />
          <YAxis type="number" width={65} domain={[floor, top]} allowDataOverflow unit=" kW" />
          <Tooltip isAnimationActive={false} labelFormatter={ms => new Date(ms).toLocaleString("en-GB")} />
          {series.map((name, i) => <Line key={name} name={deviceLabel(name)} dataKey={`v${i}`}
            type="monotone" isAnimationActive={false} connectNulls dot={{ r: 2 }}
            strokeWidth={2} stroke={deviceColor(name)} />)}
          {detail && limits && [[low, "Low Threshold", "#0369a1"], [high, "High Threshold", "#b45309"]].map(
            ([value, label, color]) => <ReferenceLine key={label} y={value} stroke={color} strokeDasharray="5 4"
              label={{ value: `${label} · ${value} kW`, fill: color, position: "insideTopRight", fontSize: 12 }} />
          )}
        </LineChart>
      </ResponsiveContainer>
      <AxisControl axis="Time" value={span} min={10000} max={archived ? defaultSpan : Math.max(7 * 24 * hour, latestTime - earliestTime)}
        onChange={timeSpan => changeView({ timeSpan })} onReset={() => {
          if (!records.length) changeView({ timeSpan: 24 * hour, pinnedEnd: null });
          else changeView({ timeSpan: Math.max(10000, latestTime - earliestTime), pinnedEnd: latestTime });
        }} />
      <AxisControl axis="Power" value={top} min={minTop} max={Math.max(ceiling * 20, powerMax ?? 0)}
        onChange={powerMax => changeView({ powerMax })} onReset={() => changeView({ powerMax: null })} />
    </div>
    {!detail && <ul aria-label="Device colors" className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm font-semibold md:text-base">
      {series.map(name => <li key={name} className="flex items-center gap-1" style={{ color: deviceColor(name) }}>
        <span className="h-2.5 w-2.5 rounded-full bg-current" />{deviceLabel(name)}
      </li>)}
    </ul>}
  </div>;
}
