import { DeviceSettings } from "./DeviceSettings";
import { deviceColor, deviceLabel, readingColor, warning } from "./readings";
import { useMemo, useState } from "react";
import { DeviceHistory } from "./DeviceHistory";
import { EnergyChart } from "./EnergyChart";
import { LiveControls } from "./LiveControls";
import { Reports } from "./Reports";
import { useEnergyHistory } from "./useEnergyHistory";

const panel = "rounded-2xl border border-slate-200 bg-white p-6 shadow-sm";

function App() {
  const [tab, setTab] = useState("Live");
  const [selected, setSelected] = useState("");
  const [entry, setEntry] = useState(null);
  const [revision, setRevision] = useState(0);
  const [managing, setManaging] = useState("");
  const { records, status, settings } = useEnergyHistory(revision);
  const workshopDevices = useMemo(() => Object.keys(settings), [settings]);
  const histories = useMemo(() => {
    const groups = new Map(workshopDevices.map((name) => [name, []]));
    for (const row of records) {
      if (!groups.has(row.device_name)) groups.set(row.device_name, []);
      groups.get(row.device_name).push(row);
    }
    return groups;
  }, [records, workshopDevices]);
  const detail = histories.get(selected);

  return (
    <div className="min-h-screen bg-slate-50 p-4 font-sans text-slate-900 md:p-8">
      <header className="mx-auto mb-8 max-w-7xl">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          Smart <span className="text-blue-600">Energy</span> Monitor
        </h1>
      </header>
      <main className="mx-auto max-w-7xl space-y-6">
        {managing && settings[managing] && <DeviceSettings device={managing} settings={settings[managing]}
          onClose={() => setManaging("")} onSaved={() => { setManaging(""); setRevision(n => n + 1); }} />}
        <nav className="inline-flex gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm" aria-label="Dashboard views">
          {["Live", "Reports"].map((name) => <button key={name} aria-pressed={tab === name}
            className={`rounded-lg px-5 py-2 text-sm font-semibold ${tab === name ? "bg-blue-700 text-white" : "text-slate-700"}`}
            onClick={() => { setTab(name); setSelected(""); }}>{name}</button>)}
        </nav>
        <div hidden={tab !== "Live"}>
          <LiveControls
            records={records} onChange={() => setRevision((n) => n + 1)} />
        </div>
        {tab === "Reports" ? <Reports workshopDevices={workshopDevices} /> : <>
          {status === "error" && <p role="status">Unable to load readings. Retrying automatically.</p>}
          {detail ? <>
            <DeviceHistory device={selected} records={detail} settings={settings} initialRecord={entry} />
          </> : <>
            <section className={panel}>
              <h2 className="mb-4 text-lg font-semibold">Consumption Overview</h2>
              {status === "loading" && <p role="status">Loading readings…</p>}
              {status === "ready" && !records.length && <p>No readings yet.</p>}
              <EnergyChart records={records} devices={workshopDevices} settings={settings} />
            </section>
            <section className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {[...histories].map(([name, history]) => {
                const latest = history.at(-1);
                const alert = warning(latest, history.at(-2));
                return <article key={name} className={panel}>
                  <div className="grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                    <h3 title={deviceLabel(name)} className="line-clamp-2 break-words text-lg leading-6 font-semibold tracking-tight text-slate-800">{deviceLabel(name)}</h3>
                    <div className="flex items-center gap-2">
                      <button className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm font-semibold text-slate-600"
                        aria-label={`Manage ${deviceLabel(name)}`} disabled={!settings[name]} onClick={() => setManaging(name)}>Manage</button>
                      <button className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                        aria-label={`Analyze ${deviceLabel(name)}`} onClick={() => { setEntry(null); setSelected(name); }}>Analyze</button>
                      <span className="rounded-lg p-2" style={{ color: deviceColor(name), backgroundColor: deviceColor(name) + "16" }}>
                        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
                          <path d="M13 2 3 14h8l-1 8 11-13h-9l1-7Z" />
                        </svg>
                      </span>
                    </div>
                  </div>
                  <p className={`my-3 text-3xl font-bold tabular-nums ${readingColor(latest)}`}>{latest?.value ?? "—"} <small className="text-sm text-slate-500">kW</small></p>
                  {alert && <p role="status" className="mb-2 rounded bg-red-100 p-2 font-semibold text-red-800">{alert}</p>}
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Recent Activity</h4>
                  <ol className="max-h-40 overflow-auto text-sm">
                    {history.slice().reverse().map((row, i) => <li key={row.id}>
                      <button className={`flex w-full justify-between rounded-lg px-2 py-2 text-left hover:bg-slate-50 ${i === 0 ? "bg-slate-50 font-semibold" : "text-slate-500"}`}
                        onClick={() => { setEntry(row); setSelected(name); }}>
                        <span>{history.length - i} · {new Date(row.timestamp + "Z").toLocaleTimeString("en-GB")}</span>
                        <span className={readingColor(row)}>{row.value} {row.unit}</span>
                      </button>
                    </li>)}
                  </ol>
                </article>;
              })}
            </section>
          </>}
        </>}
      </main>
    </div>
  );
}

export default App;
