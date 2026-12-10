import type { ReactNode } from "react";

/** A screenshot of the app in a dark frame; click to open it full size. */
export function Shot({
  src,
  alt,
  caption,
}: {
  src: string;
  alt: string;
  caption?: string;
}) {
  return (
    <figure className="dc-shot">
      <a href={`/docs/${src}`} target="_blank" rel="noreferrer">
        <img
          src={`/docs/${src}`}
          alt={alt}
          width={1600}
          height={850}
          loading="lazy"
          decoding="async"
        />
      </a>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** A highlighted tip or warning. */
export function Note({
  kind = "tip",
  children,
}: {
  kind?: "tip" | "warn";
  children: ReactNode;
}) {
  return (
    <aside className={`dc-note is-${kind}`}>
      <strong>{kind === "warn" ? "Heads up" : "Tip"}</strong>
      <div>{children}</div>
    </aside>
  );
}

/** Numbered steps. */
export function Steps({ children }: { children: ReactNode }) {
  return <ol className="dc-steps">{children}</ol>;
}

/** A small grid of cards (title + line). */
export function Cards({
  items,
}: {
  items: { title: string; text: string; href?: string }[];
}) {
  return (
    <div className="dc-cards">
      {items.map((c) =>
        c.href ? (
          <a key={c.title} className="dc-card" href={c.href}>
            <strong>{c.title}</strong>
            <span>{c.text}</span>
          </a>
        ) : (
          <div key={c.title} className="dc-card">
            <strong>{c.title}</strong>
            <span>{c.text}</span>
          </div>
        ),
      )}
    </div>
  );
}

/** A button or label from the app, e.g. <Ui>Connect apps</Ui>. */
export const Ui = ({ children }: { children: ReactNode }) => (
  <span className="dc-ui">{children}</span>
);
