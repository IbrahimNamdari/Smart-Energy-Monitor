import { useEffect, useRef, useState } from "react";
import { api } from "./api";

const button = "rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";

export function LiveControls({ records, onChange }) {
  const running = useRef(false);
  const timer = useRef();
  const mounted = useRef(false);
  const [active, setActive] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      running.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  function stop() {
    running.current = false;
    clearTimeout(timer.current);
    setActive(false);
  }

  async function sample() {
    setPending(true);
    try {
      const { data } = await api.post("/simulation");
      if (mounted.current && data.saved) onChange();
      if (running.current) timer.current = setTimeout(sample, Math.min(5000, data.next_ms));
    } catch {
      if (mounted.current) {
        stop();
        setMessage("Simulation interrupted. Check the API connection.");
      }
    } finally {
      if (mounted.current) setPending(false);
    }
  }

  async function archive() {
    setPending(true);
    try {
      const { data } = await api.post("/reports");
      setMessage(`Archived ${data.reading_count} readings across ${data.reports_updated} daily reports.`);
      onChange();
    } catch {
      setMessage("Unable to archive readings. Refresh and try again.");
    } finally {
      setPending(false);
    }
  }

  return <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
    {active ? <button className={button} onClick={stop}>Stop Simulation</button> :
      <button className={button} disabled={pending} onClick={() => {
        running.current = true; setActive(true); setMessage(""); sample();
      }}>Start Simulation</button>}
    <button className={button} onClick={archive} disabled={active || pending || !records.length}>Save Report &amp; Reset</button>
    <span role="status">{active ? "Simulation running" : message}</span>
  </section>;
}
