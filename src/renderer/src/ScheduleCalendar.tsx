import {
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { Agent } from "@shared/agents";
import type { Automation, AutomationsState } from "@shared/types";
import { nextRun } from "@shared/schedule";
import AgentIcon from "./bots/AgentIcon";
import { useDismiss } from "./useDismiss";

type Chip = {
  /** the schedule this run belongs to */
  automationId?: string;
  key: string;
  at: Date;
  name: string;
  agent?: Agent;
  /** past: how it went; future: planned */
  state: "ok" | "skipped" | "error" | "planned";
  /** "Every 15 min" instead of one chip per run */
  repeat?: string;
  /** an example behind the empty state */
  sample?: boolean;
  /** the handwritten note an example run "left" */
  note?: string;
};

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const time = (d: Date) =>
  d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** chips shown in one day before "+N more" */
const PER_DAY = 3;

/** Every run in [from, to): what already happened and what's coming. */
function chipsFor(
  a: Automation,
  agent: Agent | undefined,
  from: Date,
  to: Date,
  now: Date,
): Chip[] {
  const out: Chip[] = [];
  for (const r of a.runs ?? []) {
    const at = new Date(r.at);
    if (at >= from && at < to)
      out.push({
        automationId: a.id,
        key: `${a.id}-${r.at}`,
        at,
        name: a.name,
        agent,
        state: r.result,
      });
  }
  if (!a.enabled) return out;
  // frequent schedules get one "Every N min" chip a day, not dozens
  if (a.schedule.kind === "interval" && a.schedule.minutes < 24 * 60) {
    const label =
      a.schedule.minutes % 60 === 0
        ? `Every ${a.schedule.minutes / 60} h`
        : `Every ${a.schedule.minutes} min`;
    const day = new Date(Math.max(from.getTime(), now.getTime()));
    day.setHours(0, 0, 0, 0);
    for (; day < to; day.setDate(day.getDate() + 1)) {
      const at = new Date(day);
      if (dayKey(at) === dayKey(now)) at.setTime(now.getTime());
      out.push({
        automationId: a.id,
        key: `${a.id}-rep-${dayKey(day)}`,
        at,
        name: a.name,
        agent,
        state: "planned",
        repeat: label,
      });
    }
    return out;
  }
  let at = nextRun(
    a.schedule,
    new Date(Math.max(from.getTime(), now.getTime()) - 1),
  );
  for (let i = 0; at < to && i < 62; i++) {
    out.push({
      automationId: a.id,
      key: `${a.id}-${at.toISOString()}`,
      at,
      name: a.name,
      agent,
      state: "planned",
    });
    at = nextRun(a.schedule, at);
  }
  return out;
}

/** "Create schedule" → which agent? (like OpenBot's Create Routine) */
function AgentPicker({
  agents,
  onPick,
  below,
  children,
}: {
  agents: Agent[];
  onPick: (agentId: string) => void;
  below?: boolean;
  children: (open: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useDismiss(wrap, open, () => setOpen(false));
  return (
    <div className={`agent-picker${below ? " is-below" : ""}`} ref={wrap}>
      {children(() => setOpen((o) => !o))}
      {open && (
        <div
          className="agent-picker-menu"
          role="menu"
          aria-label="Pick an agent"
        >
          {agents.map((a) => (
            <button
              key={a.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onPick(a.id);
              }}
            >
              <span className="agent-picker-icon" aria-hidden="true">
                <AgentIcon color={a.color} shape={a.shape} />
              </span>
              {a.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Automations → Schedule: a month calendar like OpenBot's. Past runs show
 * how they went (✓, skipped, failed); upcoming ones are faded.
 */
export default function ScheduleCalendar({
  state,
  agents,
  onCreate,
  page = false,
  onBack,
  onNew,
  onOpen,
}: {
  state: AutomationsState;
  agents: Agent[];
  /** a new schedule for this agent */
  onCreate: (agentId: string) => void;
  /** full window, like OpenBot's Schedule page */
  page?: boolean;
  onBack?: () => void;
  onNew?: (agentId: string) => void;
  /** a run card was clicked: open its automation */
  onOpen?: (automationId?: string) => void;
}) {
  const today = new Date();
  const [month, setMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );

  const { weeks, byDay } = useMemo(() => {
    const first = new Date(month);
    const start = new Date(first);
    // the full page starts weeks on Monday, like OpenBot
    const lead = page ? (first.getDay() + 6) % 7 : first.getDay();
    start.setDate(1 - lead);
    const end = new Date(first.getFullYear(), first.getMonth() + 1, 1);
    const rows = Math.ceil((lead + new Date(end.getTime() - 1).getDate()) / 7);
    const last = new Date(start);
    last.setDate(start.getDate() + rows * 7);
    const now = new Date();
    const agentById = new Map(agents.map((a) => [a.id, a]));
    const map = new Map<string, Chip[]>();
    for (const a of state.items)
      for (const c of chipsFor(a, agentById.get(a.agentId), start, last, now)) {
        const k = dayKey(c.at);
        map.set(k, [...(map.get(k) ?? []), c]);
      }
    if (page && !state.items.length) {
      const y = first.getFullYear();
      const m = first.getMonth();
      const pick = (i: number) => agents[i % Math.max(1, agents.length)];
      const samples: [number, number, number, string, string][] = [
        [6, 9, 0, "Inbox triage", "inbox zero"],
        [20, 9, 0, "Inbox triage", "quiet day,"],
        [29, 14, 0, "Lead follow-up", "Acme said yes"],
      ];
      samples.forEach(([d, h, min, name, note], i) => {
        const at = new Date(y, m, d, h, min);
        map.set(dayKey(at), [
          {
            key: `sample-${i}`,
            at,
            name,
            agent: pick(i === 2 ? 1 : 0),
            state: "ok",
            sample: true,
            note,
          },
        ]);
      });
    }
    for (const list of map.values()) list.sort((x, y) => +x.at - +y.at);
    const days: Date[][] = [];
    for (let w = 0; w < rows; w++)
      days.push(
        Array.from({ length: 7 }, (_, d) => {
          const day = new Date(start);
          day.setDate(start.getDate() + w * 7 + d);
          return day;
        }),
      );
    return { weeks: days, byDay: map };
  }, [month, state.items, agents, page]);

  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const label = month.toLocaleDateString([], {
    month: "long",
    year: "numeric",
  });
  const move = (by: number) =>
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + by, 1));

  return (
    <div className={`sched${page ? " sched-page" : ""}`}>
      <div className="sched-bar">
        {page && (
          <>
            {onBack && (
              <button
                type="button"
                className="sched-nav sched-back"
                aria-label="Back"
                onClick={onBack}
              >
                ←
              </button>
            )}
            <h1 className="sched-title">Schedule</h1>
          </>
        )}
        <button
          type="button"
          className="sched-nav"
          aria-label="Previous month"
          onClick={() => move(-1)}
        >
          ‹
        </button>
        <button
          type="button"
          className="sched-nav"
          aria-label="Next month"
          onClick={() => move(1)}
        >
          ›
        </button>
        <h2 aria-live="polite">{label}</h2>
        {!page && (
          <button
            type="button"
            className="pill-btn"
            onClick={() =>
              setMonth(new Date(today.getFullYear(), today.getMonth(), 1))
            }
          >
            Today
          </button>
        )}
        <span className="sched-zone">Times in {zone}</span>
        {page && onOpen && state.items.length > 0 && (
          <button
            type="button"
            className="sched-list-btn"
            onClick={() => onOpen()}
          >
            All schedules
          </button>
        )}
        {page && onNew && state.items.length > 0 && (
          <AgentPicker agents={agents} onPick={onNew}>
            {(open) => (
              <button type="button" className="sched-new" onClick={open}>
                + New
              </button>
            )}
          </AgentPicker>
        )}
      </div>
      <div
        className="sched-grid"
        role="grid"
        aria-label={`Schedule for ${label}`}
      >
        {!page &&
          WEEKDAYS.map((d) => (
            <span key={d} className="sched-weekday" role="columnheader">
              {d}
            </span>
          ))}
        {weeks.flat().map((day) => {
          const chips = byDay.get(dayKey(day)) ?? [];
          const outside = day.getMonth() !== month.getMonth();
          const isToday = dayKey(day) === dayKey(today);
          return (
            <div
              key={dayKey(day)}
              role="gridcell"
              aria-label={day.toDateString()}
              className={`sched-day${outside ? " is-outside" : ""}${isToday ? " is-today" : ""}`}
            >
              <span className="sched-date">{day.getDate()}</span>
              {chips.slice(0, PER_DAY).map((c) => (
                <div
                  key={c.key}
                  className={`sched-chip is-${c.state}${c.sample ? " is-sample" : ""}`}
                  aria-hidden={c.sample || undefined}
                  role={!c.sample && onOpen ? "button" : undefined}
                  tabIndex={!c.sample && onOpen ? 0 : undefined}
                  onClick={
                    !c.sample && onOpen
                      ? () => onOpen(c.automationId)
                      : undefined
                  }
                  onKeyDown={
                    !c.sample && onOpen
                      ? (e) =>
                          (e.key === "Enter" || e.key === " ") &&
                          onOpen(c.automationId)
                      : undefined
                  }
                  title={`${c.name}${c.agent ? ` · ${c.agent.name}` : ""}`}
                  style={
                    { "--agent": c.agent?.color ?? "#71717a" } as CSSProperties
                  }
                >
                  <span className="sched-chip-top">
                    <span className="sched-mark" aria-hidden="true">
                      {c.state === "ok"
                        ? "✓"
                        : c.state === "error"
                          ? "✕"
                          : c.state === "skipped"
                            ? "–"
                            : page
                              ? ""
                              : "◷"}
                    </span>
                    <span>{c.repeat ?? time(c.at)}</span>
                    {page && c.agent ? (
                      <span className="sched-avatar" aria-hidden="true">
                        <AgentIcon
                          color={c.agent.color}
                          shape={c.agent.shape}
                        />
                      </span>
                    ) : (
                      <i className="sched-dot" aria-hidden="true" />
                    )}
                  </span>
                  <span className="sched-name">{c.name}</span>
                  <span className="sr-only">
                    {c.state === "planned" ? " (planned)" : ` (${c.state})`}
                  </span>
                </div>
              ))}
              {chips
                .filter((c) => c.note)
                .map((c) => (
                  <span
                    key={`${c.key}-note`}
                    className="sched-note"
                    aria-hidden="true"
                  >
                    {c.note}
                  </span>
                ))}
              {chips.length > PER_DAY && (
                <span className="sched-more">
                  +{chips.length - PER_DAY} more
                </span>
              )}
            </div>
          );
        })}
      </div>
      {state.items.length === 0 && (
        <div className="sched-empty">
          <p className="sched-hero">
            <span>Set it once.</span>
            <strong>
              Wake up to it <em>done</em>.
            </strong>
          </p>
          <p className="sched-sub">
            Your agents keep their own schedule.
            <br />
            Each run leaves a note.
          </p>
          <AgentPicker agents={agents} onPick={onCreate} below>
            {(open) => (
              <button type="button" className="sched-create" onClick={open}>
                Create schedule
              </button>
            )}
          </AgentPicker>
        </div>
      )}
    </div>
  );
}
