import { Analytics } from "@vercel/analytics/react";
import Landing from "./landing/Landing";
import InfoPage from "./pages/InfoPage";
import { infoPaths, type InfoPath } from "./pages/pageMeta";
import NotFound from "./NotFound";
import DocsPage from "./docs/DocsPage";
import { docByPath } from "./docs/docsContent";
import AppErrorBoundary from "./shared/AppErrorBoundary";
import { normalizePath } from "./seo/pages";

export default function Root({ path }: { path: string }) {
  path = normalizePath(path);
  const doc = docByPath(path);
  return (
    <AppErrorBoundary>
      {path === "/" ? (
        <Landing />
      ) : doc ? (
        <DocsPage page={doc} />
      ) : infoPaths.includes(path as InfoPath) ? (
        <InfoPage path={path as InfoPath} />
      ) : (
        <NotFound />
      )}
      <Analytics />
    </AppErrorBoundary>
  );
}
