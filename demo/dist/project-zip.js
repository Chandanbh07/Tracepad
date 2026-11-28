const importedWorkspacePrefix = "tracepad.workspace.";
const maxZipBytes = 2 * 1024 * 1024;
const maxWorkspaceBytes = 1024 * 1024;
const maxWorkspaceFiles = 200;

function unzipProject(bytes) {
  if (bytes.length > maxZipBytes) throw new Error("Choose a ZIP file up to 2 MB.");
  if (bytes.length < 22) throw new Error("This is not a valid ZIP archive.");

  let total = 0;
  let entries = 0;
  const paths = new Set();
  const extracted = fflate.unzipSync(bytes, {
    filter({ name, size, originalSize, compression }) {
      if (++entries > 400) throw new Error("This ZIP has too many entries.");
      if (name.endsWith("/") || name.startsWith("__MACOSX/") || /(^|\/)\.DS_Store$/.test(name)) return false;
      if (!validFilePath(name) || name === "__proto__") throw new Error("The ZIP contains an unsupported file path.");
      if (paths.has(name)) throw new Error("The ZIP contains duplicate paths.");
      if (!Number.isSafeInteger(originalSize) || originalSize < 0 ||
          ![0, 8].includes(compression) || (compression === 0 && size !== originalSize)) {
        throw new Error("The ZIP uses an unsupported compression method.");
      }
      paths.add(name);
      total += originalSize;
      if (total > maxWorkspaceBytes || paths.size > maxWorkspaceFiles) {
        throw new Error("Projects can contain up to 200 files and 1 MB of source.");
      }
      return true;
    },
  });

  if (!paths.size) throw new Error("The ZIP does not contain any files.");
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  return [...paths].map((path) => {
    const parts = path.split("/");
    while (parts.length > 1) {
      parts.pop();
      if (paths.has(parts.join("/"))) throw new Error("A file and folder share the same path.");
    }
    try {
      const bytes = extracted[path];
      const content = decoder.decode(bytes);
      if (content.includes("\0")) throw new Error();
      return [path, content];
    } catch {
      throw new Error("Only UTF-8 text files can be imported. Check " + path + ".");
    }
  });
}

function zipProject(files, folders = []) {
  const entries = Object.create(null);
  let size = 0;
  for (const [path, content] of files) {
    if (path === "__proto__") throw new Error("Rename __proto__ before exporting.");
    if (content.includes("\0")) throw new Error("Projects can only export text files.");
    const bytes = fflate.strToU8(content);
    size += bytes.length;
    if (files.size > maxWorkspaceFiles || size > maxWorkspaceBytes) {
      throw new Error("Projects can export up to 200 files and 1 MB of source.");
    }
    entries[path] = bytes;
  }
  for (const folder of folders) entries[folder + "/"] = new Uint8Array();
  return fflate.zipSync(entries);
}

function downloadProjectZip(bytes, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
  const download = document.createElement("a");
  download.href = url;
  download.download = filename;
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function workspaceLocation() {
  const url = new URL(window.location.href);
  const requested = url.searchParams.get("workspace");
  const entries = [{ id: "", name: "My workspace" }];
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(importedWorkspacePrefix)) continue;
      const id = key.slice(importedWorkspacePrefix.length);
      if (!/^[a-f0-9-]{36}$/.test(id)) continue;
      try {
        const workspace = JSON.parse(localStorage.getItem(key));
        if (Array.isArray(workspace?.files) && workspace.files.length && typeof workspace.name === "string") {
          entries.push({ id, name: workspace.name });
        }
      } catch {
        continue;
      }
    }
  } catch {
    // The default workspace can still be used with storage disabled.
  }
  const selected = entries.find(({ id }) => id === requested) ?? entries[0];
  return { ...selected, entries, key: selected.id ? importedWorkspacePrefix + selected.id : projectKey };
}

function setupProjectZip(project, files) {
  const select = document.querySelector("#project-select");
  const picker = document.querySelector("#zip-file");
  const status = document.querySelector("#zip-status");
  const importButton = document.querySelector("#import-zip");

  function openWorkspace(id) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("workspace", id);
    else url.searchParams.delete("workspace");
    if (url.hash.startsWith("#project=")) url.hash = "";
    window.location.assign(url);
  }

  const shareWorkspace = document.querySelector("#share-workspace");
  shareWorkspace.hidden = false;
  shareWorkspace.addEventListener("click", () => {
    const field = document.querySelector("#snapshot-link");
    const shareStatus = document.querySelector("#share-status");
    try {
      const bytes = zipProject(files);
      if (bytes.length > 11000) throw new Error("This workspace is too large for a link. Export a ZIP from the workspace menu.");
      const url = new URL(location.href);
      url.searchParams.delete("workspace");
      url.hash = "project=" + btoa(String.fromCharCode(...bytes));
      field.value = url.href;
      document.querySelector("#copy-snapshot").disabled = false;
      shareStatus.textContent = "Anyone with site access and this link can open a copy of these files.";
      field.focus();
      field.select();
    } catch (error) {
      shareStatus.textContent = error.message;
    }
  });
  const sharedPanel = document.querySelector("#shared-workspace");
  function showSharedWorkspace() {
    sharedPanel.hidden = !location.hash.startsWith("#project=");
  }
  showSharedWorkspace();
  window.addEventListener("hashchange", showSharedWorkspace);
  document.querySelector("#open-shared-workspace").addEventListener("click", () => {
    try {
      const encoded = location.hash.slice("#project=".length);
      if (encoded.length > 15000) throw new Error("Workspace link is too large.");
      const entries = unzipProject(Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0)));
      const id = crypto.randomUUID();
      const active = findWebsiteEntry(new Map(entries), "") ?? entries[0][0];
      localStorage.setItem(importedWorkspacePrefix + id, JSON.stringify({ name: "Shared workspace", files: entries, tabs: [active], active }));
      openWorkspace(id);
    } catch {
      document.querySelector("#shared-workspace-status").textContent = "Could not open this workspace link.";
    }
  });

  for (const { id, name } of project.entries) {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = name;
    select.append(option);
  }
  select.value = project.id;
  select.addEventListener("change", () => openWorkspace(select.value));
  importButton.addEventListener("click", () => picker.click());
  picker.addEventListener("change", async () => {
    const file = picker.files[0];
    if (!file) return;
    importButton.disabled = true;
    status.textContent = "Reading ZIP…";
    try {
      if (file.size > maxZipBytes) throw new Error("Choose a ZIP file up to 2 MB.");
      const entries = unzipProject(new Uint8Array(await file.arrayBuffer()));
      const id = crypto.randomUUID();
      const name = file.name.replace(/\.zip$/i, "").trim().slice(0, 70) || "Imported project";
      const active = findWebsiteEntry(new Map(entries), "") ?? entries[0][0];
      try {
        localStorage.setItem(importedWorkspacePrefix + id, JSON.stringify({ name, files: entries, tabs: [active], active }));
      } catch {
        throw new Error("Browser storage could not save the imported project.");
      }
      openWorkspace(id);
    } catch (error) {
      status.textContent = error.code ? "This ZIP could not be read." : error.message;
    } finally {
      picker.value = "";
      importButton.disabled = false;
    }
  });

  document.querySelector("#export-zip").addEventListener("click", () => {
    try {
      const name = project.name.replace(/[^\p{L}\p{N} ._-]/gu, "_") || "Tracepad";
      downloadProjectZip(zipProject(files), name + ".zip");
      status.textContent = "Exported " + files.size + (files.size === 1 ? " file." : " files.");
    } catch (error) {
      status.textContent = error.message;
    }
  });
}
