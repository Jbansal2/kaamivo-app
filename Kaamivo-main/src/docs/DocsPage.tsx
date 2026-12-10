import { useEffect, useMemo, useState } from "react";
import Brand from "../shared/Brand";
import { downloadProps } from "../shared/download";
import {
  docGroups,
  docPages,
  docPath,
  groupOf,
  type DocPage,
} from "./docsContent";
import "./docs.css";

const ICONS: Record<string, string> = {
  book: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5",
  rocket:
    "M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2M14.5 4.5C17 2 21 3 21 3s1 4-1.5 6.5L13 16l-5-5zM9 11l-3 1-2 3 4 1M13 15l-1 3-3 2-1-4",
  sparkles:
    "M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z",
  plug: "M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0zM12 17v5",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z",
  wrench:
    "M14.7 6.3a4 4 0 0 0 5 5L22 13.6 13.6 22 11.3 19.7a4 4 0 0 0-5-5L2 10.4 10.4 2z",
};

const Icon = ({ name }: { name: string }) => (
  <svg className="dc-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={ICONS[name] ?? ICONS.book} />
  </svg>
);

const Chevron = ({ open }: { open: boolean }) => (
  <svg
    className={`dc-chevron${open ? " is-open" : ""}`}
    viewBox="0 0 16 16"
    aria-hidden="true"
  >
    <path d="m6 4 4 4-4 4" />
  </svg>
);

/** Words of a page used by the docs search. */
const searchText = (p: DocPage) =>
  [p.title, p.description, ...p.blocks.map((b) => b.title)]
    .join(" ")
    .toLowerCase();

function Sidebar({
  current,
  open,
  onClose,
}: {
  current: DocPage;
  open: boolean;
  onClose: () => void;
}) {
  const here = groupOf(current).id;
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set([here]));
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const results = q ? docPages.filter((p) => searchText(p).includes(q)) : [];

  return (
    <aside
      className={`dc-sidebar${open ? " is-open" : ""}`}
      aria-label="Documentation"
    >
      <div className="dc-brand">
        <a href="/" aria-label="Kaamivo home">
          <Brand />
        </a>
        <span className="dc-badge">Docs</span>
        <button
          type="button"
          className="dc-close"
          aria-label="Close menu"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <label className="dc-search">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4.5 4.5" />
        </svg>
        <input
          type="search"
          placeholder="Search docs"
          aria-label="Search docs"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <nav className="dc-nav" aria-label="Docs pages">
        {q ? (
          results.length ? (
            <ul className="dc-results">
              {results.map((p) => (
                <li key={p.slug}>
                  <a href={docPath(p)}>
                    <strong>{p.title}</strong>
                    <span>{p.description}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dc-empty">No pages match “{query.trim()}”.</p>
          )
        ) : (
          <>
            <ul className="dc-links">
              <li>
                <a href="/">Website</a>
              </li>
              <li>
                <a href="/changelog/">Changelog</a>
              </li>
              <li>
                <a {...downloadProps}>Download</a>
              </li>
            </ul>
            <ul className="dc-groups">
              {docGroups.map((g) => {
                const single = g.pages.length === 1;
                const isOpen = expanded.has(g.id);
                if (single) {
                  const p = g.pages[0];
                  return (
                    <li key={g.id}>
                      <a
                        className="dc-group-link"
                        href={docPath(p)}
                        aria-current={p === current ? "page" : undefined}
                      >
                        <Icon name={g.icon} />
                        {p.title}
                      </a>
                    </li>
                  );
                }
                return (
                  <li key={g.id}>
                    <button
                      type="button"
                      className="dc-group-link"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setExpanded((set) => {
                          const next = new Set(set);
                          if (next.has(g.id)) next.delete(g.id);
                          else next.add(g.id);
                          return next;
                        })
                      }
                    >
                      <Icon name={g.icon} />
                      {g.title}
                      <Chevron open={isOpen} />
                    </button>
                    <ul className="dc-pages" hidden={!isOpen}>
                      {g.pages.map((p) => (
                        <li key={p.slug}>
                          <a
                            href={docPath(p)}
                            aria-current={p === current ? "page" : undefined}
                          >
                            {p.title}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </nav>
    </aside>
  );
}

/** Highlights the section you are reading in "On this page". */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const seen = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const first = ids.find((id) => seen.get(id));
        if (first) setActive(first);
      },
      { rootMargin: "-80px 0px -60% 0px" },
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [ids]);
  return active;
}

export default function DocsPage({ page }: { page: DocPage }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const group = groupOf(page);
  const ids = useMemo(() => page.blocks.map((b) => b.id), [page]);
  const active = useActiveSection(ids);
  const index = docPages.indexOf(page);
  const prev = docPages[index - 1];
  const next = docPages[index + 1];

  return (
    <div className="dc">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Sidebar
        current={page}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      />
      <div className="dc-mobilebar">
        <button
          type="button"
          aria-label="Open docs menu"
          onClick={() => setMenuOpen(true)}
        >
          ☰
        </button>
        <a href="/docs/">
          <Brand />
        </a>
        <span className="dc-badge">Docs</span>
      </div>
      <main id="main" className="dc-main">
        <article className="dc-article">
          {page.slug && <p className="dc-kicker">{group.title}</p>}
          <h1>{page.title}</h1>
          <p className="dc-lead">{page.description}</p>
          <hr />
          {page.intro}
          {page.blocks.map((b) => (
            <section key={b.id} id={b.id} aria-labelledby={`${b.id}-h`}>
              <h2 id={`${b.id}-h`}>
                <a href={`#${b.id}`}>{b.title}</a>
              </h2>
              {b.body}
            </section>
          ))}
          <nav className="dc-pager" aria-label="Previous and next page">
            {prev ? (
              <a href={docPath(prev)}>
                <small>Previous</small>
                {prev.title}
              </a>
            ) : (
              <span />
            )}
            {next && (
              <a className="is-next" href={docPath(next)}>
                <small>Next</small>
                {next.title}
              </a>
            )}
          </nav>
        </article>
        {page.blocks.length > 1 && (
          <nav className="dc-toc" aria-label="On this page">
            <p>On this page</p>
            <ul>
              {page.blocks.map((b) => (
                <li key={b.id}>
                  <a
                    href={`#${b.id}`}
                    aria-current={active === b.id ? "location" : undefined}
                  >
                    {b.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </main>
    </div>
  );
}
