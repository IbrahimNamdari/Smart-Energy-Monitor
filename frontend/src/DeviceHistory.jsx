import { useEffect, useState } from "react";
import { EnergyChart } from "./EnergyChart";
import { api } from "./api";
import { deviceLabel, readingColor, warning } from "./readings";

const keyOf = (row) => `${row.timestamp}/${row.id ?? row.reading_id}`;

function CaseEditor({ row, ticket, onSaved }) {
  const [diagnosis, setDiagnosis] = useState(ticket?.diagnosis || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = ticket?.status;
  const next = current === "Reported" ? "Diagnosed" : current === "Diagnosed" ? "Stop confirmed" : "Reported";
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data } = await api.put("/technician-cases", {
        device: row.device_name, reading_id: row.id, timestamp: row.timestamp, report_id: row.report_id,
        status: next, diagnosis,
      });
      onSaved(data);
    } catch {
      setError("Could not update this case. Reopen the device and check its current status.");
    } finally {
      setBusy(false);
    }
  }
  return <form onSubmit={submit} className="space-y-3 rounded-lg bg-slate-50 p-4">
    <h3 className="font-semibold">Technician case · {row.value} {row.unit} · {new Date(row.timestamp + "Z").toLocaleString("en-GB")}</h3>
    <p role="status">{current || "Unreported"}{ticket?.diagnosis && ` · ${ticket.diagnosis}`}</p>
    {current !== "Stop confirmed" && <>
      {current === "Reported" && <label className="block">Diagnosis / cause
        <textarea required maxLength={2000} className="block w-full rounded border bg-white p-2"
          value={diagnosis} onChange={(event) => setDiagnosis(event.target.value)} /></label>}
      <button disabled={busy || (current === "Reported" && !diagnosis.trim())} className="rounded bg-slate-800 px-4 py-2 text-white disabled:opacity-50">
        {current === "Reported" ? "Save diagnosis" : current === "Diagnosed" ? "Confirm equipment stop" : "Report to technician"}
      </button>
    </>}
    {error && <p role="alert">{error}</p>}
  </form>;
}

export function DeviceHistory({ device, records, archived = false, reportDay, settings, initialRecord }) {
  const [cases, setCases] = useState([]);
  const [state, setState] = useState("loading");
  const [retry, setRetry] = useState(0);
  const [selection, setSelection] = useState(initialRecord ? keyOf(initialRecord) : "");
  const selected = records.find((row) => keyOf(row) === selection);
  useEffect(() => {
    const controller = new AbortController();
    api.get("/technician-cases", { params: { device }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) { setCases(data); setState("ready"); } })
      .catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, [device, retry]);
  const byReading = new Map(cases.map((ticket) => [keyOf(ticket), ticket]));
  const ticket = byReading.get(selection);
  const stats = archived && records.reduce((acc, row) => ({
    min: Math.min(acc.min, row.value), max: Math.max(acc.max, row.value), total: acc.total + row.value,
  }), { min: Infinity, max: -Infinity, total: 0 });
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold">{deviceLabel(device)}{reportDay && ` · ${reportDay} (Tehran)`}</h2>
      {archived && records.length > 0 && <p className="text-sm text-slate-600">
        {records.length} readings · Min {stats.min} kW · Average {(stats.total / records.length).toFixed(2)} kW · Max {stats.max} kW
      </p>}
      <EnergyChart devices={[device]} records={records} settings={settings} detail archived={archived} reportDay={reportDay} />
      {!records.length && <p>No readings yet.</p>}
      {state === "error" && <button onClick={() => setRetry(retry + 1)}>Case history unavailable. Retry</button>}
      {selected && state === "ready" && <CaseEditor key={selection} row={selected} ticket={ticket}
        onSaved={(updated) => setCases((all) => [...all.filter((item) => keyOf(item) !== keyOf(updated)), updated])} />}
      <div className="max-h-80 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-white"><tr>
            <th>Record</th><th>Time</th><th>Consumption</th><th>Technician case</th>{archived && <th>Report</th>}
          </tr></thead>
          <tbody>{records.map((row, index) => {
            const key = keyOf(row);
            const alert = warning(row, records[index - 1]);
            const item = byReading.get(key);
            return <tr key={key} className="border-t border-slate-100">
              <td>{index + 1}</td><td>{new Date(row.timestamp + "Z").toLocaleString("en-GB")}</td>
              <td><span className={readingColor(row)}>{row.value} {row.unit}</span> {alert && <strong className="text-red-700">{alert}</strong>}</td>
              <td><button className="rounded px-2 py-1 text-blue-700 hover:bg-blue-50" onClick={() => setSelection(key)}>
                {item?.status ?? "Open case"}{item?.diagnosis && ` · ${item.diagnosis}`}
              </button></td>{archived && <td>{row.report_id}</td>}
            </tr>;
          })}</tbody>
        </table>
      </div>
    </section>
  );
}
