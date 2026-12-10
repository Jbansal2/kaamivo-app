import { useEffect, useRef, useState, type MouseEvent } from "react";
import Brand from "./Brand";
import { downloadProps, WindowsLogo } from "./download";
import { navMenus } from "./siteNav";
import "./site-nav.css";

const Chevron = () => (
  <svg className="nav-chevron" viewBox="0 0 16 16" aria-hidden="true">
    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" />
  </svg>
);

/**
 * The sticky header shared by every page: brand, the dropdown menu, the
 * Windows download button and the phone menu toggle.
 */
export default function SiteHeader({
  homeHref = "/",
  currentPath = "/",
}: {
  homeHref?: string;
  currentPath?: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [openItem, setOpenItem] = useState<string | null>(null);
  const [compact, setCompact] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  // A menu opened by hover closes when the pointer leaves. Clicking it pins it
  // open; a second click (or Escape, or a click outside) closes it.
  const pinned = useRef(false);

  useEffect(() => {
    const update = () => setCompact((c) => window.scrollY > (c ? 40 : 80));
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (openItem) {
        navRef.current
          ?.querySelector<HTMLButtonElement>(`[data-menu="${openItem}"]`)
          ?.focus();
        setOpenItem(null);
      } else setMenuOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) setOpenItem(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [openItem]);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  // hover opens on desktop; touch and keyboard use the button instead
  const hoverOpen = (label: string) => (event: { pointerType: string }) => {
    if (event.pointerType !== "mouse" || menuOpen) return;
    window.clearTimeout(closeTimer.current);
    if (openItem !== label) pinned.current = false;
    setOpenItem(label);
  };
  const hoverClose = (event: { pointerType: string }) => {
    if (event.pointerType !== "mouse" || menuOpen) return;
    window.clearTimeout(closeTimer.current);
    if (pinned.current) return;
    closeTimer.current = window.setTimeout(() => setOpenItem(null), 140);
  };
  const closeAfterLink = (event: MouseEvent) => {
    if ((event.target as Element).closest("a")) {
      setMenuOpen(false);
      setOpenItem(null);
    }
  };

  return (
    <div className="header-shell">
      <header className={`site-header${compact ? " is-compact" : ""}`}>
        <a href={homeHref} aria-label="Kaamivo home">
          <Brand />
        </a>
        <nav
          id="navigation"
          ref={navRef}
          className={menuOpen ? "open" : ""}
          aria-label="Main navigation"
          onClick={closeAfterLink}
        >
          <ul className="nav-list">
            {navMenus.map((menu) => {
              const active =
                currentPath === menu.href
                  ? { "aria-current": "page" as const }
                  : {};
              if (!menu.items)
                return (
                  <li key={menu.label}>
                    <a className="nav-top" href={menu.href} {...active}>
                      {menu.label}
                    </a>
                  </li>
                );
              const open = openItem === menu.label;
              const panelId = `nav-panel-${menu.label.toLowerCase()}`;
              return (
                <li
                  key={menu.label}
                  className={`nav-item${open ? " is-open" : ""}`}
                  onPointerEnter={hoverOpen(menu.label)}
                  onPointerLeave={hoverClose}
                >
                  <button
                    type="button"
                    className="nav-top"
                    data-menu={menu.label}
                    aria-expanded={open}
                    aria-controls={panelId}
                    data-current={currentPath === menu.href || undefined}
                    onClick={() => {
                      if (open && !pinned.current) {
                        pinned.current = true;
                        return;
                      }
                      pinned.current = !open;
                      setOpenItem(open ? null : menu.label);
                    }}
                  >
                    {menu.label}
                    <Chevron />
                  </button>
                  <div className="nav-panel" id={panelId} data-open={open}>
                    <ul>
                      {menu.items.map((item) => (
                        <li key={item.href}>
                          <a href={item.href} tabIndex={open ? 0 : -1}>
                            <strong>{item.label}</strong>
                            {item.description && (
                              <span>{item.description}</span>
                            )}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              );
            })}
          </ul>
          <a className="nav-mobile-download" {...downloadProps}>
            <WindowsLogo /> Download for Windows
          </a>
        </nav>
        <div className="nav-actions">
          <a className="button primary download-button" {...downloadProps}>
            <WindowsLogo /> Download for Windows
          </a>
        </div>
        <button
          className="menu-toggle"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          aria-controls="navigation"
          onClick={() => {
            setMenuOpen(!menuOpen);
            setOpenItem(null);
          }}
        >
          {menuOpen ? "×" : "☰"}
        </button>
      </header>
    </div>
  );
}
