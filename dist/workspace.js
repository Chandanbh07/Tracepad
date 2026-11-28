const projectKey = "tracepad.project.v1";
const starterPath = "scratch.js";
const starterJavaScript = 'console.log("Hello from Tracepad");';

function validFilePath(path) {
  return typeof path === "string" && path.length <= 160 && path.split("/").every(
    (part) => /^[\p{L}\p{N}_.-][\p{L}\p{N}_. -]*$/u.test(part) &&
      part === part.trim() && part !== "." && part !== "..",
  );
}

function readProject(raw, starterCode) {
  const starter = { files: [[starterPath, starterCode]], tabs: [starterPath], active: starterPath };
  if (raw === null) return starter;
  const saved = JSON.parse(raw);
  if (!Array.isArray(saved?.files) || !saved.files.length || !Array.isArray(saved.tabs)) return starter;
  const files = new Map(saved.files.filter((entry) => Array.isArray(entry) &&
    validFilePath(entry[0]) && typeof entry[1] === "string"));
  if (!files.size) return starter;
  const tabs = [...new Set(saved.tabs.filter((path) => files.has(path)))];
  const active = files.has(saved.active) ? saved.active : tabs[0] ?? files.keys().next().value;
  if (!tabs.includes(active)) tabs.push(active);
  return { files: [...files], tabs, active };
}

function languageFor(path) {
  const extension = path.split(".").pop().toLowerCase();
  if (["js", "mjs", "cjs"].includes(extension)) return ["JavaScript", "javascript", "JS"];
  if (["html", "htm"].includes(extension)) return ["HTML", "htmlmixed", "HTML"];
  if (extension === "py") return ["Python", "python", "PY"];
  if (extension === "java") return ["Java", "text/x-java", "JAVA"];
  if (extension === "c") return ["C", "text/x-csrc", "C"];
  if (["cpp", "cc", "cxx"].includes(extension)) return ["C++", "text/x-c++src", "C++"];
  if (extension === "sql") return ["SQLite", "text/x-sql", "SQL"];
  if (extension === "css") return ["CSS", "css", "CSS"];
  if (extension === "json") return ["JSON", "application/json", "JSON"];
  return ["Plain text", null, "TXT"];
}

function setupWorkspace() {
  const explorer = document.querySelector("#explorer");
  const tree = document.querySelector("#file-tree");
  const tabBar = document.querySelector("#file-tabs");
  const form = document.querySelector("#path-form");
  const input = document.querySelector("#file-path");
  const error = document.querySelector("#path-error");
  const createButton = document.querySelector("#new-file");
  const renameButton = document.querySelector("#rename-file");
  const share = document.querySelector("#share");
  const download = document.querySelector("#download");
  const filename = document.querySelector("#filename");
  const languageLabel = document.querySelector(".language");
  let data = readProject(null, readCode());
  try {
    data = readProject(localStorage.getItem(projectKey), readCode());
  } catch {
    saveStatus.textContent = "Project could not be loaded";
  }
  const files = new Map(data.files);
  const documents = new Map();
  let tabs = data.tabs;
  let active = data.active;
  let renamePath = null;
  const websitePreview = setupWebsitePreview(files, () => active);
  const updateRuntime = setupRuntimeCatalog((runtime) => {
    if (runtime === "web") {
      const entry = findWebsiteEntry(files, active);
      if (entry && entry !== active) openFile(entry, true);
      websitePreview.show();
      return;
    }
    const python = runtime === "python";
    const sqlite = runtime === "sqlite";
    const hosted = hostedRuntimes[runtime];
    const language = hosted?.label ?? (python ? "Python" : sqlite ? "SQLite" : "JavaScript");
    const existing = [...files.keys()].find((path) => languageFor(path)[0] === language);
    if (existing) return openFile(existing, true);
    const base = hosted?.base ?? (python ? "main" : sqlite ? "query" : "scratch");
    const extension = hosted?.extension ?? (python ? ".py" : sqlite ? ".sql" : ".js");
    let path = base + extension;
    for (let suffix = 2; [...files.keys()].some((name) => name === path || name.startsWith(path + "/")); suffix++) {
      path = base + "-" + suffix + extension;
    }
    files.set(path, hosted?.starter ?? (python ? 'name = input("Name: ")\nprint(f"Hello, {name}!")\n' : sqlite ? "CREATE TABLE tasks (title TEXT, done INTEGER);\nINSERT INTO tasks VALUES ('Review the query', 0), ('Set up SQLite', 1);\nSELECT title FROM tasks WHERE done = 0;\n" : starterJavaScript));
    openFile(path, true);
  }, () => languageFor(active)[0]);

  function persist() {
    try {
      localStorage.setItem(projectKey, JSON.stringify({ files: [...files], tabs, active }));
      saveStatus.textContent = "Saved on this device";
    } catch {
      saveStatus.textContent = "Project could not be saved";
    }
  }

  function recordEdit() {
    files.set(active, readCode());
    websitePreview.schedule();
    persist();
  }

  function fileButton(path, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.title = path;
    if (active === path) button.setAttribute("aria-current", "true");
    button.addEventListener("click", () => openFile(path, true));
    return button;
  }

  function renderTree() {
    const folders = new Map([["", tree]]);
    tree.replaceChildren();
    const paths = [...files.keys()].sort((a, b) => a.localeCompare(b));
    for (const path of paths) {
      const parts = path.split("/");
      const name = parts.pop();
      let parent = "";
      for (const part of parts) {
        const folder = parent ? parent + "/" + part : part;
        if (!folders.has(folder)) {
          const group = document.createElement("details");
          const label = document.createElement("summary");
          label.textContent = part;
          group.open = true;
          group.append(label);
          folders.get(parent).append(group);
          folders.set(folder, group);
        }
        parent = folder;
      }
      folders.get(parent).append(fileButton(path, name));
    }
  }

  function renderTabs() {
    tabBar.replaceChildren();
    for (const path of tabs) {
      const tab = document.createElement("div");
      tab.className = "file-tab";
      const close = document.createElement("button");
      close.type = "button";
      close.textContent = "×";
      close.setAttribute("aria-label", "Close " + path);
      close.disabled = tabs.length === 1;
      close.addEventListener("click", () => {
        const index = tabs.indexOf(path);
        tabs.splice(index, 1);
        if (active === path) openFile(tabs[Math.min(index, tabs.length - 1)], true);
        else {
          renderTabs();
          persist();
        }
      });
      tab.append(fileButton(path, path.split("/").at(-1)), close);
      tabBar.append(tab);
    }
  }

  function openFile(path, save = false) {
    active = path;
    if (!tabs.includes(path)) tabs.push(path);
    const [language, mode, icon] = languageFor(path);
    if (editor) {
      if (!documents.has(path)) documents.set(path, new window.CodeMirror.Doc(files.get(path), mode));
      const doc = documents.get(path);
      if (editor.getDoc() !== doc) editor.swapDoc(doc);
      const { line, ch } = editor.getCursor();
      showPosition(line, ch);
    } else {
      source.value = files.get(path);
      showPosition(0, 0);
    }
    const badge = document.createElement("span");
    badge.className = "file-icon";
    badge.setAttribute("aria-hidden", "true");
    badge.textContent = icon;
    filename.replaceChildren(badge, document.createTextNode(path));
    languageLabel.textContent = language;
    download.dataset.filename = path.split("/").at(-1);
    const runnable = language === "JavaScript";
    share.disabled = !runnable;
    share.title = runnable ? "" : "Snapshots are available for JavaScript files";
    updateRuntime();
    document.querySelector("#share-panel").hidden = true;
    share.setAttribute("aria-expanded", "false");
    renderTree();
    renderTabs();
    websitePreview.schedule();
    if (save) {
      persist();
      if (editor) editor.focus();
      else source.focus();
    }
  }

  function startPathEdit(path) {
    renamePath = path;
    form.hidden = false;
    input.value = path ?? "";
    error.textContent = "";
    input.focus();
    input.select();
  }

  function closePathEdit() {
    form.hidden = true;
    (renamePath === null ? createButton : renameButton).focus();
  }

  createButton.addEventListener("click", () => startPathEdit(null));
  renameButton.addEventListener("click", () => startPathEdit(active));
  document.querySelector("#cancel-path").addEventListener("click", closePathEdit);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const path = input.value.trim();
    if (!validFilePath(path)) {
      error.textContent = "Enter a file path such as src/app.js.";
      return;
    }
    if (path === renamePath) return closePathEdit();
    const conflict = [...files.keys()].some((existing) => existing !== renamePath &&
      (existing === path || existing.startsWith(path + "/") || path.startsWith(existing + "/")));
    if (conflict) {
      error.textContent = "That path conflicts with an existing file or folder.";
      return;
    }
    if (renamePath === null) {
      files.set(path, "");
    } else {
      files.set(path, files.get(renamePath));
      files.delete(renamePath);
      documents.delete(renamePath);
      tabs = tabs.map((tab) => tab === renamePath ? path : tab);
    }
    closePathEdit();
    openFile(path, true);
  });

  if (editor) editor.on("change", recordEdit);
  else source.addEventListener("input", recordEdit);
  workspaceOwnsDraft = true;
  explorer.hidden = false;
  tabBar.hidden = false;
  document.querySelector("#project-layout").classList.add("has-explorer");
  openFile(active);
}

if (snapshot?.code === undefined) setupWorkspace();
