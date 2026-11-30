import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { deviceLabel } from "./readings";

const limits = [
  ["low_kw", "Low consumption"],
  ["warning_kw", "Amber warning"],
  ["threshold_kw", "High consumption / peak"],
  ["delta_kw", "Significant change"],
];

export function DeviceSettings({ device, settings, onClose, onSaved }) {
  const dialog = useRef(null);
  const [form, setForm] = useState(settings);
  const [unit, setUnit] = useState("kW");
  const [minutes, setMinutes] = useState(settings.interval_seconds % 60 === 0);
  const [duration, setDuration] = useState(minutes ? settings.interval_seconds / 60 : settings.interval_seconds);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  function changeUnit(next) {
    const factor = next === "W" ? 1000 : 0.001;
    const converted = { ...form };
    for (const [key] of limits) {
      if (converted[key] !== "") converted[key] = Number((converted[key] * factor).toPrecision(12));
    }
    setForm(converted);
    setUnit(next);
  }

  async function save(event) {
    event.preventDefault();
    const seconds = Math.round(Number(duration) * (minutes ? 60 : 1));
    if (seconds < 10 || seconds > 86400 || seconds % (seconds <= 60 ? 5 : 20)) {
      setError("Use 10–60 seconds in steps of 5, then steps of 20 seconds.");
      return;
    }
    const values = { interval_seconds: seconds };
    for (const [key] of limits) values[key] = Number(form[key]) / (unit === "W" ? 1000 : 1);
    if (!(values.low_kw < values.warning_kw && values.warning_kw < values.threshold_kw && values.delta_kw > 0)) {
      setError("Use increasing low, amber and peak limits, and a positive change threshold.");
      return;
    }
    setBusy(true);
    try {
      await api.put("/device-settings", values, { params: { device } });
      onSaved();
    } catch {
      setBusy(false);
      setError("Settings could not be saved. Check the values and try again.");
    }
  }

  const input = "mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2";
  return <dialog ref={dialog} aria-labelledby="settings-title" onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}
    className="fixed inset-0 m-auto w-96 max-w-[95vw] rounded-2xl p-6 shadow-xl backdrop:bg-slate-900/30">
    <form onSubmit={save} className="space-y-3">
      <h2 id="settings-title" className="text-lg font-semibold">Manage {deviceLabel(device)}</h2>
      <label className="block">Power unit<select className={input} value={unit} onChange={e => changeUnit(e.target.value)}>
        <option>kW</option><option>W</option></select></label>
      {limits.map(([key, label]) => <label key={key} className="block">{label} ({unit})
        <input required className={input} type="number" min="0" step="any" value={form[key]}
          onChange={e => setForm({ ...form, [key]: e.target.value })} /></label>)}
      <label className="block">Time unit<select className={input} value={minutes ? "Minutes" : "Seconds"}
        onChange={e => {
          const next = e.target.value === "Minutes";
          setDuration(duration === "" ? "" : next ? Number(duration) / 60 : Math.round(Number(duration) * 60));
          setMinutes(next);
        }}><option>Minutes</option><option>Seconds</option></select></label>
      <label className="block">Reporting interval ({minutes ? "minutes" : "seconds"})
        <input required className={input} type="number" min={minutes ? 10 / 60 : 10} max={minutes ? 1440 : 86400}
          step="any" value={duration} onChange={e => setDuration(e.target.value)} /></label>
      {!minutes && <div className="flex gap-2">
        {[-1, 1].map(direction => <button key={direction} type="button" className="rounded border px-3"
          aria-label={direction < 0 ? "Decrease seconds" : "Increase seconds"}
          onClick={() => {
            const n = Number(duration);
            const step = n < 60 || (n === 60 && direction < 0) ? 5 : 20;
            setDuration(Math.min(86400, Math.max(10, (direction > 0 ? Math.floor(n / step) + 1 : Math.ceil(n / step) - 1) * step)));
          }}>{direction < 0 ? "−" : "+"}</button>)}
      </div>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={onClose} className="rounded-lg border px-3 py-2">Cancel</button>
        <button disabled={busy} className="rounded-lg bg-slate-800 px-3 py-2 text-white">Save settings</button>
      </div>
    </form>
  </dialog>;
}
