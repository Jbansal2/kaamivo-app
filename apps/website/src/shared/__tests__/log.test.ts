import { beforeEach, describe, expect, it, vi } from "vitest";
import { captureMessage, init } from "@sentry/react";
import { initializeErrorTracking } from "../errorTracking";
import { log } from "../log";

vi.mock("@sentry/react", () => ({ init: vi.fn(), captureMessage: vi.fn() }));

describe("optional error tracking", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_SENTRY_DSN", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("does not initialize or transmit events with no DSN", () => {
    initializeErrorTracking();
    log("error", "waitlist.submission_failed");
    expect(init).not.toHaveBeenCalled();
    expect(captureMessage).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith("[kaamivo]", {
      event: "waitlist.submission_failed",
    });
  });

  it("forwards fixed errors only when configured and excludes warnings", () => {
    vi.stubEnv("VITE_SENTRY_DSN", "https://public@example.com/1");
    initializeErrorTracking();
    expect(init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: "https://public@example.com/1",
        defaultIntegrations: false,
        dataCollection: expect.objectContaining({
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          urlQueryParams: false,
        }),
      }),
    );
    log("warn", "waitlist.saved_locally");
    expect(captureMessage).not.toHaveBeenCalled();
    log("error", "waitlist.endpoint_missing");
    expect(captureMessage).toHaveBeenCalledExactlyOnceWith(
      "waitlist.endpoint_missing",
      "error",
    );
  });

  it("strips user information, request URLs, breadcrumbs and raw exception details", () => {
    vi.stubEnv("VITE_SENTRY_DSN", "https://public@example.com/1");
    initializeErrorTracking();
    const filter = vi.mocked(init).mock.calls[0][0]!.beforeSend!;
    const result = filter(
      {
        type: undefined,
        message: "waitlist.submission_failed",
        event_id: "event-1",
        timestamp: 123,
        user: { email: "private@example.com" },
        request: { url: "https://example.com/?email=private@example.com" },
        extra: { name: "Private Name" },
        breadcrumbs: [{ message: "typed private data" }],
        exception: { values: [{ value: "private response body" }] },
      },
      {},
    );
    expect(result).toEqual({
      type: undefined,
      event_id: "event-1",
      timestamp: 123,
      message: "waitlist.submission_failed",
      level: "error",
    });
    expect(
      filter({ type: undefined, message: "private@example.com" }, {}),
    ).toBeNull();
  });
});
