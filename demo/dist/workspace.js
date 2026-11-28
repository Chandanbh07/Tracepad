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
  const active = saved.active === null && tabs.length === 0 ? null
    : files.has(saved.active) ? saved.active : tabs[0] ?? files.keys().next().value;
  if (active && !tabs.includes(active)) tabs.push(active);
  const folders = Array.isArray(saved.folders) ? saved.folders.filter(validFilePath) : [];
  return { files: [...files], tabs, active, folders };
}

function languageFor(path) {
  const filename = path.toLowerCase();
  const runtime = Object.values(hostedRuntimes).find((entry) => entry.mode && filename.endsWith(entry.extension));
  if (runtime) return [runtime.label, runtime.mode, runtime.badge];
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
  const folderButton = document.querySelector("#new-folder");
  const renameButton = document.querySelector("#rename-file");
  const fileMenu = document.querySelector("#file-menu");
  const folderMenu = document.querySelector("#folder-menu");
  const folderDownload = document.querySelector("#download-folder");
  const zipMenu = document.querySelector("#zip-menu");
  const zipActions = document.querySelector("#zip-actions");
  const share = document.querySelector("#share");
  const previewButton = document.querySelector("#open-preview");
  const editorSurface = document.querySelector(".editor-surface");
  const emptyEditor = document.querySelector("#empty-editor");
  const download = document.querySelector("#download");
  const filename = document.querySelector("#filename");
  const languageLabel = document.querySelector(".language");
  const projects = workspaceLocation();
  let data = readProject(null, readCode());
  try {
    data = readProject(localStorage.getItem(projects.key), readCode());
  } catch {
    saveStatus.textContent = "Project could not be loaded";
  }
  const files = new Map(data.files);
  const explicitFolders = new Set(data.folders);
  const collapsedFolders = new Set();
  const documents = new Map();
  setupProjectZip(projects, files);
  let tabs = data.tabs;
  let active = data.active;
  let renamePath = null;
  let menuPath;
  let menuTrigger;
  let pathAction = createButton;
  const websitePreview = setupWebsitePreview(files, () => active);
  function openRuntime(runtime) {
    const python = runtime === "python";
    const sqlite = runtime === "sqlite";
    const hosted = hostedRuntimes[runtime];
    const web = runtime === "html" || runtime === "css";
    const language = hosted?.label ?? (web ? runtime.toUpperCase() : python ? "Python" : sqlite ? "SQLite" : "JavaScript");
    const existing = [...files.keys()].find((path) => languageFor(path)[0] === language);
    if (existing) return openFile(existing, true);
    const base = hosted?.base ?? (runtime === "html" ? "index" : runtime === "css" ? "style" : python ? "main" : sqlite ? "query" : "scratch");
    const extension = hosted?.extension ?? (web ? "." + runtime : python ? ".py" : sqlite ? ".sql" : ".js");
    let path = base + extension;
    for (let suffix = 2; files.has(path) || explicitFolders.has(path) ||
      [...files.keys(), ...explicitFolders].some((name) => name.startsWith(path + "/")); suffix++) {
      path = base + "-" + suffix + extension;
    }
    const webStarter = runtime === "html" ? '<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><title>Tracepad</title></head>\n<body><h1>Hello from Tracepad</h1></body>\n</html>\n'
      : "body {\n  font-family: system-ui, sans-serif;\n}\n";
    files.set(path, hosted?.starter ?? (web ? webStarter : python ? 'name = input("Name: ")\nprint(f"Hello, {name}!")\n' : sqlite ? "CREATE TABLE tasks (title TEXT, done INTEGER);\nINSERT INTO tasks VALUES ('Review the query', 0), ('Set up SQLite', 1);\nSELECT title FROM tasks WHERE done = 0;\n" : starterJavaScript));
    openFile(path, true);
  }
  const updateRuntime = setupRuntimeCatalog(openRuntime, () => active ? languageFor(active)[0] : "Choose language");

  function persist() {
    try {
      localStorage.setItem(projects.key, JSON.stringify({ name: projects.name, files: [...files], folders: [...explicitFolders], tabs, active }));
      saveStatus.textContent = "Saved on this device";
    } catch {
      saveStatus.textContent = "Project could not be saved";
    }
  }

  function recordEdit() {
    if (!active) return;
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

  function positionMenu(menu, trigger) {
    const rect = trigger.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = menu;
    menu.style.left = Math.max(4, Math.min(rect.right - width, innerWidth - width - 4)) + "px";
    menu.style.top = Math.max(4, rect.bottom + height + 4 <= innerHeight ? rect.bottom + 4 : rect.top - height - 4) + "px";
  }

  zipMenu.addEventListener("toggle", (event) => {
    if (event.newState === "open") positionMenu(zipMenu, zipActions);
  });
  tree.addEventListener("scroll", () => {
    fileMenu.hidePopover();
    folderMenu.hidePopover();
  }, { passive: true });
  let downloadFolder;
  folderDownload.addEventListener("click", () => {
    folderMenu.hidePopover();
    downloadFolder?.();
  });

  function renderTree() {
    const folders = new Map([["", tree]]);
    tree.replaceChildren();
    const paths = [...explicitFolders].map((path) => path + "/")
      .concat([...files.keys()]).sort((a, b) => a.localeCompare(b));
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
          const archive = document.createElement("button");
          archive.type = "button";
          archive.className = "explorer-file-actions";
          archive.title = "Actions for folder " + folder;
          archive.setAttribute("aria-label", archive.title);
          archive.setAttribute("aria-controls", folderMenu.id);
          archive.textContent = "⋯";
          archive.addEventListener("click", (event) => {
            event.preventDefault();
            folderMenu.showPopover({ source: archive });
            positionMenu(folderMenu, archive);
            folderDownload.focus();
            downloadFolder = () => {
              const base = folder.split("/").at(-1);
              const prefix = folder + "/";
              const entries = new Map([...files].filter(([path]) => path.startsWith(prefix))
                .map(([path, code]) => [base + "/" + path.slice(prefix.length), code]));
              const directories = [base, ...[...explicitFolders].filter((path) => path.startsWith(prefix))
                .map((path) => base + "/" + path.slice(prefix.length))];
              try {
                downloadProjectZip(zipProject(entries, directories), base + ".zip");
              } catch (error) {
                document.querySelector("#zip-status").textContent = error.message;
              }
            };
          });
          label.append(archive);
          group.open = !collapsedFolders.has(folder);
          group.addEventListener("toggle", () => {
            if (group.open) collapsedFolders.delete(folder);
            else collapsedFolders.add(folder);
          });
          group.append(label);
          folders.get(parent).append(group);
          folders.set(folder, group);
        }
        parent = folder;
      }
      if (!name) continue;
      const row = document.createElement("div");
      row.className = "explorer-file-row";
      const open = fileButton(path, name);
      open.className = "explorer-open-file";
      const actions = document.createElement("button");
      actions.type = "button";
      actions.className = "explorer-file-actions";
      actions.textContent = "⋯";
      actions.title = "Actions for " + path;
      actions.setAttribute("aria-label", actions.title);
      actions.setAttribute("aria-controls", fileMenu.id);
      actions.setAttribute("aria-expanded", "false");
      actions.addEventListener("click", () => {
        if (fileMenu.matches(":popover-open")) {
          menuTrigger.setAttribute("aria-expanded", "false");
          fileMenu.hidePopover();
          if (menuTrigger === actions) return;
        }
        menuPath = path;
        menuTrigger = actions;
        fileMenu.showPopover({ source: actions });
        positionMenu(fileMenu, actions);
        actions.setAttribute("aria-expanded", "true");
        renameButton.focus();
      });
      row.append(open, actions);
      folders.get(parent).append(row);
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
      close.addEventListener("click", () => {
        const index = tabs.indexOf(path);
        tabs.splice(index, 1);
        if (active === path) openFile(tabs[Math.min(index, tabs.length - 1)] ?? null, true);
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
    editorSurface.hidden = !path;
    emptyEditor.hidden = Boolean(path);
    download.disabled = share.disabled = !path;
    share.dataset.path = path ?? "";
    document.querySelector("#share-panel").hidden = true;
    share.setAttribute("aria-expanded", "false");
    const webFile = path && (/\.(?:html?|css)$/i.test(path) ||
      (/\.(?:js|mjs)$/i.test(path) && !/\.node\.js$/i.test(path) && findWebsiteEntry(files, path)));
    if (!webFile && !document.querySelector("#website-preview").hidden) websitePreview.close();
    previewButton.hidden = !webFile;
    if (!path) {
      filename.textContent = "Editor";
      languageLabel.textContent = "";
      updateRuntime();
      renderTree();
      renderTabs();
      if (save) persist();
      return;
    }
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
    editor?.refresh();
  }

  function startPathEdit(path, action) {
    renamePath = path;
    pathAction = action;
    form.hidden = false;
    input.value = path ?? "";
    input.placeholder = action === folderButton ? "src/components" : "src/app.js";
    error.textContent = "";
    input.focus();
    input.select();
  }

  function closePathEdit() {
    form.hidden = true;
    pathAction.focus();
  }

  createButton.addEventListener("click", () => startPathEdit(null, createButton));
  folderButton.addEventListener("click", () => startPathEdit(null, folderButton));
  fileMenu.addEventListener("toggle", (event) => {
    if (event.newState === "closed") menuTrigger?.setAttribute("aria-expanded", "false");
  });
  renameButton.addEventListener("click", () => {
    fileMenu.hidePopover();
    startPathEdit(menuPath, menuTrigger);
  });
  document.querySelector("#download-tree-file").addEventListener("click", () => {
    downloadTextFile(files.get(menuPath), menuPath.split("/").at(-1));
    fileMenu.hidePopover();
  });
  document.querySelector("#copy-file-path").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(menuPath);
      fileMenu.hidePopover();
    } catch {
      document.querySelector("#zip-status").textContent = menuPath;
    }
  });
  document.querySelector("#cancel-path").addEventListener("click", closePathEdit);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const path = input.value.trim();
    if (!validFilePath(path)) {
      error.textContent = "Enter a relative path such as " + input.placeholder + ".";
      return;
    }
    if (path === renamePath) return closePathEdit();
    const conflict = [...files.keys()].some((existing) => existing !== renamePath &&
      (existing === path || existing.startsWith(path + "/") || path.startsWith(existing + "/")));
    const folderConflict = explicitFolders.has(path) || (pathAction !== folderButton &&
      [...explicitFolders].some((folder) => folder.startsWith(path + "/")));
    if (pathAction === folderButton) {
      if (files.has(path) || [...files.keys()].some((file) => path.startsWith(file + "/")) || folderConflict) {
        error.textContent = "That path conflicts with an existing file or folder.";
        return;
      }
      explicitFolders.add(path);
      persist();
      renderTree();
      closePathEdit();
      return;
    }
    if (conflict || folderConflict) {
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
  const url = new URL(location.href);
  const requested = url.searchParams.get("language");
  if (["javascript", "python", "html", "css", "sqlite"].includes(requested) || Object.hasOwn(hostedRuntimes, requested)) {
    url.searchParams.delete("language");
    history.replaceState(null, "", url);
    openRuntime(requested);
  }
  setupWorkbench({ files, folders: explicitFolders, openFile, activeFile: () => active, key: projects.key });
}

if (snapshot?.code === undefined) setupWorkspace();
else if (snapshot.path && validFilePath(snapshot.path)) {
  const [language, mode] = languageFor(snapshot.path);
  document.querySelector("#filename").textContent = snapshot.path;
  document.querySelector(".language").textContent = language;
  document.querySelector("#download").dataset.filename = snapshot.path.split("/").at(-1);
  editor?.setOption("mode", mode);
  if (language !== "JavaScript") {
    runButton.dataset.unsupported = "true";
    runButton.disabled = true;
    runButton.textContent = "Run";
    runStatus.textContent = "Snapshot preview";
  }
}
