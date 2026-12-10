import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".exe": "application/vnd.microsoft.portable-executable",
};

// Text files are compressed once and kept in memory, keyed by path + mtime.
const COMPRESSIBLE = new Set([
  ".html",
  ".js",
  ".css",
  ".svg",
  ".json",
  ".xml",
  ".txt",
]);
const MIN_COMPRESS_BYTES = 1024;
const compressed = new Map();

// Reads an Accept-Encoding header such as "gzip, deflate, br;q=0.9".
function pickEncoding(header = "") {
  const allowed = new Set();
  for (const part of String(header).split(",")) {
    const [name, ...params] = part.trim().toLowerCase().split(";");
    const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
    if (name && (!q || Number(q.slice(2)) > 0)) allowed.add(name);
  }
  if (allowed.has("br")) return "br";
  if (allowed.has("gzip")) return "gzip";
  return null;
}

function compress(file, mtimeMs, body, encoding) {
  const key = `${encoding}:${file}:${mtimeMs}`;
  let out = compressed.get(key);
  if (!out) {
    out =
      encoding === "br"
        ? brotliCompressSync(body, {
            params: { [constants.BROTLI_PARAM_QUALITY]: 9 },
          })
        : gzipSync(body, { level: 9 });
    compressed.set(key, out);
  }
  return out;
}

// Hashed build assets never change, so browsers may keep them for a year;
// pages are always revalidated so a new deploy shows up straight away.
function cacheControl(pathname, ext) {
  if (pathname.startsWith("/assets/"))
    return "public, max-age=31536000, immutable";
  if (ext === ".html") return "no-cache";
  return "public, max-age=3600";
}

export function createStaticServer(directory) {
  const root = resolve(directory);
  return http.createServer(async (req, res) => {
    const send = (
      status,
      body,
      contentType = "text/plain; charset=utf-8",
      headers = {},
    ) => {
      res.writeHead(status, {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        ...headers,
      });
      res.end(req.method === "HEAD" ? undefined : body);
    };
    const sendFile = (status, file, mtimeMs, body, pathname) => {
      const ext = extname(file);
      const headers = { "Cache-Control": cacheControl(pathname, ext) };
      if (COMPRESSIBLE.has(ext) && body.length >= MIN_COMPRESS_BYTES) {
        headers.Vary = "Accept-Encoding";
        const encoding = pickEncoding(req.headers["accept-encoding"]);
        if (encoding) {
          body = compress(file, mtimeMs, body, encoding);
          headers["Content-Encoding"] = encoding;
        }
      }
      headers["Content-Length"] = body.length;
      send(status, body, types[ext] || "application/octet-stream", headers);
    };
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.setHeader("Allow", "GET, HEAD");
      return send(405, "Method not allowed");
    }
    let pathname;
    try {
      pathname = decodeURIComponent(
        new URL(req.url || "/", "http://localhost").pathname,
      ).replaceAll("\\", "/");
      if (pathname.includes("\0")) throw new URIError();
    } catch {
      return send(400, "Bad request");
    }
    if (pathname === "/healthz") {
      let ready = false;
      try {
        ready = (await stat(resolve(root, "index.html"))).isFile();
      } catch {
        /* not built */
      }
      res.setHeader("Cache-Control", "no-store");
      return send(
        ready ? 200 : 503,
        JSON.stringify({ status: ready ? "ok" : "unavailable" }),
        "application/json",
      );
    }
    let file = resolve(root, `.${pathname}`);
    const pathFromRoot = relative(root, file);
    if (
      pathFromRoot === ".." ||
      pathFromRoot.startsWith(`..${sep}`) ||
      isAbsolute(pathFromRoot)
    )
      return send(403, "Forbidden");
    try {
      try {
        if ((await stat(file)).isDirectory())
          file = resolve(file, "index.html");
        if (!(await stat(file)).isFile()) return send(404, "Not found");
      } catch {
        try {
          const page = resolve(root, "404.html");
          const notFound = await readFile(page);
          return sendFile(
            404,
            page,
            (await stat(page)).mtimeMs,
            notFound,
            "/404.html",
          );
        } catch {
          return send(404, "Not found");
        }
      }
      const body = await readFile(file);
      sendFile(200, file, (await stat(file)).mtimeMs, body, pathname);
    } catch {
      // Never leak filesystem paths or let malformed requests terminate Node.
      send(503, "Site unavailable");
    }
  });
}
