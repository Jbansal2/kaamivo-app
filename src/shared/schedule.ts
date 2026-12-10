import type { AutomationSchedule } from "./types";

/** Next time a schedule fires after `from` (local time). */
export function nextRun(schedule: AutomationSchedule, from: Date): Date {
  if (schedule.kind === "interval") {
    const minutes = Math.max(5, Math.round(schedule.minutes));
    return new Date(from.getTime() + minutes * 60_000);
  }
  const [h, m] = schedule.time.split(":").map(Number);
  const days =
    schedule.kind === "weekdays" ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6];
  for (let add = 0; add <= 7; add++) {
    const at = new Date(from);
    at.setDate(at.getDate() + add);
    at.setHours(h, m, 0, 0);
    if (at.getTime() > from.getTime() && days.includes(at.getDay())) return at;
  }
  return new Date(from.getTime() + 86_400_000);
}
