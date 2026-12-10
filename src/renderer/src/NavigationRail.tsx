import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Account } from "@shared/types";
import { appLogos } from "./appLogos";

const APP_LOGOS = ["Gmail", "Slack", "Notion"].map((name) => ({
  name,
  src: appLogos[name],
}));

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {d}
  </svg>
);

const ICONS = {
  phone: icon(
    <>
      <rect x="7" y="3" width="10" height="18" rx="2" />
      <path d="M11 18h2" />
    </>,
  ),
  settings: icon(
    <>
      <path d="M10 2h4l.6 3 1.6.9 2.9-1 2 3.4-2.3 2v1.8l2.3 2-2 3.4-2.9-1-1.6.9-.6 3h-4l-.6-3-1.6-.9-2.9 1-2-3.4 2.3-2v-1.8l-2.3-2 2-3.4 2.9 1 1.6-.9Z" />
      <circle cx="12" cy="12" r="3" />
    </>,
  ),
  schedule: icon(
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>,
  ),
  team: icon(
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.5 3.3-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.4 3.5 5.2" />
    </>,
  ),
  published: icon(
    <>
      <path d="M5 15c-1.5 1-2 3.5-2 6 2.5 0 5-.5 6-2" />
      <path d="M9 15 6 12c1.5-4 5-9 15-9 0 10-5 13.5-9 15Z" />
      <circle cx="15" cy="9" r="1.5" />
    </>,
  ),
  billing: icon(
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 10h18" />
    </>,
  ),
  switch: icon(<path d="M4 8h14l-3-3M20 16H6l3 3" />),
  help: icon(
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="m5.6 5.6 3.9 3.9m5 5 3.9 3.9m0-12.8-3.9 3.9m-5 5-3.9 3.9" />
    </>,
  ),
  chevron: icon(<path d="m9 6 6 6-6 6" />),
};

/** Bottom of the left column: your account menu and Connect apps. */
export default function NavigationRail({
  account,
  settingsOpen,
  appsOpen,
  onApps,
  onSettings,
  onHelp,
  onProfile,
  onSchedule,
}: {
  account: Account | null;
  settingsOpen: boolean;
  appsOpen: boolean;
  onApps: () => void;
  onSettings: () => void;
  onHelp: () => void;
  onProfile: () => void;
  onSchedule: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const outside = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [menuOpen]);

  const run = (action: () => void) => () => {
    setMenuOpen(false);
    action();
  };
  const soon = (label: string, iconNode: ReactNode, sub?: string) => (
    <button
      type="button"
      role="menuitem"
      className="pm-item"
      aria-disabled="true"
      title="Coming soon"
      onClick={(e) => e.preventDefault()}
    >
      {iconNode}
      <span className="pm-text">
        <span>{label}</span>
        <small>{sub ?? "Coming soon"}</small>
      </span>
    </button>
  );
  const initial = (account?.name || account?.email || "?")
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <nav className="navigation-rail" aria-label="Workspace navigation">
      <div className="rail-account-wrap" ref={wrap}>
        {menuOpen && (
          <div className="profile-menu" role="menu" aria-label="Account">
            <button
              type="button"
              role="menuitem"
              className="pm-item pm-you"
              title="Your account"
              onClick={run(onProfile)}
            >
              <span className="pm-avatar" aria-hidden="true">
                {initial}
              </span>
              <span className="pm-text">
                <span>{account?.name || "You"}</span>
                <small>{account?.email ?? "Not signed in"}</small>
              </span>
              <span className="pm-chevron">{ICONS.chevron}</span>
            </button>
            <hr />
            {soon(
              "Phone & devices",
              ICONS.phone,
              "Not set up on this computer",
            )}
            <button
              type="button"
              role="menuitem"
              className="pm-item"
              onClick={run(onSettings)}
            >
              {ICONS.settings}
              <span className="pm-text">
                <span>Settings</span>
              </span>
              <kbd>Ctrl+,</kbd>
            </button>
            <hr />
            <button
              type="button"
              role="menuitem"
              className="pm-item"
              onClick={run(onSchedule)}
            >
              {ICONS.schedule}
              <span className="pm-text">
                <span>Schedule</span>
              </span>
            </button>
            {soon("Team map", ICONS.team)}
            {soon("Published apps", ICONS.published)}
            <hr />
            {soon("Plan & billing", ICONS.billing, "Free")}
            {soon("Switch place", ICONS.switch)}
            <hr />
            <button
              type="button"
              role="menuitem"
              className="pm-item"
              onClick={run(onHelp)}
            >
              {ICONS.help}
              <span className="pm-text">
                <span>Help</span>
              </span>
              <span className="pm-chevron">{ICONS.chevron}</span>
            </button>
          </div>
        )}
        <button
          ref={trigger}
          type="button"
          className={`rail-account${settingsOpen || menuOpen ? " is-active" : ""}`}
          aria-label="Account menu"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          title="Account"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" />
          </svg>
        </button>
      </div>
      <button
        type="button"
        className={`rail-connect${appsOpen ? " is-active" : ""}`}
        aria-label="Marketplace"
        aria-current={appsOpen ? "page" : undefined}
        title="Connect apps, agents and skills"
        onClick={onApps}
      >
        <span>Connect apps</span>
        <span className="rail-connect-logos" aria-hidden="true">
          {APP_LOGOS.map((logo) => (
            <img key={logo.name} src={logo.src} alt="" />
          ))}
        </span>
      </button>
    </nav>
  );
}
