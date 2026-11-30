import { useEffect, useState } from "react";
import { api } from "./api";

export function useEnergyHistory(revision) {
  const [settings, setSettings] = useState({});
  const [records, setRecords] = useState([]);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    const controller = new AbortController();
    let timer;

    async function refresh() {
      try {
        const options = { signal: controller.signal };
        const [history, config] = await Promise.all([
          api.get("/energy-history", options), api.get("/device-settings", options),
        ]);
        if (controller.signal.aborted) return;
        setRecords(history.data);
        setSettings(config.data);
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 5000);
      }
    }

    refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [revision]);

  return { records, status, settings };
}
