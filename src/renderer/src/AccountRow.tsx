import { useState } from "react";
import type { Provider } from "@shared/models";
import type { AccountsStatus } from "@shared/types";
import { api } from "./api";
import ProviderLogo from "./ProviderLogo";

type Info = AccountsStatus[keyof AccountsStatus];
type Step = "install" | "signIn" | "start" | "pull";

/** What signing in looks like for each account app. */
const SIGN_IN_HINT: Record<string, string> = {
  claudecode: "Sign in with your Claude account when it asks.",
  codex:
    "Choose Sign in with ChatGPT and finish in the browser that opens. Your password stays with OpenAI.",
  geminicli:
    "Choose Login with Google and finish in the browser that opens, then type /quit.",
};

const PLAN: Record<string, string> = {
  claudecode: "your Claude plan",
  codex: "your ChatGPT plan",
  geminicli: "your Google account's Gemini limit",
};

/** The status line under the name, like OpenMausBot's model providers. */
export function accountLine(p: Provider, info: Info | undefined): string {
  if (!info) return "Checking…";
  if (p.local) {
    if (info.running)
      return info.models?.length
        ? `Ready · ${info.models.length} model${info.models.length === 1 ? "" : "s"}`
        : "Running · No models yet";
    return info.installed ? "Not running" : "Not installed";
  }
  if (info.signedIn) return `Ready · ${info.email ?? "Signed in"}`;
  return info.installed ? "Installed · Not signed in" : "Not set up";
}

function Command({
  provider,
  step,
  command,
}: {
  provider: Provider;
  step: Step;
  command: string;
}) {
  const [note, setNote] = useState("");
  const say = (text: string) => {
    setNote(text);
    window.setTimeout(() => setNote(""), 2500);
  };
  return (
    <div className="setup-command">
      <code>{command}</code>
      <button
        type="button"
        className="pill-btn"
        onClick={() =>
          void navigator.clipboard
            ?.writeText(command)
            .then(() => say("Copied"))
            .catch(() => say("Couldn't copy"))
        }
      >
        Copy
      </button>
      <button
        type="button"
        className="pill-btn pill-light"
        aria-label={`Open ${command} in Terminal`}
        onClick={async () => {
          // like OpenMausBot: copy the command, then the person pastes it
          const copied = await navigator.clipboard
            ?.writeText(command)
            .then(() => true)
            .catch(() => false);
          const ok = await api()
            .keys.terminal(provider.id, step)
            .catch(() => false);
          say(
            !ok
              ? "Couldn't open it"
              : copied
                ? "Terminal opened · Paste the command and press Enter"
                : "Terminal opened · Copy the command and paste it there",
          );
        }}
      >
        Open in Terminal
      </button>
      {note && (
        <span className="setup-note" role="status">
          {note}
        </span>
      )}
    </div>
  );
}

function Done({ children }: { children: string }) {
  return (
    <li className="setup-step is-done">
      <span className="setup-check" aria-hidden="true">
        ✓
      </span>
      {children}
    </li>
  );
}

/**
 * A provider that needs no key: an account app (Claude Code, Codex for a
 * ChatGPT plan, Gemini CLI for a Google account) or a server on this PC
 * (Ollama, LM Studio). Shows each setup step with its command.
 */
export default function AccountRow({
  provider: p,
  info,
  open,
  onToggle,
  onCheck,
}: {
  provider: Provider;
  info: Info | undefined;
  open: boolean;
  onToggle: () => void;
  onCheck: () => Promise<void>;
}) {
  const [checking, setChecking] = useState(false);
  const ready = !!info?.signedIn;
  const setup = p.setup ?? {};
  const check = async () => {
    setChecking(true);
    try {
      await onCheck();
    } finally {
      setChecking(false);
    }
  };
  const openLink = (url: string) => void api().openExternal(url);

  return (
    <div className="provider-row">
      <div className="settings-row">
        <span className="provider-logo" aria-hidden="true">
          <ProviderLogo id={p.id} />
        </span>
        <span className="settings-row-text">
          <span>{p.name}</span>
          <small>
            {ready && <i className="ok-dot" />}
            {accountLine(p, info)}
            {!ready && p.purpose ? ` · ${p.purpose}` : ""}
          </small>
        </span>
        <button
          type="button"
          className="pill-btn"
          aria-expanded={open}
          aria-label={`${ready ? "Manage" : "Set up"} ${p.name}`}
          onClick={onToggle}
        >
          {ready ? "Manage" : "Set up"}
        </button>
      </div>
      {open && (
        <div className="provider-form provider-setup">
          {p.local ? (
            <>
              {info?.running ? (
                info.models?.length ? (
                  <>
                    <p>
                      {p.short} is running on this PC. Your agents can use these
                      models:
                    </p>
                    <ul className="setup-models">
                      {info.models.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <>
                    <p>
                      {p.short} is running but has no models yet. Download one,
                      then check again:
                    </p>
                    {setup.pull && (
                      <Command provider={p} step="pull" command={setup.pull} />
                    )}
                  </>
                )
              ) : info?.installed ? (
                <>
                  <p>
                    {p.short} isn’t running. Open the {p.short} app, or start it
                    with:
                  </p>
                  {setup.start && (
                    <Command provider={p} step="start" command={setup.start} />
                  )}
                </>
              ) : (
                <>
                  <p>
                    {p.short} runs AI models on this computer, free and without
                    the internet. Install it, download a model, then check
                    again.
                  </p>
                  {setup.download && (
                    <button
                      type="button"
                      className="pill-btn pill-light setup-download"
                      onClick={() => openLink(setup.download!)}
                    >
                      Download {p.short} ↗
                    </button>
                  )}
                </>
              )}
            </>
          ) : ready ? (
            <p>
              Signed in as <strong>{info?.email ?? "your account"}</strong>.
              Agents on this provider use {PLAN[p.id] ?? "your plan"}, with no
              API key. Your sign-in stays on this computer.
            </p>
          ) : (
            <ol className="setup-steps">
              {info?.installed ? (
                <Done>{`${p.short} app is installed.`}</Done>
              ) : (
                <li className="setup-step">
                  <span>
                    Install the {p.id === "codex" ? "Codex" : p.short} app once.
                    {setup.needsNode && (
                      <>
                        {" "}
                        Needs{" "}
                        <a
                          href="https://nodejs.org"
                          onClick={(e) => {
                            e.preventDefault();
                            openLink("https://nodejs.org");
                          }}
                        >
                          Node.js
                        </a>
                        .
                      </>
                    )}
                  </span>
                  {setup.install && (
                    <Command
                      provider={p}
                      step="install"
                      command={setup.install}
                    />
                  )}
                </li>
              )}
              <li className="setup-step">
                <span>
                  Sign in. {SIGN_IN_HINT[p.id] ?? "Sign in when it asks."}
                </span>
                {setup.signIn && (
                  <Command provider={p} step="signIn" command={setup.signIn} />
                )}
              </li>
              <li className="setup-step">
                <span>Come back here and choose Check again.</span>
              </li>
            </ol>
          )}
          <div className="setup-actions">
            <button
              type="button"
              className="pill-btn"
              disabled={checking}
              onClick={() => void check()}
            >
              {checking ? "Checking…" : "Check again"}
            </button>
            <a
              className="provider-key-link"
              href={p.keyUrl}
              onClick={(e) => {
                e.preventDefault();
                openLink(p.keyUrl);
              }}
            >
              Setup guide ↗
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
