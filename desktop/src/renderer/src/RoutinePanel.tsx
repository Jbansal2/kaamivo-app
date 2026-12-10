import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Agent } from "@shared/agents";
import type {
  Automation,
  AutomationSchedule,
  NewAutomation,
} from "@shared/types";
import { api } from "./api";
import { useDismiss } from "./useDismiss";

type Freq = "15" | "30" | "hourly" | "daily";
type Draft = {
  name: string;
  prompt: string;
  freq: Freq;
  weekdays: boolean;
  hour: number; // 1-12
  minute: number;
  pm: boolean;
  onLimit: "wait" | "skip";
  onMissed: "skip" | "run";
  enabled: boolean;
};

const FREQS: { id: Freq; label: string }[] = [
  { id: "15", label: "Every 15 minutes" },
  { id: "30", label: "Every 30 minutes" },
  { id: "hourly", label: "Hourly" },
  { id: "daily", label: "Daily" },
];

const fromAutomation = (a?: Automation): Draft => {
  const base: Draft = {
    name: "",
    prompt: "",
    freq: "daily",
    weekdays: false,
    hour: 9,
    minute: 0,
    pm: false,
    onLimit: "wait",
    onMissed: "skip",
    enabled: true,
  };
  if (!a) return base;
  const s = a.schedule;
  const d: Draft = {
    ...base,
    name: a.name,
    prompt: a.prompt,
    onLimit: a.onLimit ?? "wait",
    onMissed: a.onMissed ?? "skip",
    enabled: a.enabled,
  };
  if (s.kind === "interval")
    d.freq = s.minutes === 15 ? "15" : s.minutes === 30 ? "30" : "hourly";
  else {
    const [h, m] = s.time.split(":").map(Number);
    d.freq = "daily";
    d.weekdays = s.kind === "weekdays";
    d.pm = h >= 12;
    d.hour = h % 12 || 12;
    d.minute = m;
  }
  return d;
};

const toSchedule = (d: Draft): AutomationSchedule => {
  if (d.freq !== "daily")
    return {
      kind: "interval",
      minutes: d.freq === "15" ? 15 : d.freq === "30" ? 30 : 60,
    };
  const h = (d.hour % 12) + (d.pm ? 12 : 0);
  return {
    kind: d.weekdays ? "weekdays" : "daily",
    time: `${String(h).padStart(2, "0")}:${String(d.minute).padStart(2, "0")}`,
  };
};

const timeLabel = (d: Draft) =>
  `${d.hour}${d.minute ? `:${String(d.minute).padStart(2, "0")}` : ""} ${d.pm ? "PM" : "AM"}`;

const icon = (path: ReactNode) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {path}
  </svg>
);

/** A small chip that opens a menu, like OpenBot's "Daily ▾". */
function Chip({
  label,
  name,
  children,
}: {
  label: string;
  name: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  useDismiss(wrap, open, () => setOpen(false));
  return (
    <span className="rt-chip-wrap" ref={wrap}>
      <button
        type="button"
        className="rt-chip"
        aria-label={`${name}: ${label}`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
      </button>
      {open && (
        <div className="rt-pop" role="menu" aria-label={name}>
          {children(() => setOpen(false))}
        </div>
      )}
    </span>
  );
}

const ago = (iso: string) =>
  new Date(iso).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/**
 * The Routine panel beside an agent's chat, like OpenBot's: what the agent
 * does on its own and when. Changes save as you go; a new routine is saved
 * once it has a name and an instruction.
 */
export default function RoutinePanel({
  agent,
  routineId,
  onClose,
}: {
  agent: Agent;
  /** null: a new routine for this agent */
  routineId: string | null;
  onClose: () => void;
}) {
  const [id, setId] = useState(routineId);
  // a routine being created right now, so two saves never make two
  const creating = useRef<Promise<string | undefined> | null>(null);
  const [item, setItem] = useState<Automation | undefined>();
  const [d, setD] = useState<Draft>(fromAutomation());
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    setId(routineId);
    setConfirmDelete(false);
    if (!routineId) {
      setItem(undefined);
      setD(fromAutomation());
      return;
    }
    void api()
      .automations.list()
      .then((s) => {
        const found = s.items.find((a) => a.id === routineId);
        setItem(found);
        setD(fromAutomation(found));
      });
  }, [routineId]);

  /** save: update an existing routine, or create one once it's complete */
  const save = async (next: Draft): Promise<string | undefined> => {
    setError("");
    const fields: NewAutomation = {
      name: next.name,
      agentId: agent.id,
      prompt: next.prompt,
      schedule: toSchedule(next),
      onLimit: next.onLimit,
      onMissed: next.onMissed,
    };
    let done: ((v: string | undefined) => void) | null = null;
    try {
      if (id) {
        const s = await api().automations.update(id, {
          ...fields,
          enabled: next.enabled,
        });
        setItem(s.items.find((a) => a.id === id));
        return id;
      } else if (creating.current) {
        const made = await creating.current;
        if (!made) return undefined;
        const s = await api().automations.update(made, {
          ...fields,
          enabled: next.enabled,
        });
        setItem(s.items.find((a) => a.id === made));
        return made;
      } else if (next.name.trim() && next.prompt.trim()) {
        creating.current = new Promise((r) => (done = r));
        const before = new Set(
          (await api().automations.list()).items.map((a) => a.id),
        );
        let s = await api().automations.add(fields);
        const made = s.items.find((a) => !before.has(a.id));
        if (made && !next.enabled)
          s = await api().automations.update(made.id, { enabled: false });
        (done as ((v: string | undefined) => void) | null)?.(made?.id);
        if (!made) creating.current = null;
        if (made) {
          setId(made.id);
          setItem(s.items.find((a) => a.id === made.id));
          setNote("Saved");
          window.setTimeout(() => setNote(""), 1500);
          return made.id;
        }
      }
    } catch (err) {
      if (done) {
        (done as (v: string | undefined) => void)(undefined);
        creating.current = null;
      }
      setError(
        err instanceof Error
          ? err.message.replace(
              /^Error invoking remote method '[^']+': (Error: )?/,
              "",
            )
          : "Couldn't save that.",
      );
    }
  };
  const change = (patch: Partial<Draft>, now = true) => {
    const next = { ...d, ...patch };
    setD(next);
    if (now) void save(next);
  };

  const runs = [...(item?.runs ?? [])].reverse();

  return (
    <aside className="routine-panel" aria-label="Routine">
      <header className="rt-head">
        <button
          type="button"
          className="rt-icon"
          aria-label="Back"
          onClick={onClose}
        >
          {icon(<path d="m14 6-6 6 6 6" />)}
        </button>
        <h2>Routine</h2>
        <button
          type="button"
          className="rt-icon"
          aria-label="Close routine"
          onClick={onClose}
        >
          {icon(<path d="m6 7 5 5-5 5M13 7l5 5-5 5" />)}
        </button>
      </header>

      <div className="rt-body">
        <div className="rt-top">
          <label className="rt-active">
            <input
              type="checkbox"
              role="switch"
              aria-label="Active"
              checked={d.enabled}
              onChange={(e) => change({ enabled: e.target.checked })}
            />
            <span>Active</span>
          </label>
          {note && (
            <span className="rt-note" role="status">
              {note}
            </span>
          )}
          {confirmDelete ? (
            <>
              <button
                type="button"
                className="rt-delete"
                onClick={async () => {
                  if (id) await api().automations.remove(id);
                  onClose();
                }}
              >
                Delete
              </button>
              <button
                type="button"
                className="rt-test"
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="rt-delete"
                onClick={() => (id ? setConfirmDelete(true) : onClose())}
              >
                Delete
              </button>
              <button
                type="button"
                className="rt-test"
                disabled={!id && !(d.name.trim() && d.prompt.trim())}
                title={
                  id || (d.name.trim() && d.prompt.trim())
                    ? "Run it now"
                    : "Add a name and an instruction first"
                }
                onClick={async () => {
                  // save what was just typed first, then run it
                  const runId = await save(d);
                  if (!runId) return;
                  const s = await api().automations.runNow(runId);
                  setItem(s.items.find((a) => a.id === runId));
                }}
              >
                Test run
              </button>
            </>
          )}
        </div>

        <label className="rt-field">
          <span>Name</span>
          <input
            value={d.name}
            placeholder="Morning brief"
            onChange={(e) => change({ name: e.target.value }, false)}
            onBlur={() => void save(d)}
          />
        </label>

        <div className="rt-field">
          <span>When to run</span>
          <div className="rt-seg" role="tablist" aria-label="When to run">
            <button type="button" role="tab" aria-selected className="is-on">
              {icon(
                <>
                  <circle cx="12" cy="12" r="8.5" />
                  <path d="M12 7.5V12l3 2" />
                </>,
              )}
              Schedule
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              disabled
              title="Coming soon"
            >
              {icon(
                <path d="M9 15a3 3 0 1 1-2.6-3M12 9a3 3 0 1 1 3 3l-3 5M15 15h4a3 3 0 1 1-1 2.8" />,
              )}
              Webhook
            </button>
          </div>
          <div className="rt-when">
            <span className="rt-alarm" aria-hidden="true">
              {icon(
                <>
                  <circle cx="12" cy="13" r="7" />
                  <path d="M12 10v3l2 1.5M5 4 3 6M19 4l2 2" />
                </>,
              )}
            </span>
            <Chip
              name="How often"
              label={FREQS.find((f) => f.id === d.freq)?.label ?? "Daily"}
            >
              {(close) =>
                FREQS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={d.freq === f.id}
                    onClick={() => {
                      change({ freq: f.id });
                      close();
                    }}
                  >
                    {f.label}
                    {d.freq === f.id && <span aria-hidden="true">✓</span>}
                  </button>
                ))
              }
            </Chip>
            {d.freq === "daily" && (
              <>
                <span className="rt-word">on</span>
                <Chip
                  name="Which days"
                  label={d.weekdays ? "Weekdays" : "Every day"}
                >
                  {(close) =>
                    (
                      [
                        [false, "Every day"],
                        [true, "Weekdays (Mon–Fri)"],
                      ] as const
                    ).map(([wk, label]) => (
                      <button
                        key={label}
                        type="button"
                        role="menuitemradio"
                        aria-checked={d.weekdays === wk}
                        onClick={() => {
                          change({ weekdays: wk });
                          close();
                        }}
                      >
                        {label}
                        {d.weekdays === wk && <span aria-hidden="true">✓</span>}
                      </button>
                    ))
                  }
                </Chip>
                <span className="rt-word">at</span>
                <Chip name="Time" label={timeLabel(d)}>
                  {() => (
                    <div className="rt-time">
                      <input
                        aria-label="Hour"
                        type="number"
                        min={1}
                        max={12}
                        value={d.hour}
                        onChange={(e) => {
                          const h = Math.min(
                            12,
                            Math.max(1, Number(e.target.value) || 1),
                          );
                          change({ hour: h });
                        }}
                      />
                      <span>:</span>
                      <input
                        aria-label="Minute"
                        type="number"
                        min={0}
                        max={59}
                        value={String(d.minute).padStart(2, "0")}
                        onChange={(e) => {
                          const m = Math.min(
                            59,
                            Math.max(0, Number(e.target.value) || 0),
                          );
                          change({ minute: m });
                        }}
                      />
                      <div
                        className="rt-ampm"
                        role="group"
                        aria-label="AM or PM"
                      >
                        <button
                          type="button"
                          aria-pressed={!d.pm}
                          className={!d.pm ? "is-on" : ""}
                          onClick={() => change({ pm: false })}
                        >
                          AM
                        </button>
                        <button
                          type="button"
                          aria-pressed={d.pm}
                          className={d.pm ? "is-on" : ""}
                          onClick={() => change({ pm: true })}
                        >
                          PM
                        </button>
                      </div>
                    </div>
                  )}
                </Chip>
              </>
            )}
          </div>
        </div>

        <label className="rt-field">
          <span>Instruction</span>
          <textarea
            rows={6}
            value={d.prompt}
            placeholder="Describe what this agent should do."
            onChange={(e) => change({ prompt: e.target.value }, false)}
            onBlur={() => void save(d)}
          />
        </label>
        <p className="rt-hint">
          To stay silent when there is nothing to report, ask the agent to
          answer [[no-update]].
        </p>
        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}

        <label className="rt-field">
          <span>If the account is at its limit</span>
          <select
            value={d.onLimit}
            onChange={(e) =>
              change({ onLimit: e.target.value as Draft["onLimit"] })
            }
          >
            <option value="wait">Wait and run after the reset</option>
            <option value="skip">Skip this run</option>
          </select>
        </label>
        <label className="rt-field">
          <span>If Kaamivo was closed at the scheduled time</span>
          <select
            value={d.onMissed}
            onChange={(e) =>
              change({ onMissed: e.target.value as Draft["onMissed"] })
            }
          >
            <option value="skip">Skip this run</option>
            <option value="run">Run when Kaamivo opens</option>
          </select>
        </label>

        <div className="rt-field">
          <span>History</span>
          {runs.length === 0 ? (
            <p className="rt-empty">No runs yet.</p>
          ) : (
            <ul className="rt-history" aria-label="Runs">
              {runs.slice(0, 30).map((r) => (
                <li key={r.at} className={`is-${r.result}`}>
                  <span aria-hidden="true">
                    {r.result === "ok" ? "✓" : r.result === "error" ? "✕" : "–"}
                  </span>
                  {ago(r.at)}
                  <small>
                    {r.result === "ok"
                      ? "Ran"
                      : r.result === "error"
                        ? "Failed"
                        : "Skipped"}
                  </small>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
