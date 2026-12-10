import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { CodeRequest, Settings } from "@shared/types";
import { api } from "./api";
import AgentIcon from "./bots/AgentIcon";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const CODE_LENGTH = 8;
/** Keep spinners on screen long enough to read, even when the answer is instant. */
const MIN_LOADING_MS = 500;

const pause = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
async function atLeast<T>(work: Promise<T>): Promise<T> {
  const [result] = await Promise.all([work, pause(MIN_LOADING_MS)]);
  return result;
}

const cleanError = (err: unknown, fallback: string) =>
  err instanceof Error
    ? err.message.replace(
        /^Error invoking remote method '[^']+': (Error: )?/,
        "",
      )
    : fallback;

const clockText = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export function Spinner({ label }: { label?: string }) {
  return (
    <span
      className="spinner"
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}

/** A spinner with a word, for a screen or list that is still loading. */
export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="loading" role="status">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

/**
 * Sign in with a one-time code sent to your email. A new email gets an
 * account automatically. Demo mode: the code is shown on screen.
 */
export default function Login({
  onSignedIn,
}: {
  onSignedIn: (settings: Settings) => void;
}) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<CodeRequest | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [clock, setClock] = useState(() => Date.now());
  const codeInput = useRef<HTMLInputElement>(null);

  // tick once a second while the resend timer is running
  useEffect(() => {
    if (!sent || clock >= resendAt) return;
    const timer = window.setTimeout(() => setClock(Date.now()), 1000);
    return () => window.clearTimeout(timer);
  }, [sent, clock, resendAt]);

  const sendCode = async () => {
    const clean = email.trim();
    if (!clean) return setError("Enter your email address.");
    if (!EMAIL.test(clean)) return setError("Enter a valid email address.");
    setError("");
    setSending(true);
    try {
      // an app window from before an update can be missing the sign-in bridge
      if (!api().auth)
        throw new Error(
          "Kaamivo was updated. Close the app and start it again.",
        );
      const result = await atLeast(api().auth.requestCode(clean));
      setSent(result);
      setCode("");
      const t = Date.now();
      setClock(t);
      setResendAt(t + result.resendInMs);
      window.setTimeout(() => codeInput.current?.focus(), 0);
    } catch (err) {
      setError(cleanError(err, "Couldn't send the code. Try again."));
    } finally {
      setSending(false);
    }
  };

  const verify = async (value: string) => {
    if (!sent || value.length !== CODE_LENGTH || checking) return;
    setChecking(true);
    setError("");
    try {
      const result = await atLeast(api().auth.verifyCode(sent.email, value));
      if (result.ok) {
        onSignedIn(result.settings);
        return;
      }
      setError(result.error);
      setCode("");
      if (/new code|first|expired/i.test(result.error)) setResendAt(0);
    } catch (err) {
      setError(cleanError(err, "Couldn't check the code. Try again."));
    } finally {
      setChecking(false);
      window.setTimeout(() => codeInput.current?.focus(), 0);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (sent) void verify(code);
    else void sendCode();
  };

  const resendIn = Math.max(0, Math.ceil((resendAt - clock) / 1000));
  const half = CODE_LENGTH / 2;

  return (
    <div className="login">
      <div className="titlebar login-titlebar" />
      <section className="login-panel">
        <form
          className="login-form"
          onSubmit={onSubmit}
          noValidate
          aria-labelledby={`${id}-title`}
          aria-busy={sending || checking}
        >
          <div className="login-logo">
            <span className="login-logo-icon">
              <AgentIcon
                color="#4f7df5"
                active
                mood={sending || checking ? "thinking" : undefined}
              />
            </span>
            <span className="login-logo-name">Kaamivo</span>
          </div>

          {!sent ? (
            <>
              <h1 id={`${id}-title`}>Sign in to Kaamivo</h1>
              <p className="login-sub">
                Use your email to sign in or create an account. We'll send you a
                one-time code.
              </p>
              <label htmlFor={`${id}-email`} className="sr-only">
                Email
              </label>
              <input
                id={`${id}-email`}
                className={`login-input${error ? " has-error" : ""}`}
                type="email"
                autoComplete="email"
                value={email}
                readOnly={sending}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError("");
                }}
                placeholder="you@example.com"
                aria-invalid={!!error}
                aria-describedby={error ? `${id}-error` : undefined}
                autoFocus
              />
              {error && (
                <p id={`${id}-error`} className="login-error" role="alert">
                  {error}
                </p>
              )}
              <button
                type="submit"
                className={`login-button${email.trim() ? " is-ready" : ""}`}
                disabled={sending}
              >
                {sending ? (
                  <>
                    <Spinner /> Sending code…
                  </>
                ) : (
                  "Send sign-in code"
                )}
              </button>
              <p className="login-foot">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                </svg>
                Your chats and API keys are saved only on this PC.
              </p>
            </>
          ) : (
            <>
              <h1 id={`${id}-title`}>Check your inbox</h1>
              <p className="login-sub">
                We sent a code to <strong>{sent.email}</strong>.
              </p>

              <label htmlFor={`${id}-code`} className="sr-only">
                {CODE_LENGTH}-digit code
              </label>
              <div
                className={`otp${error ? " has-error" : ""}${checking ? " is-checking" : ""}`}
              >
                <input
                  ref={codeInput}
                  id={`${id}-code`}
                  className="otp-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={CODE_LENGTH + 4}
                  value={code}
                  readOnly={checking}
                  aria-invalid={!!error}
                  aria-describedby={`${id}-hint`}
                  onChange={(e) => {
                    const digits = e.target.value
                      .replace(/\D/g, "")
                      .slice(0, CODE_LENGTH);
                    setCode(digits);
                    if (error) setError("");
                    if (digits.length === CODE_LENGTH) void verify(digits);
                  }}
                  autoFocus
                />
                <div className="otp-boxes" aria-hidden="true">
                  {[0, 1].map((group) => (
                    <div key={group} className="otp-group">
                      {Array.from({ length: half }, (_, j) => {
                        const i = group * half + j;
                        const current =
                          !checking &&
                          i === Math.min(code.length, CODE_LENGTH - 1);
                        return (
                          <span
                            key={i}
                            className={`${code[i] ? "is-filled" : ""}${current ? " is-current" : ""}`}
                          >
                            {code[i] ?? ""}
                          </span>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <p
                id={`${id}-hint`}
                className={`otp-hint${error ? " is-error" : ""}`}
                role={error ? "alert" : undefined}
              >
                {checking ? (
                  <>
                    <Spinner /> Checking code…
                  </>
                ) : (
                  error || `Enter all ${CODE_LENGTH} digits to continue.`
                )}
              </p>

              <p className="demo-code">
                Demo mode · your code is{" "}
                <strong>
                  {sent.demoCode.slice(0, half)} {sent.demoCode.slice(half)}
                </strong>
              </p>

              <div className="otp-actions">
                <button
                  type="button"
                  className="otp-action"
                  disabled={checking}
                  onClick={() => {
                    setSent(null);
                    setCode("");
                    setError("");
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M19 12H5M11 6l-6 6 6 6" />
                  </svg>
                  Change email
                </button>
                <button
                  type="button"
                  className="otp-action"
                  disabled={resendIn > 0 || sending || checking}
                  onClick={() => void sendCode()}
                >
                  {sending ? (
                    <Spinner />
                  ) : (
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
                    </svg>
                  )}
                  {sending
                    ? "Sending…"
                    : resendIn > 0
                      ? `Resend in ${clockText(resendIn)}`
                      : "Resend code"}
                </button>
              </div>
            </>
          )}
        </form>
      </section>
    </div>
  );
}
