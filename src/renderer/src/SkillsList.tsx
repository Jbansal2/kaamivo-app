import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { Agent } from "@shared/agents";
import {
  SKILL_CATEGORIES,
  skills,
  type Skill,
  type SkillCategory,
} from "@shared/skills";

const LOOK: Record<SkillCategory, { color: string; icon: ReactNode }> = {
  Planning: {
    color: "#e8862a",
    icon: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="m8.5 12.2 2.4 2.4 4.6-5" />
      </>
    ),
  },
  Research: {
    color: "#3d7be0",
    icon: (
      <>
        <circle cx="11" cy="11" r="6" />
        <path d="m20 20-4.5-4.5" />
      </>
    ),
  },
  Writing: {
    color: "#c2477f",
    icon: <path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" />,
  },
  Sales: {
    color: "#249a6a",
    icon: <path d="M4 17l5-5 4 4 7-8M15 8h5v5" />,
  },
  Marketing: {
    color: "#7a5ad8",
    icon: (
      <path d="M4 10v4h3l6 4V6l-6 4H4ZM17 9a4 4 0 0 1 0 6M19.5 6.5a7.5 7.5 0 0 1 0 11" />
    ),
  },
  Productivity: {
    color: "#1f8f9c",
    icon: (
      <>
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M4 10h16M9 3v4m6-4v4" />
      </>
    ),
  },
};

function InstallMenu({
  skill,
  agents,
  onToggle,
}: {
  skill: Skill;
  agents: Agent[];
  onToggle: (agentId: string, on: boolean) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [find, setFind] = useState("");
  // the menu floats above the dialog, so it's never cut off
  const [place, setPlace] = useState<CSSProperties>({});
  const box = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const toggle = () => {
    if (open) return setOpen(false);
    const r = box.current?.getBoundingClientRect();
    if (r) {
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      const up = below < 260 && above > below;
      setPlace({
        position: "fixed",
        right: Math.max(8, window.innerWidth - r.right),
        zIndex: 1000,
        ...(up
          ? { top: "auto", bottom: window.innerHeight - r.top + 6 }
          : { top: r.bottom + 6, bottom: "auto" }),
        maxHeight: Math.min(320, up ? above : below),
      });
    }
    setFind("");
    setOpen(true);
  };
  const q = find.trim().toLowerCase();
  const shown = q
    ? agents.filter((a) => a.name.toLowerCase().includes(q))
    : agents;
  const installedOn = agents.filter((a) => a.skills?.includes(skill.id));

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !menu.current?.contains(t))
        setOpen(false);
    };
    // Escape closes just this menu, not the dialog around it
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc, true);
    };
  }, [open]);

  if (!agents.length)
    return (
      <button
        type="button"
        className="skill-install"
        disabled
        title="Create an agent first"
      >
        Install
      </button>
    );

  return (
    <div className="skill-install-wrap" ref={box}>
      <button
        type="button"
        className={`skill-install${installedOn.length ? " is-installed" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Install ${skill.name}`}
        onClick={toggle}
      >
        {installedOn.length ? "Installed" : "Install"}
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m7 10 5 5 5-5" />
        </svg>
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            className="skill-menu"
            role="menu"
            aria-label={`Agents for ${skill.name}`}
            style={place}
          >
            <p>Install on</p>
            {agents.length > 6 && (
              <input
                className="skill-menu-find"
                type="search"
                placeholder="Find an agent"
                aria-label="Find an agent"
                value={find}
                autoFocus
                onChange={(e) => setFind(e.target.value)}
              />
            )}
            {!shown.length && <p>No agents match.</p>}
            {shown.map((a) => {
              const on = !!a.skills?.includes(skill.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={on}
                  disabled={busy !== null}
                  onClick={async () => {
                    setBusy(a.id);
                    try {
                      await onToggle(a.id, !on);
                    } finally {
                      setBusy(null);
                    }
                  }}
                >
                  <span
                    className="skill-menu-dot"
                    style={{ background: a.color }}
                  />
                  <span className="skill-menu-name">{a.name}</span>
                  <span className="skill-menu-check" aria-hidden="true">
                    {on ? "✓" : ""}
                  </span>
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}

/** Skills you can install on your agents. */
export default function SkillsList({
  query,
  agents,
  onToggle,
}: {
  query: string;
  agents: Agent[];
  onToggle: (agentId: string, skillId: string, on: boolean) => Promise<void>;
}) {
  const [category, setCategory] = useState<SkillCategory | "All">("All");
  const q = query.trim().toLowerCase();
  const shown = skills.filter(
    (s) =>
      (category === "All" || s.category === category) &&
      `${s.name} ${s.category} ${s.description}`.toLowerCase().includes(q),
  );
  const groups = SKILL_CATEGORIES.filter((c) =>
    shown.some((s) => s.category === c),
  );

  return (
    <section className="skills" aria-label="Skills">
      <div className="apps-categories" role="group" aria-label="Category">
        {(["All", ...SKILL_CATEGORIES] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>

      {groups.map((group) => {
        const look = LOOK[group];
        return (
          <section className="apps-group" key={group} aria-label={group}>
            <header>
              <h2>{group}</h2>
            </header>
            <ul className="apps-grid">
              {shown
                .filter((skill) => skill.category === group)
                .map((skill) => {
                  const on = agents.filter((a) => a.skills?.includes(skill.id));
                  return (
                    <li
                      key={skill.id}
                      className="app-card skill-row"
                      style={{ "--tile": look.color } as CSSProperties}
                    >
                      <span className="skill-tile" aria-hidden="true">
                        <svg viewBox="0 0 24 24">{look.icon}</svg>
                      </span>
                      <div className="app-card-copy">
                        <h3>{skill.name}</h3>
                        <p title={skill.description}>{skill.description}</p>
                        {on.length > 0 && (
                          <small className="skill-on">
                            Installed on {on.map((a) => a.name).join(", ")}
                          </small>
                        )}
                      </div>
                      <InstallMenu
                        skill={skill}
                        agents={agents}
                        onToggle={(agentId, value) =>
                          onToggle(agentId, skill.id, value)
                        }
                      />
                    </li>
                  );
                })}
            </ul>
          </section>
        );
      })}
      {shown.length === 0 && (
        <p className="apps-empty" role="status">
          No skills found. Try another name or category.
        </p>
      )}
    </section>
  );
}
