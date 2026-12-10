import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  providerById,
  providers,
  type ModelChoice,
  type ProviderId,
} from "@shared/models";
import type {
  AccountsStatus,
  AppsStatus,
  KeyStatus,
  Settings,
} from "@shared/types";
import { api } from "./api";
import KeyForm from "./KeyForm";
import VaultPanel from "./VaultPanel";
import ProviderLogo from "./ProviderLogo";
import AccountRow from "./AccountRow";
import { applyLiveModels } from "./liveModels";

/** Provider select + model input (with suggestions) + optional connection test. */
export function ModelPicker({
  value,
  keys,
  onChange,
  label,
}: {
  value: ModelChoice;
  keys: KeyStatus;
  onChange: (choice: ModelChoice) => void;
  label: string;
}) {
  const id = useId();
  const [model, setModel] = useState(value.model);
  const [test, setTest] = useState<{
    state: "idle" | "busy" | "ok" | "fail";
    error?: string;
  }>({
    state: "idle",
  });

  const commit = (next: ModelChoice) => {
    setTest({ state: "idle" });
    if (
      next.model.trim() &&
      (next.model !== value.model || next.provider !== value.provider)
    )
      onChange({ provider: next.provider, model: next.model.trim() });
  };

  return (
    <div className="model-picker">
      <select
        aria-label={`${label} provider`}
        value={value.provider}
        onChange={(e) => {
          const provider = e.target.value as ProviderId;
          const first = providerById(provider)!.models[0];
          setModel(first);
          commit({ provider, model: first });
        }}
      >
        {providers.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
            {keys[p.id] ? "" : " (no key)"}
          </option>
        ))}
      </select>
      <input
        aria-label={`${label} model`}
        list={`${id}-models`}
        value={model}
        spellCheck={false}
        onChange={(e) => setModel(e.target.value)}
        onBlur={() => commit({ provider: value.provider, model })}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit({ provider: value.provider, model });
        }}
      />
      <datalist id={`${id}-models`}>
        {providerById(value.provider)!.models.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <button
        type="button"
        className="btn"
        disabled={!keys[value.provider] || test.state === "busy"}
        title={
          keys[value.provider]
            ? "Send a tiny test message"
            : "Add a key for this provider first"
        }
        onClick={async () => {
          setTest({ state: "busy" });
          const res = await api().keys.test({
            provider: value.provider,
            model: model.trim() || value.model,
          });
          setTest(
            res.ok ? { state: "ok" } : { state: "fail", error: res.error },
          );
        }}
      >
        {test.state === "busy" ? "Testing…" : "Test"}
      </button>
      {test.state === "ok" && <span className="test-ok">✓ Works</span>}
      {test.state === "fail" && (
        <p className="form-error" role="alert">
          {test.error ?? "That didn't work."}
        </p>
      )}
    </div>
  );
}

export const initial = (name: string) => (name.trim()[0] ?? "?").toUpperCase();

export type SettingsTab =
  | "computer"
  | "phone"
  | "ai"
  | "vault"
  | "import"
  | "account"
  | "billing"
  | "app"
  | "appearance";

const APP_VERSION = "0.1.0";

const svg = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {d}
  </svg>
);

const NAV_ICONS: Partial<Record<SettingsTab, ReactNode>> = {
  computer: svg(
    <>
      <rect x="4" y="5" width="16" height="11" rx="2" />
      <path d="M2.5 19h19" />
    </>,
  ),
  phone: svg(
    <>
      <rect x="7" y="3" width="10" height="18" rx="2" />
      <path d="M11 18h2" />
    </>,
  ),
  ai: svg(
    <path d="M11 3 12.6 8.4 18 10l-5.4 1.6L11 17l-1.6-5.4L4 10l5.4-1.6ZM18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8Z" />,
  ),
  vault: svg(
    <>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
    </>,
  ),
  import: svg(<path d="M4 8h14l-3-3M20 16H6l3 3" />),
  billing: svg(
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 10h18" />
    </>,
  ),
  appearance: svg(
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-.9.7-1.7 1.7-1.7H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z" />
      <circle cx="7.5" cy="11" r="1" />
      <circle cx="10" cy="7.5" r="1" />
      <circle cx="14.5" cy="7.5" r="1" />
    </>,
  ),
};

const TITLES: Record<SettingsTab, string> = {
  computer: "This computer",
  phone: "Phone & devices",
  ai: "AI",
  vault: "Vault",
  import: "Import & export",
  account: "Your account",
  billing: "Plan & billing",
  app: "This app",
  appearance: "Appearance",
};

/** words that find a page in Search settings, besides its title */
const KEYWORDS: Record<SettingsTab, string> = {
  computer: "sidebar color picture glance pc windows",
  phone: "mobile pair devices",
  ai: "model provider claude openai gemini grok mistral deepseek kimi openrouter api key composio usage limit",
  vault: "password login secret credentials keys",
  import: "export backup file move",
  account: "email name sign out login profile",
  billing: "plan free pro subscription payment",
  app: "version about update",
  appearance: "theme dark light look",
};

const GROUPS: SettingsTab[][] = [
  ["computer", "phone", "ai", "vault", "import"],
  ["account", "billing"],
  ["app", "appearance"],
];

/* ---------- sidebar colour (kept on this PC only) ---------- */
export const SIDEBAR_COLORS = [
  "",
  "#3b82f6",
  "#0ea592",
  "#d9a52b",
  "#e0484f",
  "#9067d6",
];
const TINT_KEY = "kaamivo.sidebarColor";

export function readSidebarColor(): string {
  try {
    return localStorage.getItem(TINT_KEY) ?? "";
  } catch {
    return "";
  }
}

export function applySidebarColor(color: string) {
  const root = document.documentElement;
  if (color) root.style.setProperty("--sidebar-tint", color);
  else root.style.removeProperty("--sidebar-tint");
}

function saveSidebarColor(color: string) {
  try {
    if (color) localStorage.setItem(TINT_KEY, color);
    else localStorage.removeItem(TINT_KEY);
  } catch {
    // storage blocked: the colour still applies until the app restarts
  }
  applySidebarColor(color);
}

const LOGO = (
  <svg viewBox="-1 0 32 30">
    <path
      d="M11 1H27Q29 1 29 3V20Q29 22 27 22H18Q9 22 9 13V3Q9 1 11 1Z"
      fill="#3066ef"
    />
    <circle cx="6.5" cy="20.5" r="6.5" fill="#3066ef" />
    <circle cx="18" cy="17" r="5" fill="#fff" />
  </svg>
);

/** The left column while Settings is open. */
export function SettingsNav({
  tab,
  onTab,
  account,
}: {
  tab: SettingsTab;
  onTab: (tab: SettingsTab) => void;
  account: Settings["account"];
}) {
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);

  // "/" jumps to the search box, unless you are typing somewhere
  useEffect(() => {
    const slash = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.altKey &&
        !target?.closest("input, textarea, select, [contenteditable]")
      ) {
        event.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", slash);
    return () => window.removeEventListener("keydown", slash);
  }, []);

  const q = query.trim().toLowerCase();
  const matches = (id: SettingsTab) =>
    !q || `${TITLES[id]} ${KEYWORDS[id]}`.toLowerCase().includes(q);
  // a page opened from elsewhere (At a glance) always shows in the menu
  useEffect(() => {
    if (!matches(tab)) setQuery("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  const subtitle: Partial<Record<SettingsTab, string>> = {
    account: account?.email ?? "Not signed in",
    app: APP_VERSION,
  };
  const groups = GROUPS.map((group) => group.filter(matches)).filter(
    (group) => group.length > 0,
  );

  const badge = (id: SettingsTab) => {
    if (id === "account")
      return (
        <span className="sn-badge" aria-hidden="true">
          {account ? initial(account.name || account.email) : "?"}
        </span>
      );
    if (id === "app")
      return (
        <span className="sn-badge sn-logo" aria-hidden="true">
          {LOGO}
        </span>
      );
    return NAV_ICONS[id];
  };

  return (
    <aside className="settings-nav" aria-label="Settings menu">
      <div className="settings-nav-top">
        <label className="settings-search">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" />
            <path d="m20 20-4.2-4.2" />
          </svg>
          <span className="sr-only">Search settings</span>
          <input
            ref={search}
            type="search"
            placeholder="Search settings"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <kbd aria-hidden="true">/</kbd>
        </label>
      </div>
      <nav aria-label="Settings sections">
        {groups.length === 0 && (
          <p className="sidebar-empty">No settings match “{query.trim()}”.</p>
        )}
        {groups.map((group) => (
          <div key={group[0]} className="settings-nav-group">
            {group.map((id) => (
              <button
                key={id}
                type="button"
                className={`settings-nav-item${tab === id ? " is-active" : ""}`}
                aria-current={tab === id ? "page" : undefined}
                onClick={() => onTab(id)}
              >
                {badge(id)}
                <span className="sn-text">
                  <span>{TITLES[id]}</span>
                  {subtitle[id] && <small>{subtitle[id]}</small>}
                </span>
              </button>
            ))}
          </div>
        ))}
      </nav>
    </aside>
  );
}

function ProviderRow({
  provider: p,
  ready,
  open,
  onToggle,
  keys,
  onKeys,
  account,
  onCheck,
}: {
  provider: (typeof providers)[number];
  account?: AccountsStatus[keyof AccountsStatus];
  onCheck: () => void;
  ready: boolean;
  open: boolean;
  onToggle: () => void;
  keys: KeyStatus;
  onKeys: (keys: KeyStatus) => void;
}) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState("");
  const signIn = async () => {
    setError("");
    setSigningIn(true);
    try {
      onKeys(await api().keys.login(p.id));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message.replace(
              /^Error invoking remote method '[^']+': (Error: )?/,
              "",
            )
          : "Sign-in didn't work. Try again.",
      );
    } finally {
      setSigningIn(false);
    }
  };
  return (
    <div className="provider-row">
      <div className="settings-row">
        <span className="provider-logo" aria-hidden="true">
          <ProviderLogo id={p.id} />
        </span>
        <span className="settings-row-text">
          <span>{p.name}</span>
          <small>
            {p.api === "cli" ? (
              account?.signedIn ? (
                <>
                  <i className="ok-dot" /> Ready ·{" "}
                  {account.email ?? "Signed in"}
                </>
              ) : account?.installed ? (
                "Claude Code found · Not signed in"
              ) : (
                "Not set up · Use your Claude account"
              )
            ) : ready ? (
              <>
                <i className="ok-dot" /> Ready · Your own key
              </>
            ) : p.login ? (
              "Not set up · Sign in or add a key"
            ) : (
              "Not set up · Add your own key"
            )}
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
      {open && p.api === "cli" && (
        <div className="provider-form provider-account">
          {account?.signedIn ? (
            <p>
              Signed in as <strong>{account.email ?? "your account"}</strong> in
              Claude Code. Agents on this provider use your Claude plan. They
              can only reply with text; they never run tools on this PC.
            </p>
          ) : (
            <ol>
              <li>
                {account?.installed ? (
                  "Claude Code is installed."
                ) : (
                  <>
                    Install{" "}
                    <a
                      href={p.keyUrl}
                      onClick={(e) => {
                        e.preventDefault();
                        void api().openExternal(p.keyUrl);
                      }}
                    >
                      Claude Code ↗
                    </a>
                  </>
                )}
              </li>
              <li>
                Open a terminal, run <code>claude</code> and sign in with your
                Claude account.
              </li>
              <li>Come back here and press Check again.</li>
            </ol>
          )}
          <button type="button" className="pill-btn" onClick={onCheck}>
            Check again
          </button>
        </div>
      )}
      {open && p.api !== "cli" && (
        <div className="provider-form">
          {p.login && !ready && (
            <div className="provider-signin">
              {signingIn ? (
                <>
                  <span className="provider-signin-wait">
                    Finish signing in in your browser…
                  </span>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => void api().keys.cancelLogin()}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="pill-btn pill-light"
                  onClick={() => void signIn()}
                >
                  <ProviderLogo id={p.id} /> Sign in with {p.short}
                </button>
              )}
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <span className="provider-or">or paste a key</span>
            </div>
          )}
          <KeyForm provider={p.id} keys={keys} onKeys={onKeys} />
          {["anthropic", "openai", "gemini"].includes(p.id) && !ready && (
            <small className="provider-note">
              {p.short} doesn't let other apps sign in with your {p.short}{" "}
              account, so Kaamivo uses an API key.
            </small>
          )}
        </div>
      )}
    </div>
  );
}

/** Composio: the service that runs app sign-ins (Connect apps). */
function ComposioRow() {
  const [status, setStatus] = useState<AppsStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    void api().apps.status().then(setStatus);
  }, []);
  const ready = status?.connectVia === "own-key";
  const viaBroker = status?.connectVia === "broker";
  const save = async (value: string | null) => {
    setError("");
    try {
      setStatus(await api().apps.setComposioKey(value));
      setKey("");
      setOpen(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message.replace(
              /^Error invoking remote method '[^']+': (Error: )?/,
              "",
            )
          : "Couldn't save the key.",
      );
    }
  };
  return (
    <div className="card settings-list">
      <div className="provider-row">
        <div className="settings-row">
          <span className="provider-logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="composio-mark">
              <path d="M4 12a8 8 0 0 1 13.7-5.6M20 12a8 8 0 0 1-13.7 5.6M8 12h8" />
            </svg>
          </span>
          <span className="settings-row-text">
            <span>Composio</span>
            <small>
              {ready ? (
                <>
                  <i className="ok-dot" /> Ready · Connect apps in the
                  Marketplace
                </>
              ) : viaBroker ? (
                <>
                  <i className="ok-dot" /> Ready · Kaamivo's connection service
                </>
              ) : (
                "Not set up · Runs the sign-in for Connect apps"
              )}
            </small>
          </span>
          <button
            type="button"
            className="pill-btn"
            aria-expanded={open}
            aria-label={`${ready ? "Manage" : viaBroker ? "Use your own key for" : "Set up"} Composio`}
            onClick={() => setOpen(!open)}
          >
            {ready ? "Manage" : viaBroker ? "Own key" : "Set up"}
          </button>
        </div>
        {open && (
          <form
            className="provider-form"
            onSubmit={(e) => {
              e.preventDefault();
              void save(key);
            }}
          >
            {ready ? (
              <div className="composio-ready">
                <span>A Composio key is saved on this PC, encrypted.</span>
                <button
                  type="button"
                  className="btn"
                  onClick={() => void save(null)}
                >
                  Remove key
                </button>
              </div>
            ) : (
              <>
                <div className="key-row">
                  <input
                    type="password"
                    aria-label="Composio API key"
                    placeholder="Paste your Composio project key (ak_…)"
                    autoComplete="off"
                    spellCheck={false}
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={!key.trim()}
                  >
                    Save key
                  </button>
                </div>
                <a
                  className="provider-key-link"
                  href="https://platform.composio.dev"
                  onClick={(e) => {
                    e.preventDefault();
                    void api().openExternal("https://platform.composio.dev");
                  }}
                >
                  Get a Composio key ↗ (Settings → API Keys)
                </a>
              </>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

function ComingSoon({ what }: { what: string }) {
  return (
    <div className="card settings-soon">
      <strong>Coming soon</strong>
      <p className="card-sub">{what}</p>
    </div>
  );
}

export default function SettingsView({
  tab,
  onTab,
  onClose,
  settings,
  keys,
  onSettings,
  onKeys,
}: {
  tab: SettingsTab;
  onTab: (tab: SettingsTab) => void;
  onClose: () => void;
  settings: Settings;
  keys: KeyStatus;
  onSettings: (settings: Settings) => void;
  onKeys: (keys: KeyStatus) => void;
}) {
  const update = async (patch: Partial<Settings>) =>
    onSettings(await api().settings.update(patch));
  const [tint, setTint] = useState(readSidebarColor);
  const [openProvider, setOpenProvider] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [accounts, setAccounts] = useState<AccountsStatus>({});
  // keep the latest onKeys without re-running the check on every render;
  // a check that started before a newer key change is thrown away
  const keysSink = useRef(onKeys);
  keysSink.current = onKeys;
  const keyVersion = useRef(0);
  const setKeysNow = useCallback((next: KeyStatus) => {
    keyVersion.current += 1;
    keysSink.current(next);
  }, []);
  const checkAll = useCallback(async () => {
    const started = keyVersion.current;
    const [nextKeys, nextAccounts] = await Promise.all([
      api().keys.status(),
      api().keys.accounts(),
    ]);
    applyLiveModels(nextAccounts);
    setAccounts(nextAccounts);
    if (keyVersion.current === started) keysSink.current(nextKeys);
  }, []);
  useEffect(() => {
    if (tab === "ai") void checkAll();
  }, [tab, checkAll]);
  const [checking, setChecking] = useState(false);
  const ready = providers.filter((p) => keys[p.id]).length;
  // providers that take a pasted API key (the rest sign in or run locally)
  const keyed = providers.filter((p) => p.api !== "cli" && !p.local);

  const subline: Record<SettingsTab, string> = {
    computer: `Kaamivo ${APP_VERSION} · Settings for this PC`,
    phone: "Use your agents from your phone",
    ai: "For this computer · Connect the AI your agents think with.",
    vault: "For this computer · Passwords and logins your agents can use.",
    import: "Move your agents and chats in or out",
    account: settings.account?.email ?? "Not signed in",
    billing: "Free",
    app: `Kaamivo for Windows · version ${APP_VERSION}`,
    appearance: "How Kaamivo looks",
  };

  return (
    <section className="settings" aria-label="Settings">
      <header className="page-header settings-head">
        <div>
          <h1>{TITLES[tab]}</h1>
          <p>{subline[tab]}</p>
        </div>
        <button
          type="button"
          className="settings-close"
          aria-label="Close settings"
          title="Close"
          onClick={onClose}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </header>

      {tab === "computer" && (
        <>
          <h2 className="settings-group">At a glance</h2>
          <div className="card settings-list">
            <button
              type="button"
              className="settings-row"
              onClick={() => onTab("phone")}
            >
              <span>Phone & devices</span>
              <span className="settings-row-end">Not set up ›</span>
            </button>
            <button
              type="button"
              className="settings-row"
              onClick={() => onTab("ai")}
            >
              <span>AI</span>
              <span className="settings-row-end">
                {ready === 0 ? "No keys yet" : `${ready} ready`} ›
              </span>
            </button>
          </div>

          <h2 className="settings-group">In the sidebar</h2>
          <div className="card settings-list">
            <div className="settings-row">
              <span className="settings-row-text">
                <span>Sidebar color</span>
                <small>Tints the top of the sidebar.</small>
              </span>
              <div
                className="swatches"
                role="radiogroup"
                aria-label="Sidebar color"
              >
                {SIDEBAR_COLORS.map((color) => (
                  <button
                    key={color || "none"}
                    type="button"
                    role="radio"
                    aria-checked={tint === color}
                    aria-label={color ? `Color ${color}` : "No color"}
                    className={`swatch${color ? "" : " swatch-none"}`}
                    style={color ? { background: color } : undefined}
                    onClick={() => {
                      setTint(color);
                      saveSidebarColor(color);
                    }}
                  />
                ))}
              </div>
            </div>
            <div className="settings-row">
              <span className="settings-row-text">
                <span>Sidebar picture</span>
                <small>An image faded into the top of the sidebar.</small>
              </span>
              <button type="button" className="btn" disabled>
                Coming soon
              </button>
            </div>
          </div>
        </>
      )}

      {tab === "ai" && (
        <>
          <div className="settings-group-row">
            <h2 className="settings-group">No key needed</h2>
            <button
              type="button"
              className="link-btn"
              disabled={checking}
              onClick={async () => {
                setChecking(true);
                try {
                  await checkAll();
                } finally {
                  setChecking(false);
                }
              }}
            >
              {checking ? "Checking…" : "Check again"}
            </button>
          </div>
          <p className="ai-intro">
            Use the AI plans you already have, or models that run on this PC.
            Set one up once and every agent can use it.
          </p>
          <div className="card settings-list">
            {providers
              .filter((p) => p.api === "cli" || p.local)
              .map((p) => (
                <AccountRow
                  key={p.id}
                  provider={p}
                  info={accounts[p.id]}
                  open={openProvider === p.id}
                  onToggle={() =>
                    setOpenProvider(openProvider === p.id ? null : p.id)
                  }
                  onCheck={checkAll}
                />
              ))}
          </div>
          <h2 className="settings-group">API keys</h2>
          <p className="ai-intro">
            Pay as you go, billed by each provider. Keys are encrypted on this
            PC and only sent to that provider.
          </p>
          <div className="card settings-list">
            {keyed
              .filter((p) => p.featured)
              .map((p) => (
                <ProviderRow
                  key={p.id}
                  provider={p}
                  ready={!!keys[p.id]}
                  open={openProvider === p.id}
                  onToggle={() =>
                    setOpenProvider(openProvider === p.id ? null : p.id)
                  }
                  keys={keys}
                  onKeys={setKeysNow}
                  account={accounts[p.id]}
                  onCheck={() => void checkAll()}
                />
              ))}
            <button
              type="button"
              className="settings-row more-providers"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(!moreOpen)}
            >
              <span>More providers</span>
              <span className="settings-row-end">
                {keyed.filter((p) => !p.featured).length} {moreOpen ? "⌄" : "›"}
              </span>
            </button>
            {moreOpen &&
              keyed
                .filter((p) => !p.featured)
                .map((p) => (
                  <ProviderRow
                    key={p.id}
                    provider={p}
                    ready={!!keys[p.id]}
                    open={openProvider === p.id}
                    onToggle={() =>
                      setOpenProvider(openProvider === p.id ? null : p.id)
                    }
                    keys={keys}
                    onKeys={setKeysNow}
                    account={accounts[p.id]}
                    onCheck={() => void checkAll()}
                  />
                ))}
          </div>
          <h2 className="settings-group">Other services</h2>
          <ComposioRow />

          <h2 className="settings-group">Default model</h2>
          <div className="card">
            <p className="card-sub">
              Agents use this unless you picked a model when creating them. You
              can type any model ID.
            </p>
            <ModelPicker
              key={`${settings.defaultModel.provider}:${settings.defaultModel.model}`}
              label="Default"
              value={settings.defaultModel}
              keys={keys}
              onChange={(defaultModel) => void update({ defaultModel })}
            />
          </div>
        </>
      )}

      {tab === "account" && (
        <>
          <div className="card settings-list">
            <div className="settings-row">
              <span className="settings-row-text">
                <span>Your name and email</span>
                <small>
                  {settings.account
                    ? `${settings.account.name} · ${settings.account.email}`
                    : "Not signed in"}
                </small>
              </span>
              <span className="avatar" aria-hidden="true">
                {initial(settings.account?.name ?? "?")}
              </span>
            </div>
          </div>
          <h2 className="settings-group">Kaamivo account</h2>
          <div className="card settings-list">
            <div className="settings-row">
              <span className="sn-badge" aria-hidden="true">
                {initial(settings.account?.name ?? "?")}
              </span>
              <span className="settings-row-text">
                <span>
                  {settings.account
                    ? `Signed in as ${settings.account.email}`
                    : "Sign in to Kaamivo"}
                </span>
                <small>Your agents, on this computer.</small>
              </span>
              {settings.account && (
                <button
                  type="button"
                  className="pill-btn pill-light"
                  onClick={() => void update({ account: null })}
                >
                  Sign out
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {tab === "app" && (
        <div className="card settings-list">
          <div className="settings-row">
            <span>Version</span>
            <span className="settings-row-end">{APP_VERSION}</span>
          </div>
          <div className="settings-row">
            <span className="settings-row-text">
              <span>What agents can do</span>
              <small>
                Agents write, search the web, use your connected apps and, if
                you turn it on, your computer. They ask before each step that
                changes something.
              </small>
            </span>
          </div>
        </div>
      )}

      {tab === "phone" && (
        <ComingSoon what="Pair your phone to chat with your agents on the go." />
      )}
      {tab === "vault" && <VaultPanel onOpenAi={() => onTab("ai")} />}
      {tab === "import" && (
        <ComingSoon what="Export your agents and chats, or bring them in from a file." />
      )}
      {tab === "billing" && (
        <ComingSoon what="You are on the Free plan. Paid plans are coming soon." />
      )}
      {tab === "appearance" && (
        <ComingSoon what="Kaamivo uses the dark theme for now. More looks are coming soon." />
      )}
    </section>
  );
}
