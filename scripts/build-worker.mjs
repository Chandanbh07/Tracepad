import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { extname } from "node:path";

const site = new URL("../dist/", import.meta.url);
const server = new URL("server/", site);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
};
const assets = Object.create(null);

async function collect(directory, prefix = "") {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    if (!prefix && (item.name === "server" || item.name.startsWith("."))) continue;
    const path = prefix + "/" + item.name;
    const file = new URL(item.name + (item.isDirectory() ? "/" : ""), directory);
    if (item.isDirectory()) {
      await collect(file, path);
    } else {
      assets[path] = [types[extname(item.name)] ?? "text/plain; charset=utf-8", await readFile(file, "utf8")];
    }
  }
}
await collect(site);
const api = (await readFile(new URL("../worker/execution.mjs", import.meta.url), "utf8"))
  .replace("export async function executionApi", "async function executionApi");
await mkdir(server, { recursive: true });
await writeFile(new URL("index.js", server), api + "\nconst assets = " + JSON.stringify(assets) + `;
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (request.method === "GET" && pathname.startsWith("/terminal-assets/")) {
      const sources = {
        "xterm.css": ["https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0/css/xterm.css", "text/css"],
        "xterm.js": ["https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0/lib/xterm.js", "text/javascript"],
        "libv86.js": ["https://copy.sh/v86/build/libv86.js", "text/javascript"],
        "v86.wasm": ["https://copy.sh/v86/build/v86.wasm", "application/wasm"],
        "seabios.bin": ["https://copy.sh/v86/bios/seabios.bin", "application/octet-stream"],
        "vgabios.bin": ["https://copy.sh/v86/bios/vgabios.bin", "application/octet-stream"],
        "buildroot.bin": ["https://i.copy.sh/buildroot-bzimage.bin", "application/octet-stream"],
      };
      const name = pathname.slice("/terminal-assets/".length);
      if (!Object.hasOwn(sources, name)) return new Response("Not found", { status: 404 });
      const [url, type] = sources[name];
      try {
        const upstream = await fetch(url);
        if (!upstream.ok) return new Response("Terminal asset unavailable", { status: 502 });
        return new Response(upstream.body, { headers: {
          "Content-Type": type, "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=3600",
        } });
      } catch {
        return new Response("Terminal asset unavailable", { status: 502 });
      }
    }
    if (pathname === "/api/account" && request.method === "GET") {
      return Response.json({ signedIn: Boolean(request.headers.get("oai-authenticated-user-id")) }, {
        headers: { "Cache-Control": "no-store" },
      });
    }
    if (pathname.startsWith("/api/")) return executionApi(request, env);
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    const path = pathname === "/" ? "/index.html" : pathname;
    if (!Object.hasOwn(assets, path)) return new Response("Not found", { status: 404 });
    const [type, body] = assets[path];
    return new Response(request.method === "HEAD" ? null : body, {
      headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" },
    });
  },
};
`);
