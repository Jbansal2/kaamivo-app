import { Loading } from "./Login";
import { useEffect, useState } from "react";
import type { Agent } from "@shared/agents";
import type {
  Automation,
  AutomationSchedule,
  AutomationsState,
} from "@shared/types";
import { api } from "./api";
import { ago } from "./ago";

const cleanError = (err: unknown) =>
  err instanceof Error
    ? err.message.replace(
        /^Error invoking remote method '[^']+': (Error: )?/,
        "",
      )
    : "That didn't work.";

const timeLabel = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
};
export const scheduleLabel = (s: AutomationSchedule) =>
  s.kind === "interval"
    ? s.minutes % 60 === 0
      ? `Every ${s.minutes === 60 ? "hour" : `${s.minutes / 60} hours`}`
      : `Every ${s.minutes} minutes`
    : `${s.kind === "weekdays" ? "Weekdays" : "Every day"} at ${timeLabel(s.time)}`;

const when = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? `today ${time}`
    : `${d.toLocaleDateString([], { weekday: "short" })} ${time}`;
};

/** "in 5 min", "in 11 h 59 min" */
const fromNow = (at: Date, now = new Date()) => {
  const mins = Math.max(1, Math.round((at.getTime() - now.getTime()) / 60000));
  if (mins < 60) return `in ${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h < 24) return m ? `in ${h} h ${m} min` : `in ${h} h`;
  return `in ${Math.round(h / 24)} d`;
};

const EMPTY = {
  name: "",
  agentId: "",
  prompt: "",
  kind: "daily" as AutomationSchedule["kind"],
  minutes: "30",
  hour: "9",
  minute: "00",
  half: "AM" as "AM" | "PM",
};

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0"),
);

/** 12-hour pick → "HH:MM" (24 h): 12 AM is 00, 12 PM is 12 */
const to24 = (hour: string, minute: string, half: "AM" | "PM") => {
  const h = (Number(hour) % 12) + (half === "PM" ? 12 : 0);
  return `${String(h).padStart(2, "0")}:${minute}`;
};

/** Schedule → + New / a run: the list of schedules, full page. */
export default function AutomationsView({
  agents,
  onClose,
  startAdding = false,
}: {
  agents: Agent[];
  /** back to the calendar */
  onClose: () => void;
  /** open with the "new schedule" form showing */
  startAdding?: boolean;
}) {
  const [state, setState] = useState<AutomationsState | null>(null);
  const [adding, setAdding] = useState(startAdding);
  const [form, setForm] = useState({ ...EMPTY, agentId: agents[0]?.id ?? "" });
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);

  useEffect(() => {
    void api().automations.list().then(setState);
    // keep "last run / next run" fresh while the page is open
    const t = window.setInterval(
      () => void api().automations.list().then(setState),
      20_000,
    );
    return () => window.clearInterval(t);
  }, []);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async () => {
    setError("");
    const schedule: AutomationSchedule =
      form.kind === "interval"
        ? { kind: "interval", minutes: Number(form.minutes) }
        : { kind: form.kind, time: to24(form.hour, form.minute, form.half) };
    try {
      setState(
        await api().automations.add({
          name: form.name,
          agentId: form.agentId,
          prompt: form.prompt,
          schedule,
        }),
      );
      setAdding(false);
      setForm({ ...EMPTY, agentId: agents[0]?.id ?? "" });
    } catch (err) {
      setError(cleanError(err));
    }
  };

  const agentName = (a: Automation) =>
    agents.find((x) => x.id === a.agentId)?.name ?? "a deleted agent";

  return (
    <section className="automations" aria-labelledby="automations-title">
      <header className="automations-head">
        <button
          type="button"
          className="mcp-back"
          aria-label="Back to calendar"
          onClick={onClose}
        >
          ←
        </button>
        <h1 id="automations-title">Schedules</h1>
        {!adding && (
          <button
            type="button"
            className="btn btn-primary automations-new"
            onClick={() => {
              setError("");
              setAdding(true);
            }}
          >
            + New
          </button>
        )}
      </header>

      <>
        {adding && (
          <form
            className="card automation-form"
            aria-label="New schedule"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <label>
              <span>Name</span>
              <input
                autoFocus
                value={form.name}
                placeholder="e.g. Keep an eye on my day"
                onChange={set("name")}
              />
            </label>
            <label>
              <span>Agent</span>
              <select value={form.agentId} onChange={set("agentId")}>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>What should it do each time?</span>
              <textarea
                rows={3}
                value={form.prompt}
                placeholder="e.g. Check my calendar for the next 2 hours and tell me what's coming up."
                onChange={set("prompt")}
              />
            </label>
            <div className="automation-when">
              <label>
                <span>When</span>
                <select value={form.kind} onChange={set("kind")}>
                  <option value="interval">Every few minutes</option>
                  <option value="daily">Every day</option>
                  <option value="weekdays">Weekdays (Mon–Fri)</option>
                </select>
              </label>
              {form.kind === "interval" ? (
                <label>
                  <span>Minutes</span>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    value={form.minutes}
                    onChange={set("minutes")}
                  />
                </label>
              ) : (
                <div className="automation-at" role="group" aria-label="At">
                  <label>
                    <span>Hour</span>
                    <select value={form.hour} onChange={set("hour")}>
                      {HOURS.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Minute</span>
                    <select value={form.minute} onChange={set("minute")}>
                      {MINUTES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>AM / PM</span>
                    <select value={form.half} onChange={set("half")}>
                      <option value="AM">AM</option>
                      <option value="PM">PM</option>
                    </select>
                  </label>
                </div>
              )}
            </div>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="vault-form-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setAdding(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Create
              </button>
            </div>
          </form>
        )}

        {!state && <Loading />}
        {state && state.items.length === 0 && !adding && (
          <div className="automations-empty">
            <strong>Nothing scheduled yet.</strong>
            <p>
              Let an agent do something on a schedule, like checking your
              calendar every morning or your inbox every hour.
            </p>
          </div>
        )}

        <ul className="automation-list">
          {state?.items.map((a) => (
            <li
              key={a.id}
              className={`automation-card${a.enabled ? "" : " is-off"}`}
            >
              <span
                className={`automation-dot is-${a.enabled ? (a.lastResult ?? "ok") : "off"}`}
                aria-hidden="true"
              />
              <div className="automation-text">
                <strong>{a.name}</strong>
                <span>
                  {scheduleLabel(a.schedule)}, {agentName(a)}: {a.prompt}
                </span>
                <small>
                  {a.enabled ? "On" : "Off"}
                  {a.lastRunAt &&
                    ` · ran ${ago(a.lastRunAt)}${a.lastResult === "skipped" ? " (skipped: busy)" : a.lastResult === "error" ? ` (${a.lastDetail || "error"})` : ""}`}
                  {a.enabled &&
                    a.nextRunAt &&
                    ` · next ${when(a.nextRunAt)} (${fromNow(new Date(a.nextRunAt))})`}
                </small>
              </div>
              <div className="automation-actions">
                <button
                  type="button"
                  className="pill-btn"
                  aria-label={`Run ${a.name} now`}
                  onClick={async () =>
                    setState(await api().automations.runNow(a.id))
                  }
                >
                  Run now
                </button>
                {confirm === a.id ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={async () => {
                        setState(await api().automations.remove(a.id));
                        setConfirm(null);
                      }}
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setConfirm(null)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="pill-btn"
                    aria-label={`Delete ${a.name}`}
                    onClick={() => setConfirm(a.id)}
                  >
                    Delete
                  </button>
                )}
                <label className="ap-switch mcp-switch">
                  <input
                    type="checkbox"
                    role="switch"
                    aria-label={`Turn ${a.name} on`}
                    checked={a.enabled}
                    onChange={async (e) =>
                      setState(
                        await api().automations.update(a.id, {
                          enabled: e.target.checked,
                        }),
                      )
                    }
                  />
                </label>
              </div>
            </li>
          ))}
        </ul>

        {state && (
          <label className="ap-switch automations-awake">
            <span>
              <strong>Keep this computer awake for schedules</strong>
              <small>
                Schedules run while Kaamivo is open. This stops the PC from
                sleeping while any are on.
              </small>
            </span>
            <input
              type="checkbox"
              role="switch"
              aria-label="Keep this computer awake"
              checked={state.keepAwake}
              onChange={async (e) =>
                setState(await api().automations.setKeepAwake(e.target.checked))
              }
            />
          </label>
        )}
      </>
    </section>
  );
}
