const previewExample = new Map([
  ["index.html", '<link rel="stylesheet" href="style.css"><main><h1>Tracepad preview</h1><button type="button">Count: 0</button></main><script src="app.js"></script>'],
  ["style.css", 'body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f4efff; color: #211639; font: 16px system-ui; } main { padding: 1.5rem; } button { background: #312350; color: white; border: 0; border-radius: .5rem; padding: .65rem 1rem; cursor: pointer; }'],
  ["app.js", 'const button = document.querySelector("button"); let count = 0; button.addEventListener("click", () => { button.textContent = "Count: " + ++count; console.log("Count:", count); });'],
]);

function resolvePreviewPath(entry, reference) {
  try {
    const base = "https://workspace.invalid/";
    const url = new URL(reference, base + entry.split("/").map(encodeURIComponent).join("/"));
    if (url.origin !== new URL(base).origin || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(reference.trim())) return null;
    return decodeURIComponent(url.pathname.slice(1));
  } catch {
    return null;
  }
}

function forwardPreviewConsole() {
  const send = (kind, args) => parent.postMessage({
    tracepadPreview: true,
    kind,
    text: args.slice(0, 12).map((value) => {
      try {
        if (value instanceof Error) return value.toString();
        return typeof value === "string" ? value : JSON.stringify(value) ?? String(value);
      } catch {
        return "[Unserializable value]";
      }
    }).join(" ").slice(0, 2000),
  }, "*");
  for (const kind of ["log", "info", "warn", "error", "debug"]) {
    console[kind] = (...args) => send(kind, args);
  }
  window.addEventListener("error", (event) => send("error", [event.message || "A preview resource failed to load."]));
  window.addEventListener("unhandledrejection", (event) => send("error", [event.reason]));
}

function buildPreview(files, entry) {
  const template = document.createElement("template");
  template.innerHTML = files.get(entry);
  const content = template.content;
  content.querySelectorAll("base, meta[http-equiv]").forEach((node) => node.remove());
  const notices = [];
  for (const asset of content.querySelectorAll('link[rel~="stylesheet"][href], script[src]')) {
    const stylesheet = asset.localName === "link";
    const attribute = stylesheet ? "href" : "src";
    const reference = asset.getAttribute(attribute);
    const path = resolvePreviewPath(entry, reference);
    const eligible = stylesheet ? /\.css$/i.test(path ?? "") : /\.(?:js|mjs|cjs)$/i.test(path ?? "");
    if (!eligible || !files.has(path)) {
      notices.push("Skipped resource: " + reference);
      asset.remove();
      continue;
    }
    const type = stylesheet ? "text/css" : "text/javascript";
    asset.setAttribute(attribute, "data:" + type + ";charset=utf-8," + encodeURIComponent(files.get(path).toWellFormed()));
    asset.removeAttribute("integrity");
  }

  const policy = "default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'";
  const documentSource = '<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer">' +
    '<meta http-equiv="Content-Security-Policy" content="' + policy + '">' +
    "<script>(" + forwardPreviewConsole.toString() + ")();</script>" + template.innerHTML;
  return { documentSource, notices };
}

function findWebsiteEntry(files, active) {
  if (/\.html?$/i.test(active) && files.has(active)) return active;
  if (files.has("index.html")) return "index.html";
  return [...files.keys()].find((path) => /\.html?$/i.test(path));
}

function setupWebsitePreview(files, getActivePath) {
  const open = document.querySelector("#open-preview");
  const panel = document.querySelector("#website-preview");
  const layout = document.querySelector("#project-layout");
  const surface = document.querySelector("#preview-surface");
  const status = document.querySelector("#preview-status");
  const output = document.querySelector("#preview-console");
  let frame;
  let previousSource;
  let timer;
  let lines = 0;
  open.hidden = false;

  function showLog(kind, text) {
    if (lines >= 80) return;
    lines++;
    output.hidden = false;
    const line = document.createElement("p");
    if (kind === "warn" || kind === "error") line.className = kind;
    line.textContent = text.slice(0, 2000);
    output.append(line);
    output.scrollTop = output.scrollHeight;
  }

  function render(force = false) {
    const entry = findWebsiteEntry(files, getActivePath());
    const { documentSource, notices } = buildPreview(entry ? files : previewExample, entry ?? "index.html");
    status.textContent = entry ?? "Interactive example. Create index.html to preview your project.";
    const signature = JSON.stringify([documentSource, notices]);
    if (!force && previousSource === signature) return;
    previousSource = signature;
    lines = 0;
    output.replaceChildren();
    output.hidden = true;
    frame = document.createElement("iframe");
    frame.title = "Rendered website";
    frame.setAttribute("sandbox", "allow-scripts");
    frame.referrerPolicy = "no-referrer";
    frame.srcdoc = documentSource;
    surface.replaceChildren(frame);
    for (const notice of notices) showLog("warn", notice);
  }

  function close() {
    clearTimeout(timer);
    panel.hidden = true;
    layout.classList.remove("has-preview");
    open.setAttribute("aria-expanded", "false");
    surface.replaceChildren();
    frame = null;
    previousSource = null;
    editor?.refresh();
    open.focus();
  }

  window.addEventListener("message", (event) => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== "null") return;
    const data = event.data;
    if (data?.tracepadPreview === true && typeof data.text === "string") showLog(data.kind, data.text);
  });
  function show() {
    clearTimeout(timer);
    panel.hidden = false;
    layout.classList.add("has-preview");
    open.setAttribute("aria-expanded", "true");
    render();
    editor?.refresh();
    document.querySelector("#preview-title").focus();
  }

  open.addEventListener("click", () => {
    if (panel.hidden) show();
    else close();
  });
  document.querySelector("#refresh-preview").addEventListener("click", () => {
    clearTimeout(timer);
    render(true);
  });
  document.querySelector("#close-preview").addEventListener("click", close);

  function schedule() {
    if (panel.hidden) return;
    clearTimeout(timer);
    timer = setTimeout(render, 450);
  }

  return { show, close, schedule };
}
