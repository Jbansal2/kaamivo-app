import { infoPageMeta, infoPaths, type InfoPath } from "../pages/pageMeta";
import { docByPath, docPaths } from "../docs/docsContent";

export const siteOrigin = "https://www.kaamivo.com";
export const pagePaths = ["/", ...infoPaths, ...docPaths];

export function normalizePath(path: string) {
  return path === "/" ? "/" : `${path.replace(/\/+$/, "")}/`;
}

const homeDescription =
  "Meet Kaamivo’s AI teammates for research, sales, marketing, email, content and voice. Explore the demos and download Kaamivo for Windows.";

export function metadataFor(path: string) {
  path = normalizePath(path);
  const doc = docByPath(path);
  const info = doc
    ? {
        title: doc.slug
          ? `${doc.title} | Kaamivo Docs`
          : "Kaamivo Docs | Guides and how-tos",
        description: doc.description,
      }
    : infoPageMeta[path as InfoPath];
  return {
    path,
    title:
      path === "/"
        ? "Kaamivo | AI Agents for Research, Sales & Follow-ups"
        : (info?.title ?? "Page not found | Kaamivo"),
    description: info?.description ?? homeDescription,
    indexable: pagePaths.includes(path),
  };
}
