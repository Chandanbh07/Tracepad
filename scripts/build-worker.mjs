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
    if (pathname.startsWith("/api/")) return executionApi(request, env);
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    const path = pathname === "/" ? "/index.html" : pathname;
    if (!Object.hasOwn(assets, path)) return new Response("Not found", { status: 404 });
    const [type, body] = assets[path];
    return new Response(request.method === "HEAD" ? null : body, {
      headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff" },
    });
  },
};
`);
