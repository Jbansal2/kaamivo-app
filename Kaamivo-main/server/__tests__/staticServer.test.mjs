// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import http from "node:http";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { createStaticServer } from "../staticServer.mjs";

describe("production static server", () => {
  let directory, server, base;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "kaamivo-server-"));
    await writeFile(join(directory, "index.html"), "<h1>Kaamivo</h1>");
    await mkdir(join(directory, "assets"));
    await writeFile(
      join(directory, "assets/app.js"),
      "export const ready = true;",
    );
    server = createStaticServer(directory).listen(0, "127.0.0.1");
    await once(server, "listening");
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterEach(async () => {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await rm(directory, { recursive: true, force: true });
  });
  it("serves the page and its assets with content types", async () => {
    const page = await fetch(base);
    expect(page.status).toBe(200);
    expect(await page.text()).toBe("<h1>Kaamivo</h1>");
    const asset = await fetch(`${base}/assets/app.js`);
    expect(asset.headers.get("content-type")).toBe("text/javascript");
    expect(asset.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await asset.text()).toContain("ready = true");
  });
  it("serves generated page directories and returns 404 for unknown URLs", async () => {
    await mkdir(join(directory, "agents"));
    await writeFile(
      join(directory, "agents/index.html"),
      "<h1>AI agent guides</h1>",
    );
    const guide = await fetch(`${base}/agents/`);
    expect(guide.status).toBe(200);
    expect(await guide.text()).toContain("AI agent guides");
    expect((await fetch(`${base}/about`)).status).toBe(404);
    expect((await fetch(`${base}/assets/missing.js`)).status).toBe(404);
    await writeFile(join(directory, "404.html"), "<h1>Page not found</h1>");
    const missing = await fetch(`${base}/unknown/`);
    expect(missing.status).toBe(404);
    expect(await missing.text()).toContain("Page not found");
  });
  it("compresses text files and sets cache rules", async () => {
    const big = `export const words = "${"kaamivo ".repeat(400)}";`;
    await writeFile(join(directory, "assets/big.js"), big);
    const raw = (encoding) =>
      new Promise((resolve) =>
        http.get(
          `${base}/assets/big.js`,
          { headers: { "Accept-Encoding": encoding } },
          (res) => {
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () => resolve({ res, body: Buffer.concat(chunks) }));
          },
        ),
      );
    const br = await raw("gzip, deflate, br");
    expect(br.res.headers["content-encoding"]).toBe("br");
    expect(br.res.headers.vary).toBe("Accept-Encoding");
    expect(br.res.headers["cache-control"]).toContain("immutable");
    expect(brotliDecompressSync(br.body).toString()).toBe(big);
    const gz = await raw("gzip");
    expect(gz.res.headers["content-encoding"]).toBe("gzip");
    expect(gunzipSync(gz.body).toString()).toBe(big);
    const plain = await raw("identity, br;q=0");
    expect(plain.res.headers["content-encoding"]).toBeUndefined();
    expect(plain.body.toString()).toBe(big);
    const page = await fetch(base);
    expect(page.headers.get("cache-control")).toBe("no-cache");
  });
  it("reports readiness only while the build exists", async () => {
    const health = await fetch(`${base}/healthz`);
    expect(health.status).toBe(200);
    expect(health.headers.get("cache-control")).toBe("no-store");
    expect(await health.json()).toEqual({ status: "ok" });
    await rm(join(directory, "index.html"));
    expect((await fetch(`${base}/healthz`)).status).toBe(503);
    expect((await fetch(base)).status).toBe(404);
  });
  it.each(["/%E0%A4%A", "/%00"])(
    "rejects malformed path %s without crashing",
    async (path) => {
      expect((await fetch(`${base}${path}`)).status).toBe(400);
      expect((await fetch(base)).status).toBe(200);
    },
  );
  it("blocks encoded traversal outside the build directory", async () => {
    expect((await fetch(`${base}/..%2Fprivate.txt`)).status).toBe(403);
    expect((await fetch(`${base}/..%5Cprivate.txt`)).status).toBe(403);
  });
  it("supports HEAD and rejects write methods", async () => {
    const head = await fetch(base, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    const post = await fetch(base, { method: "POST" });
    expect(post.status).toBe(405);
    expect(post.headers.get("allow")).toBe("GET, HEAD");
  });
});
