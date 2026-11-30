# Smart Energy Monitor

A workshop dashboard for tracking electrical demand in kilowatts. Follow six simulated machines, investigate a change in load, record a technician’s diagnosis and review the readings in a daily device report.

## Origin & evolution

The first idea was to measure individual household loads such as a refrigerator, air conditioner, lights and plug-connected appliances. After a few weeks, once the duty cycles and the largest consumers were familiar, checking each appliance every day offered less practical value. Household fuses and circuit breakers already provide overcurrent protection, with fast operation for sufficiently large faults and a trip time that depends on the magnitude and duration of an overload.

In a workshop, the same measurements raise different questions. Is a compressor drawing more power than it did on the previous cycle? Did a CNC mill’s load jump when a new cut began? A reading alone cannot identify the cause, but a trend can prompt an inspection before wear or a process fault leads to expensive damage or downtime. That is why the project grew from an appliance dashboard into a tool for following a reading through investigation, diagnosis and shift review.

## How it works

The React frontend runs with Vite and draws time series with Recharts. It polls the FastAPI backend for live history and device settings. SQLAlchemy stores readings, settings, technician cases and daily reports in SQLite. On startup, an installation with no live readings or reports receives six example readings per workshop device. The demo uses simulated and stored measurements. An external client can also submit a reading through the API.

### Default workshop profiles

All values below are in **kW**. The typical range drives the simulator. The remaining columns control how readings are interpreted and can be changed in **Manage**.

| Device | Typical simulated range | Low | Amber | High | Significant change |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hydraulic Lift 1 | 1.6–3.5 | 0.7 | 3.6 | 4 | 1.5 |
| CNC Milling Center | 8–15 | 4 | 16.2 | 18 | 5 |
| Air Compressor | 6–10 | 3 | 10.8 | 12 | 3 |
| Paint Booth Exhaust | 3.4–5 | 2 | 5.4 | 6 | 1.3 |
| Welding Station | 4–8 | 1.5 | 9 | 10 | 3 |
| Dust Collector | 2.4–4 | 1.2 | 4.5 | 5 | 1.4 |

A value below Low is violet. Amber starts at the configured warning level and red starts **above** High. Other normal readings are green. An absolute change at least as large as the configured delta can flag a jump or drop between consecutive readings of the same device. Low and high alerts take priority. These are configurable demo settings, not equipment protection ratings.

## Demo & walkthrough

### 1. Follow the workshop in Live

Click **Start Simulation**. While the dashboard is open, it asks the API to sample devices that are due. Each defaults to one reading per minute, with random fluctuations and occasional peaks or dips. **Stop Simulation** ends the request loop and retains the readings. The chart’s time-window buttons change the visible history independently of the sampling interval.

![Live power chart, simulation controls and workshop device cards](docs/0-LiveMonitoring.PNG)

### 2. Tune one device in Manage

Click **Manage** beside a device. Enter low, amber and high limits in increasing order and set the significant-change threshold. Choose W or kW for entry. The backend stores limits in kW. Enter the reporting interval in seconds or minutes, from 10 seconds to 24 hours. Valid intervals increase in 5-second steps up to 60 seconds and 20-second steps thereafter.

![Device settings for units, power thresholds and reporting interval](docs/1-ManageDevice.PNG)

### 3. Analyze a reading and follow up

Click **Analyze** for a device, or click a recent activity entry to inspect that reading. The live device chart starts at zero and leaves room above the higher of the configured high threshold and the visible peak. Drag the plot to pan or drag an axis to zoom.

In the table, choose **Open case**, then **Report to technician** to save a case as *Reported*. Enter a cause and click **Save diagnosis** to mark it *Diagnosed*. **Confirm equipment stop** records *Stop confirmed*. These actions document human follow-up in SQLite and do not send a notification or operate machinery.

![Individual machine chart with threshold lines and reading-level case actions](docs/2-MonitorOneDevice.PNG)

### 4. Save the shift and review Reports

Stop the simulation and click **Save Report & Reset**. The backend archives all live readings and clears the live log in one transaction. Each reading belongs to its device and its measurement date in workshop time (UTC+03:30). Saving twice on the same day appends to the same device report. A shift that crosses midnight contributes to two dates.

**Reports** opens the first available device’s latest report. Select a device and use **View report** to switch dates. The daily view includes a chart, numbered readings, count, minimum, average, maximum and technician cases. **Delete report** asks for confirmation before removing that report and its associated cases.

![Device report archive with daily history, statistics and saved report controls](docs/3-ReportsArchive.PNG)

## Run locally

Use Python 3.10+ and Node.js 22.12+ with npm. Run the following in two PowerShell terminals, both starting at the repository root.

**Terminal 1 — FastAPI**

```powershell
cd backend
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

On macOS or Linux, use `python3 -m venv venv` and `./venv/bin/python` for the two remaining commands. The database defaults to `backend/energy.db`. Set `ENERGY_DB_PATH` before starting the server to choose another file. Verify startup at the [API root](http://127.0.0.1:8000/) or explore the [interactive API docs](http://127.0.0.1:8000/docs).

**Terminal 2 — React dashboard**

```powershell
cd frontend
npm ci
npm run dev
```

Open the local address printed by Vite, usually [localhost:5173](http://localhost:5173). To use a different backend, set `VITE_API_BASE_URL` before starting Vite. Run `npm run lint` and `npm run build` from `frontend/` to check the frontend.

## API reference

| Method and path | Purpose |
| --- | --- |
| `GET /`, `GET /docs` | API welcome message and interactive Swagger UI |
| `GET /devices` | Names of the six simulated workshop devices |
| `GET /energy-status`, `GET /energy-history` | Latest live reading across devices (or an empty-state message) and full live history in insertion order |
| `POST /energy-data` | Store a nonnegative reading, for example `{"device_name":"Air Compressor","value":8.4,"unit":"kW"}` |
| `GET /device-settings`, `PUT /device-settings?device=...` | Read all device settings or save limits, delta and reporting interval for one device |
| `POST /simulation` | Sample due workshop devices once and return the number saved and time until the next sample |
| `POST /reports`, `GET /reports` | Archive and reset live readings, or list saved daily report summaries |
| `GET /reports/{report_id}/readings` | Read one report with the thresholds captured at archive time |
| `DELETE /reports/{report_id}` | Delete the selected report. Supply its required `created_at` query parameter and optional `reading_count` to check for later additions |
| `GET /archived-devices`, `GET /archived-readings?device=...` | List devices in the archive or retrieve one device’s readings across reports |
| `GET /technician-cases?device=...`, `PUT /technician-cases` | List a device’s cases or record a case transition using the device, reading ID and timestamp. Include the report ID when opening a case on an archived reading |

## Hardware budget

These planning estimates illustrate the difference between a home trial and an installed workshop system. The software demo runs without metering hardware.

| Deployment | Per measurement point | Example budget |
| --- | --- | --- |
| Home appliances | About €12–€25 per metering smart plug | Roughly €80–€180 for 5–8 appliances |
| Workshop machines or circuits | About €80–€250+ per metering point with a meter and current transformer(s) | Roughly €1,000–€4,500+ for 10–20 machines or circuits, including installation |

Phase count, shared multi-channel meters, enclosure space and installation labor can change the total substantially. The ranges are illustrative project budgets rather than quotations.

## Future ideas

- Feed real measurements from metering smart plugs, MQTT gateways or workshop PLCs into the readings API.
- Export daily device reports, threshold breaches and case notes as CSV or PDF.
- Compare comparable machine cycles across shifts to investigate recurring peaks.
