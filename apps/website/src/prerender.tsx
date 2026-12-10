import { renderToString } from "react-dom/server";
import Root from "./Root";
import { metadataFor, pagePaths, siteOrigin } from "./seo/pages";

export { pagePaths, siteOrigin };
const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

export function renderPage(path: string, preview = false) {
  const page = metadataFor(path);
  const canonical = `${siteOrigin}${page.path}`;
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteOrigin}/#organization`,
        name: "Kaamivo",
        url: `${siteOrigin}/`,
        logo: `${siteOrigin}/apple-touch-icon.png`,
      },
      {
        "@type": "WebSite",
        "@id": `${siteOrigin}/#website`,
        url: `${siteOrigin}/`,
        name: "Kaamivo",
        inLanguage: "en",
        publisher: { "@id": `${siteOrigin}/#organization` },
      },
      {
        "@type": "WebPage",
        "@id": `${canonical}#webpage`,
        url: canonical,
        name: page.title,
        description: page.description,
        inLanguage: "en",
        isPartOf: { "@id": `${siteOrigin}/#website` },
      },
    ],
  };
  const head = `<title>${escapeHtml(page.title)}</title>
<meta name="description" content="${escapeHtml(page.description)}" />
<meta name="robots" content="${preview || !page.indexable ? "noindex, follow" : "index, follow, max-image-preview:large"}" />
<link rel="canonical" href="${canonical}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Kaamivo" />
<meta property="og:locale" content="en_US" />
<meta property="og:url" content="${canonical}" />
<meta property="og:title" content="${escapeHtml(page.title)}" />
<meta property="og:description" content="${escapeHtml(page.description)}" />
<meta property="og:image" content="${siteOrigin}/og-image.png" />
<meta property="og:image:alt" content="Kaamivo — AI teammates for your business" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${escapeHtml(page.title)}" />
<meta name="twitter:description" content="${escapeHtml(page.description)}" />
<meta name="twitter:image" content="${siteOrigin}/og-image.png" />
<script type="application/ld+json">${JSON.stringify(structuredData).replace(/</g, "\\u003c")}</script>`;
  return { head, html: renderToString(<Root path={page.path} />) };
}
