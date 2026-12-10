import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { pagePaths, siteOrigin } from "../.prerender/prerender.js";

const preview = process.env.VERCEL_ENV === "preview";
const sitemap = await readFile("dist/sitemap.xml", "utf8");
const titles = new Set();
const downloads = new Set();
for (const path of pagePaths) {
  const html = await readFile(
    resolve("dist", `.${path}`, "index.html"),
    "utf8",
  );
  const document = new JSDOM(html).window.document;
  assert.equal(
    document.querySelectorAll("h1").length,
    1,
    `${path}: one primary heading`,
  );
  assert.ok(
    document.querySelector("main")?.textContent.trim().length > 300,
    `${path}: content without JavaScript`,
  );
  assert.equal(
    document.querySelector('link[rel="canonical"]')?.href,
    `${siteOrigin}${path}`,
  );
  assert.equal(
    document.querySelector('meta[property="og:url"]')?.content,
    `${siteOrigin}${path}`,
  );
  assert.match(
    document.querySelector('meta[property="og:image"]')?.content || "",
    /^https:\/\//,
  );
  assert.ok(
    document.querySelector('meta[name="description"]')?.content.length > 80,
    `${path}: description`,
  );
  assert.ok(!titles.has(document.title), `${path}: unique title`);
  titles.add(document.title);
  const robots = document.querySelector('meta[name="robots"]')?.content;
  assert.ok(preview ? robots.includes("noindex") : !robots.includes("noindex"));
  assert.ok(
    JSON.parse(
      document.querySelector('script[type="application/ld+json"]').textContent,
    )["@graph"].length >= 3,
  );
  assert.ok(
    sitemap.includes(`<loc>${siteOrigin}${path}</loc>`),
    `${path}: included in sitemap`,
  );
  for (const anchor of document.querySelectorAll('a[href^="/"]')) {
    const target = new URL(anchor.getAttribute("href"), siteOrigin).pathname;
    // download links point at files (the Windows installer), not pages
    if (anchor.hasAttribute("download")) {
      downloads.add(target);
      continue;
    }
    assert.ok(
      pagePaths.includes(target),
      `${path}: link to generated page ${target}`,
    );
  }
}
for (const file of downloads) {
  try {
    await access(`dist${decodeURIComponent(file)}`);
  } catch {
    console.warn(
      `Warning: ${file} is linked for download but missing from dist/. Add it under public${file} or set VITE_WINDOWS_DOWNLOAD_URL.`,
    );
  }
}
const robots = await readFile("dist/robots.txt", "utf8");
assert.match(robots, /User-agent: \*/);
assert.ok(robots.includes(`Sitemap: ${siteOrigin}/sitemap.xml`));
assert.ok(
  (await readFile("dist/404.html", "utf8")).includes(
    'content="noindex, follow"',
  ),
);
console.log(
  `SEO checks passed for ${pagePaths.length} pages: static content, canonical links, metadata, structured data and sitemap.`,
);
