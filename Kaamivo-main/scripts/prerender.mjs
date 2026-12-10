import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pagePaths, renderPage, siteOrigin } from "../.prerender/prerender.js";

const template = await readFile("dist/index.html", "utf8");
const preview = process.env.VERCEL_ENV === "preview";
for (const path of [...pagePaths, "/404/"]) {
  const { head, html } = renderPage(path, preview);
  const output =
    path === "/404/"
      ? resolve("dist/404.html")
      : resolve("dist", `.${path}`, "index.html");
  await mkdir(dirname(output), { recursive: true });
  const pageTemplate =
    path === "/"
      ? template
      : template.replace(
          /<link[^>]*rel="preload"[^>]*href="\/hero-water\.webp"[^>]*>/,
          "",
        );
  await writeFile(
    output,
    pageTemplate
      .replace(
        /<!-- seo:start -->[\s\S]*?<!-- seo:end -->/,
        `<!-- seo:start -->\n${head}\n<!-- seo:end -->`,
      )
      .replace('<div id="root"></div>', `<div id="root">${html}</div>`),
  );
}
await writeFile(
  "dist/sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pagePaths.map((path) => `  <url><loc>${siteOrigin}${path}</loc></url>`).join("\n")}\n</urlset>\n`,
);
console.log(`Prerendered ${pagePaths.length} indexable pages and a 404 page.`);
