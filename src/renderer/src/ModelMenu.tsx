import { THINKING_LEVELS, type ThinkingLevel } from "@shared/agents";
import { useCallback, useEffect, useRef, useState } from "react";
import { providerById, providers, type ModelChoice } from "@shared/models";
import type { ClaudeUsage, KeyStatus, UsageWindow } from "@shared/types";
import { api } from "./api";
import { ago } from "./ago";
import { modelName } from "./modelName";
import { useDismiss } from "./useDismiss";
import ProviderLogo from "./ProviderLogo";

const same = (a?: ModelChoice, b?: ModelChoice) =>
  !!a && !!b && a.provider === b.provider && a.model === b.model;

/** "12:10 AM", or "Fri 8:30 PM" when it isn't today */
function resetTime(iso: string, now = new Date()) {
  const at = new Date(iso);
  const time = at.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  return at.toDateString() === now.toDateString()
    ? time
    : `${at.toLocaleDateString([], { weekday: "short" })} ${time}`;
}

function UsageBar({ label, window }: { label: string; window: UsageWindow }) {
  const left = Math.max(0, Math.round((1 - window.used) * 100));
  const low = left <= 20;
  return (
    <div className={`usage-row${low ? " is-low" : ""}`}>
      <div className="usage-line">
        <span>{label}</span>
        <span>
          <strong>{left}% left</strong> · resets {resetTime(window.resetsAt)}
        </span>
      </div>
      <div
        className="usage-bar"
        role="meter"
        aria-label={`${label} Claude usage`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={100 - left}
      >
        <i style={{ width: `${Math.min(100, window.used * 100)}%` }} />
      </div>
    </div>
  );
}

const SHOWN = 4;

const Tick = () => (
  <svg className="mm-tick" viewBox="0 0 24 24" aria-hidden="true">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

const CHEVRONS = {
  up: "m6 15 6-6 6 6",
  down: "m6 9 6 6 6-6",
  right: "m9 6 6 6-6 6",
};
const Chevron = ({ dir }: { dir: keyof typeof CHEVRONS }) => (
  <svg className="mm-chevron" viewBox="0 0 24 24" aria-hidden="true">
    <path d={CHEVRONS[dir]} />
  </svg>
);

/** The model button in the chat header and the menu it opens. */
/** Thinking levels, like OpenMausBot: what each one does, and its bars. */
const THINKING: Record<
  ThinkingLevel,
  { label: string; hint: string; bars: number }
> = {
  auto: {
    label: "Auto",
    hint: "Recommended. Effort is picked per message.",
    bars: 3,
  },
  low: { label: "Low", hint: "Fastest answers for simple things.", bars: 1 },
  medium: {
    label: "Medium",
    hint: "Thinks a little before answering.",
    bars: 2,
  },
  high: {
    label: "High",
    hint: "Thinks carefully. Good for plans and research.",
    bars: 3,
  },
  xhigh: {
    label: "X-High",
    hint: "Deep reasoning for hard, multi-step work.",
    bars: 4,
  },
  max: {
    label: "Max",
    hint: "The deepest reasoning. Slowest, and uses the most of your plan.",
    bars: 5,
  },
};

export default function ModelMenu({
  agentName,
  own,
  fallback,
  keys,
  onPick,
  onManage,
  thinking = "auto",
  onThinking,
}: {
  agentName: string;
  /** the agent's own model; missing means it uses the default */
  own?: ModelChoice;
  fallback: ModelChoice;
  keys: KeyStatus;
  onPick: (choice: ModelChoice | undefined) => void;
  onManage: () => void;
  /** how hard the agent thinks (Claude Code's effort) */
  thinking?: ThinkingLevel;
  onThinking?: (level: ThinkingLevel) => void;
}) {
  const [open, setOpen] = useState(false);
  const [thinkingOpen, setThinkingOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [usage, setUsage] = useState<ClaudeUsage | null>(null);
  const [checking, setChecking] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(wrap, open, close);

  // the plan's usage, as Claude Code last reported it
  useEffect(() => {
    if (!open || !keys.claudecode) return;
    let live = true;
    void (async () => {
      const saved = await api().keys.usage();
      if (!live) return;
      setUsage(saved);
      // older than a minute (or never seen): ask Claude Code again
      const fresh =
        saved && Date.now() - new Date(saved.checkedAt).getTime() < 60_000;
      if (fresh) return;
      setChecking(true);
      try {
        const next = await api().keys.refreshUsage();
        if (live && next) setUsage(next);
      } finally {
        if (live) setChecking(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [open, keys.claudecode]);

  // search models, like OpenMausBot; the box is ready to type in on open
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return setQuery("");
    search.current?.focus();
  }, [open]);
  const q = query.trim().toLowerCase();
  const matches = (p: (typeof providers)[number], m: string) =>
    `${modelName(m)} ${m} ${p.name} ${p.short}`.toLowerCase().includes(q);

  const current = own ?? fallback;
  const pick = (choice: ModelChoice | undefined) => {
    setOpen(false);
    onPick(choice);
  };
  const provider = providerById(current.provider);
  const groups = providers.some((p) => keys[p.id])
    ? providers.filter((p) => keys[p.id])
    : providers.filter((p) => p.featured);
  const found = groups.some((p) => p.models.some((m) => matches(p, m)));

  return (
    <div className="model-menu-wrap" ref={wrap}>
      <button
        type="button"
        className="model-chip"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Model: ${provider?.name ?? current.provider} · ${current.model}${own ? "" : " (default)"}`}
        title={own ? "This agent's model" : "Default model"}
        onClick={() => setOpen(!open)}
      >
        <ProviderLogo id={current.provider} title={provider?.name} />
        {modelName(current.model)}
        <span
          className={`think-bars is-${thinking}`}
          aria-label={`Thinking: ${THINKING[thinking].label}`}
          title={`Thinking: ${THINKING[thinking].label}`}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <i
              key={n}
              className={n <= THINKING[thinking].bars ? "is-on" : ""}
              style={{ height: `${3 + n * 2}px` }}
            />
          ))}
        </span>
        <svg className="chip-chevron" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="model-menu" role="menu" aria-label="Choose a model">
          {keys.claudecode && (
            <section className="usage" aria-label="Claude usage">
              <div className="usage-head">
                <strong>Claude usage</strong>
                <small>
                  {checking && !usage
                    ? "checking…"
                    : usage
                      ? ago(usage.checkedAt) === "just now"
                        ? "checked just now"
                        : `checked ${ago(usage.checkedAt)}`
                      : "couldn't check right now"}
                </small>
              </div>
              {usage?.fiveHour && (
                <UsageBar label="5-hour" window={usage.fiveHour} />
              )}
              {usage?.week && <UsageBar label="Weekly" window={usage.week} />}
            </section>
          )}

          <label className="mm-search">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4.5 4.5" />
            </svg>
            <input
              ref={search}
              type="search"
              value={query}
              placeholder="Search models"
              aria-label="Search models"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && query) {
                  e.stopPropagation();
                  setQuery("");
                }
              }}
            />
            {query && (
              <button
                type="button"
                className="mm-search-clear"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  search.current?.focus();
                }}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M7 7l10 10M17 7 7 17" />
                </svg>
              </button>
            )}
          </label>

          {!q && (
            <button
              type="button"
              role="menuitemradio"
              aria-checked
              className="mm-item mm-current"
              onClick={() => setOpen(false)}
            >
              <ProviderLogo id={current.provider} />
              <span className="mm-text">
                <span>{modelName(current.model)}</span>
                <small>{`${agentName}'s model`}</small>
              </span>
              <Tick />
            </button>
          )}

          <div className="mm-scroll">
            {q && !found && <p className="mm-empty">No models match.</p>}
            {groups.map((p) => {
              const isOpen = expanded.has(p.id) || !!q;
              const matching = q
                ? p.models.filter((m) => matches(p, m))
                : p.models;
              if (!matching.length) return null;
              const models = isOpen ? matching : matching.slice(0, SHOWN);
              return (
                <div key={p.id} className="mm-group">
                  <div className="mm-group-name">
                    <ProviderLogo id={p.id} />
                    {p.short}
                    {!keys[p.id] && <small> · no key yet</small>}
                  </div>
                  {models.map((m) => {
                    const choice = { provider: p.id, model: m };
                    const on = same(current, choice);
                    return (
                      <button
                        key={m}
                        type="button"
                        role="menuitemradio"
                        aria-checked={on}
                        className="mm-item"
                        disabled={!keys[p.id]}
                        title={
                          keys[p.id]
                            ? `Use ${modelName(m)} for ${agentName}`
                            : "Add a key for this provider in Settings"
                        }
                        onClick={() => pick(choice)}
                      >
                        <span className="mm-text">
                          <span>{modelName(m)}</span>
                        </span>
                        {on && q && <Tick />}
                      </button>
                    );
                  })}
                  {!q && p.models.length > SHOWN && (
                    <button
                      type="button"
                      className="mm-more"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setExpanded((set) => {
                          const next = new Set(set);
                          if (next.has(p.id)) next.delete(p.id);
                          else next.add(p.id);
                          return next;
                        })
                      }
                    >
                      {isOpen
                        ? "Show fewer"
                        : `Show all ${p.models.length} models`}
                      <Chevron dir={isOpen ? "up" : "down"} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <hr />
          <button
            type="button"
            className="mm-item"
            aria-expanded={thinkingOpen}
            onClick={() => setThinkingOpen((t) => !t)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3Z" />
            </svg>
            <span className="mm-text">
              <span>Thinking</span>
            </span>
            <small className="mm-end">
              {THINKING[thinking].label}
              <Chevron dir={thinkingOpen ? "up" : "down"} />
            </small>
          </button>
          {thinkingOpen && (
            <div className="mm-thinking">
              <div
                className="mm-thinking-seg"
                role="radiogroup"
                aria-label="Thinking"
              >
                {THINKING_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    role="radio"
                    aria-checked={thinking === level}
                    className={thinking === level ? "is-on" : ""}
                    onClick={() => onThinking?.(level)}
                  >
                    {THINKING[level].label}
                  </button>
                ))}
              </div>
              <p>
                {THINKING[thinking].hint}
                {current.provider !== "claudecode" &&
                  " Works with Claude (your account)."}
              </p>
            </div>
          )}
          <button
            type="button"
            role="menuitem"
            className="mm-item"
            onClick={() => {
              setOpen(false);
              onManage();
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M10 2h4l.6 3 1.6.9 2.9-1 2 3.4-2.3 2v1.8l2.3 2-2 3.4-2.9-1-1.6.9-.6 3h-4l-.6-3-1.6-.9-2.9 1-2-3.4 2.3-2v-1.8l-2.3-2 2-3.4 2.9 1 1.6-.9Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <span className="mm-text">
              <span>Connect more AI accounts</span>
            </span>
            <span className="mm-end">
              <Chevron dir="right" />
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
