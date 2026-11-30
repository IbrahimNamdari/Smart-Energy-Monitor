import { useEffect, useState } from "react";
import { api } from "./api";
import { DeviceHistory } from "./DeviceHistory";
import { deviceColor, deviceLabel } from "./readings";

export function Reports({ workshopDevices }) {
  const [reports, setReports] = useState([]);
  const [choice, setChoice] = useState("");
  const [chosenReport, setChosenReport] = useState(null);
  const [history, setHistory] = useState(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [removing, setRemoving] = useState(false);
  const savedDevices = new Set(reports.map(r => r.device));
  const devices = [...new Set([
    ...workshopDevices.filter(name => savedDevices.has(name)), ...savedDevices, ...workshopDevices,
  ])];
  const device = devices.includes(choice) ? choice : devices[0];
  const available = reports.filter(r => r.device === device);
  const report = available.find(r => r.id === chosenReport) ?? available[0];
  const id = report?.id;

  useEffect(() => {
    const controller = new AbortController();
    api.get("/reports", { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) { setReports(data); setReady(true); }
    }).catch(() => { if (!controller.signal.aborted) setError("Unable to load reports."); });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    api.get(`/reports/${id}/readings`, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setHistory({ id, rows: data });
    }).catch(() => { if (!controller.signal.aborted) setError("Unable to load this report."); });
    return () => controller.abort();
  }, [id, revision]);

  async function remove(item) {
    if (!window.confirm(`Delete ${deviceLabel(device)}'s report for ${item.day}, its ${item.reading_count} readings and its technician cases?`)) return;
    setRemoving(true);
    try {
      await api.delete(`/reports/${item.id}`, { params: { created_at: item.created_at, reading_count: item.reading_count } });
      setReports(all => all.filter(r => r.id !== item.id));
      setError("");
    } catch { setError("Could not delete the report. Refresh and try again."); }
    finally { setRemoving(false); }
  }

  return <section className="space-y-4">
    <h2 className="text-lg font-semibold">Archived device history</h2>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {devices.map(name => <button key={name} aria-pressed={name === device}
        className="rounded-xl border border-slate-200 bg-white p-4 text-left text-lg font-semibold shadow-sm aria-pressed:ring-2"
        style={{ borderLeft: `4px solid ${deviceColor(name)}` }}
        onClick={() => { setChoice(name); setChosenReport(null); setError(""); }}>{deviceLabel(name)}</button>)}
    </div>
    {error && <p role="alert">{error} <button onClick={() => { setError(""); setRevision(n => n + 1); }}>Retry</button></p>}
    {!ready && !error && <p>Loading reports…</p>}
    {ready && !available.length && <p>No saved reports for this device yet.</p>}
    {id && history?.id !== id && !error && <p>Loading readings…</p>}
    {id && history?.id === id && <DeviceHistory key={id} device={device} records={history.rows} reportDay={report.day} archived />}
    {available.map(item => <div key={item.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-white p-4">
      <span className="mr-auto">Report {item.id} · {item.day} · {item.reading_count} readings</span>
      <button aria-pressed={item.id === id} className="rounded-lg border px-3 py-1 aria-pressed:bg-blue-700 aria-pressed:text-white"
        onClick={() => { setChosenReport(item.id); setError(""); }}>View report</button>
      <button disabled={removing} className="rounded px-2 py-1 text-red-700" onClick={() => remove(item)}>Delete report</button>
    </div>)}
  </section>;
}
