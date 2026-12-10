import { Loading } from "./Login";
import { useEffect, useState } from "react";
import type { Agent } from "@shared/agents";
import type { AutomationsState } from "@shared/types";
import { api } from "./api";
import AutomationsView from "./AutomationsView";
import ScheduleCalendar from "./ScheduleCalendar";

/**
 * Account menu → Schedule, full page: the month calendar. Create schedule
 * asks which agent, then opens that agent's chat with the Routine panel,
 * like OpenBot. "All schedules" lists every one.
 */
export default function SchedulePage({
  agents,
  onClose,
  onRoutine,
}: {
  agents: Agent[];
  onClose: () => void;
  /** open an agent's chat with its Routine panel (null id: a new one) */
  onRoutine: (agentId: string, routineId: string | null) => void;
}) {
  const [state, setState] = useState<AutomationsState | null>(null);
  const [mode, setMode] = useState<"calendar" | "list">("calendar");

  useEffect(() => {
    if (mode !== "calendar") return;
    void api().automations.list().then(setState);
    // runs land while the page is open
    const t = window.setInterval(
      () => void api().automations.list().then(setState),
      20_000,
    );
    return () => window.clearInterval(t);
  }, [mode]);

  const open = (id?: string) => {
    const a = id ? state?.items.find((x) => x.id === id) : undefined;
    if (a) onRoutine(a.agentId, a.id);
    else setMode("list");
  };

  return (
    <section className="schedule-page" aria-label="Schedule">
      {mode === "calendar" ? (
        !state ? (
          <Loading />
        ) : (
          <ScheduleCalendar
            page
            state={state}
            agents={agents}
            onBack={onClose}
            onNew={(agentId) => onRoutine(agentId, null)}
            onCreate={(agentId) => onRoutine(agentId, null)}
            onOpen={open}
          />
        )
      ) : (
        <AutomationsView agents={agents} onClose={() => setMode("calendar")} />
      )}
    </section>
  );
}
