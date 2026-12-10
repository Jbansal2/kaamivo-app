import { captureMessage, init } from "@sentry/react";

export const errorEvents = [
  "waitlist.endpoint_missing",
  "waitlist.submission_failed",
  "app.render_failed",
] as const;
export type ErrorEvent = (typeof errorEvents)[number];

export function initializeErrorTracking() {
  const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
  if (!dsn) return;

  init({
    dsn,
    // Capture only our explicit, fixed events. No automatic breadcrumbs,
    // replay, request instrumentation, or unhandled exception payloads.
    defaultIntegrations: false,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend(event) {
      if (!errorEvents.includes(event.message as ErrorEvent)) return null;
      return {
        type: undefined,
        event_id: event.event_id,
        timestamp: event.timestamp,
        message: event.message,
        level: "error",
        // Rebuild the payload: no form data, stack traces, URLs, or user context.
      };
    },
  });
}

export function reportError(event: ErrorEvent) {
  if (import.meta.env.VITE_SENTRY_DSN?.trim()) captureMessage(event, "error");
}
