const themeToggle = document.querySelector("#theme-toggle");
const dockLayout = document.querySelector("#project-layout");
const explorerToggle = document.querySelector("#explorer-toggle");
const outputToggle = document.querySelector("#output-toggle");
const dockResizer = document.querySelector("#dock-resizer");
const narrowWorkspace = matchMedia("(max-width: 760px)");

function setDockPanel(panel, button, open) {
  dockLayout.classList.toggle(panel + "-collapsed", !open);
  button.setAttribute("aria-expanded", String(open));
  editor?.refresh();
}

function setWorkspaceLayout() {
  setDockPanel("explorer", explorerToggle, !narrowWorkspace.matches);
  setDockPanel("output", outputToggle, !narrowWorkspace.matches);
}
setWorkspaceLayout();
narrowWorkspace.addEventListener("change", setWorkspaceLayout);
explorerToggle.hidden = snapshot?.code !== undefined;
if (explorerToggle.hidden) setDockPanel("explorer", explorerToggle, false);
explorerToggle.addEventListener("click", () => {
  setDockPanel("explorer", explorerToggle, dockLayout.classList.contains("explorer-collapsed"));
});
dockLayout.querySelector("#file-tree").addEventListener("click", (event) => {
  if (narrowWorkspace.matches && event.target.closest(".explorer-open-file")) setDockPanel("explorer", explorerToggle, false);
});
outputToggle.addEventListener("click", () => {
  const preview = document.querySelector("#close-preview");
  if (!document.querySelector("#website-preview").hidden) {
    preview.click();
    setDockPanel("output", outputToggle, true);
    return;
  }
  setDockPanel("output", outputToggle, dockLayout.classList.contains("output-collapsed"));
});
document.querySelector("#run-feedback").addEventListener("click", (event) => {
  event.preventDefault();
  if (!document.querySelector("#website-preview").hidden) document.querySelector("#close-preview").click();
  setDockPanel("output", outputToggle, true);
  document.querySelector("#console-title").focus();
});
const dockPreview = document.querySelector("#website-preview");
new MutationObserver(() => {
  if (!dockPreview.hidden) setDockPanel("output", outputToggle, true);
}).observe(dockPreview, { attributes: true, attributeFilter: ["hidden"] });

let outputWidth = 32;
function resizeOutput(width) {
  outputWidth = Math.round(Math.max(22, Math.min(52, width)));
  dockLayout.style.setProperty("--output-width", outputWidth + "%");
  dockResizer.setAttribute("aria-valuenow", String(outputWidth));
  editor?.refresh();
}
dockResizer.setAttribute("aria-valuemin", "22");
dockResizer.setAttribute("aria-valuemax", "52");
dockResizer.setAttribute("aria-valuenow", String(outputWidth));
dockResizer.addEventListener("pointerdown", (event) => {
  if (event.button === 0) dockResizer.setPointerCapture(event.pointerId);
});
dockResizer.addEventListener("pointermove", (event) => {
  if (!dockResizer.hasPointerCapture(event.pointerId)) return;
  const bounds = dockLayout.getBoundingClientRect();
  resizeOutput(100 * (bounds.right - event.clientX) / bounds.width);
});
dockResizer.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  resizeOutput(outputWidth + (event.key === "ArrowLeft" ? 3 : -3));
});

function setWorkbenchTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const label = theme === "light" ? "Dark mode" : "Light mode";
  themeToggle.title = label;
  themeToggle.setAttribute("aria-label", label);
}
try {
  setWorkbenchTheme(localStorage.getItem("tracepad.theme") === "light" ? "light" : "dark");
} catch {}
themeToggle.addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  setWorkbenchTheme(theme);
  try { localStorage.setItem("tracepad.theme", theme); } catch {}
});

const accountLink = document.querySelector("#account-link");
const returnPath = location.pathname + location.search;
const accountParams = new URLSearchParams({ return_to: returnPath });
if (accountLink) {
  accountLink.href = "/signin-with-chatgpt?" + accountParams;
  fetch("/api/account").then((response) => response.ok ? response.json() : null).then((account) => {
    if (!account?.signedIn) return;
    accountLink.textContent = "Sign out";
    accountLink.href = "/signout-with-chatgpt?" + accountParams;
  }).catch(() => {});
}

function configurePaneResize(handle, container, axis, property, initial, minimum, maximum, measure) {
  let value = initial;
  handle.setAttribute("aria-valuemin", String(minimum));
  handle.setAttribute("aria-valuemax", String(maximum));
  function resize(next) {
    value = Math.round(Math.max(minimum, Math.min(maximum, next)));
    container.style.setProperty(property, value + "%");
    handle.setAttribute("aria-valuenow", String(value));
    editor?.refresh();
  }
  resize(initial);
  handle.addEventListener("pointerdown", (event) => {
    if (event.button === 0) handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener("pointermove", (event) => {
    if (handle.hasPointerCapture(event.pointerId)) resize(measure(event, container.getBoundingClientRect()));
  });
  handle.addEventListener("keydown", (event) => {
    const keys = axis === "x" ? ["ArrowLeft", "ArrowRight"] : ["ArrowDown", "ArrowUp"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    resize(value + (event.key === keys[0] ? -3 : 3));
  });
}
configurePaneResize(document.querySelector("#explorer-resizer"), dockLayout, "x", "--explorer-width", 17, 12, 32,
  (event, bounds) => 100 * (event.clientX - bounds.left) / bounds.width);
const terminalResizer = document.querySelector("#terminal-resizer");
configurePaneResize(terminalResizer, document.querySelector("main"), "y", "--terminal-height", 34, 18, 64,
  (event, bounds) => 100 * (bounds.bottom - event.clientY) / bounds.height);

function setupWorkbench({ files, openFile, activeFile, key }) {
  const dialog = document.querySelector("#workbench-dialog");
  const heading = document.querySelector("#workbench-dialog-title");
  const search = document.querySelector("#workspace-search");
  const searchLabel = document.querySelector("#workspace-search-label");
  const results = document.querySelector("#workbench-results");
  const historyKey = key + ".runs";
  let history = [];
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey));
    if (Array.isArray(saved)) history = saved;
  } catch {}

  function showDialog(title, searching) {
    heading.textContent = title;
    search.hidden = searchLabel.hidden = !searching;
    dialog.showModal();
    if (searching) search.focus();
  }

  function resultButton(label, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", action);
    results.append(button);
  }

  let namesOnly = false;
  function searchFiles() {
    results.replaceChildren();
    const query = search.value.trim().toLowerCase();
    if (!query && !namesOnly) return;
    let count = 0;
    for (const [path, content] of files) {
      const lines = content.split("\n");
      const line = namesOnly ? -1 : lines.findIndex((text) => text.toLowerCase().includes(query));
      if (line < 0 && !path.toLowerCase().includes(query)) continue;
      resultButton(line < 0 ? path : path + ":" + (line + 1) + "  " + lines[line].trim().slice(0, 100), () => {
        dialog.close();
        openFile(path, true);
        if (line >= 0 && editor) {
          editor.setCursor(line, Math.max(0, lines[line].toLowerCase().indexOf(query)));
          editor.scrollIntoView({ line, ch: 0 }, 36);
        }
      });
      if (++count === 100) break;
    }
    if (!count) results.textContent = "No matching files.";
  }

  document.querySelector("#search-project").addEventListener("click", () => {
    namesOnly = false;
    search.value = "";
    searchFiles();
    showDialog("Search workspace", true);
  });
  document.addEventListener("keydown", (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "p") return;
    event.preventDefault();
    if (dialog.open) dialog.close();
    namesOnly = true;
    search.value = "";
    searchFiles();
    showDialog("Go to file", true);
  });
  search.addEventListener("keydown", (event) => {
    if (namesOnly && event.key === "Enter") results.querySelector("button")?.click();
  });
  document.querySelector("#output").addEventListener("tracepad:jump", ({ detail }) => {
    if (!files.has(detail.path)) return;
    openFile(detail.path, true);
    if (!editor) return;
    const line = Math.min(detail.line - 1, editor.lineCount() - 1);
    const position = { line, ch: Math.max(0, (detail.column ?? 1) - 1) };
    editor.setCursor(position);
    editor.scrollIntoView(position, 40);
  });
  search.addEventListener("input", searchFiles);

  let runFile;
  new MutationObserver(() => {
    const status = runStatus.textContent;
    if (/^(Running|Loading)/i.test(status)) runFile ??= activeFile();
    if (!["Finished", "Failed", "Stopped", "Timed out"].includes(status)) return;
    history.unshift({ path: runFile ?? activeFile(), status, at: Date.now(), output: document.querySelector("#output").innerText.slice(0, 3000) });
    runFile = undefined;
    history = history.slice(0, 25);
    try { localStorage.setItem(historyKey, JSON.stringify(history)); } catch {}
  }).observe(runStatus, { childList: true });

  document.querySelector("#run-history").addEventListener("click", () => {
    results.replaceChildren();
    if (!history.length) results.textContent = "Runs in this workspace will appear here.";
    for (const entry of history) {
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = entry.path + " · " + entry.status + " · " + new Date(entry.at).toLocaleString();
      const output = document.createElement("pre");
      output.textContent = entry.output || "No output";
      details.append(summary, output);
      results.append(details);
    }
    showDialog("Run history", false);
  });

  const terminal = document.querySelector("#terminal-toggle");
  const panel = document.querySelector("#terminal-panel");
  const surface = document.querySelector("#terminal-surface");
  terminal.hidden = document.querySelector("main").hasAttribute("data-demo");
  terminal.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    terminalResizer.hidden = panel.hidden;
    terminal.setAttribute("aria-expanded", String(!panel.hidden));
    if (panel.hidden) return;
    if (!surface.firstElementChild) {
      const frame = document.createElement("iframe");
      frame.title = "Buildroot Linux virtual machine";
      frame.referrerPolicy = "no-referrer";
      frame.sandbox = "allow-scripts allow-same-origin";
      frame.src = "terminal.html";
      surface.append(frame);
    }
    editor?.refresh();
  });
}
