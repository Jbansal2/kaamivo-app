import { reportError, type ErrorEvent } from "./errorTracking";

// Log fixed event identifiers only. Never include form fields or storage contents.
export function log(
  level: "warn" | "error",
  event: ErrorEvent | "waitlist.saved_locally",
) {
  console[level]("[kaamivo]", { event });
  if (level === "error" && event !== "waitlist.saved_locally")
    reportError(event);
}
