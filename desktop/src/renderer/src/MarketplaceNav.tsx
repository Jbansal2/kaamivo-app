import type { ReactNode } from "react";

export type MarketTab = "apps" | "agents" | "skills";

export const MARKET_ITEMS: { id: MarketTab; label: string; icon: ReactNode }[] =
  [
    {
      id: "apps",
      label: "Apps",
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
          <rect
            x="13.5"
            y="3.5"
            width="7"
            height="7"
            rx="1.5"
            transform="rotate(15 17 7)"
          />
        </svg>
      ),
    },
    {
      id: "agents",
      label: "Agents",
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="7" width="14" height="12" rx="3" />
          <path d="M12 3v4M2 12h3m14 0h3M9.5 12v2m5-2v2" />
        </svg>
      ),
    },
    {
      id: "skills",
      label: "Skills",
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5Z" />
          <path d="M12 6.5v13" />
        </svg>
      ),
    },
  ];

/** The left column while the marketplace is open. */
export default function MarketplaceNav({
  tab,
  onTab,
  footer,
}: {
  tab: MarketTab;
  onTab: (tab: MarketTab) => void;
  footer?: ReactNode;
}) {
  return (
    <aside className="sidebar market-nav" aria-label="Marketplace">
      <div className="sidebar-brand">
        <span className="sidebar-title">Marketplace</span>
      </div>
      <nav aria-label="Marketplace sections">
        {MARKET_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`market-nav-item${tab === item.id ? " is-active" : ""}`}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => onTab(item.id)}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>
      {footer}
    </aside>
  );
}
