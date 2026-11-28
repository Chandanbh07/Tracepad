const snapshotPrefix = "#snapshot=";
const snippetPrefix = "#snippet=";
const snapshotUrlLimit = 16000;

function readSnapshot(hash) {
  if (!hash.startsWith(snapshotPrefix) && !hash.startsWith(snippetPrefix)) return null;
  try {
    if (hash.length > snapshotUrlLimit) throw new RangeError();
    if (hash.startsWith(snapshotPrefix)) return { code: decodeURIComponent(hash.slice(snapshotPrefix.length)) };
    const snippet = JSON.parse(decodeURIComponent(hash.slice(snippetPrefix.length)));
    if (typeof snippet.code !== "string" || typeof snippet.path !== "string" || snippet.path.length > 160) throw new TypeError();
    return snippet;
  } catch {
    return { invalid: true };
  }
}

function makeSnapshotUrl(href, code, path) {
  const url = new URL(href);
  url.hash = path ? snippetPrefix + encodeURIComponent(JSON.stringify({ path, code })) : snapshotPrefix + encodeURIComponent(code);
  if (url.href.length > snapshotUrlLimit) throw new RangeError();
  return url.href;
}

function setupSnapshotSharing(readCode, snapshot) {
  const share = document.querySelector("#share");
  const panel = document.querySelector("#share-panel");
  const field = document.querySelector("#snapshot-link");
  const status = document.querySelector("#share-status");
  const copy = document.querySelector("#copy-snapshot");

  share.addEventListener("click", () => {
    panel.hidden = false;
    share.setAttribute("aria-expanded", "true");
    try {
      field.value = makeSnapshotUrl(window.location.href, readCode(), share.dataset.path || snapshot?.path);
      copy.disabled = false;
      status.textContent = "Anyone with site access and this link can read the code in this snapshot.";
      field.focus();
      field.select();
    } catch {
      field.value = "";
      copy.disabled = true;
      status.textContent = "This snippet cannot fit in a snapshot link. Use Download file for a file copy.";
    }
  });

  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(field.value);
      status.textContent = "Snapshot link copied.";
    } catch {
      field.focus();
      field.select();
      status.textContent = "Copy the selected link using your keyboard or browser menu.";
    }
  });

  document.querySelector("#close-share").addEventListener("click", () => {
    panel.hidden = true;
    share.setAttribute("aria-expanded", "false");
    share.focus();
  });

  if (snapshot) {
    document.querySelector("#snapshot-notice").hidden = false;
    document.querySelector("#snapshot-message").textContent = snapshot.invalid
      ? "This snapshot link is invalid. Your local draft is open."
      : "You’re viewing a snapshot. Share a new snapshot to keep your edits.";
    document.querySelector("#back-to-draft").addEventListener("click", () => {
      const url = new URL(window.location.href);
      url.hash = "";
      history.replaceState(null, "", url);
      window.location.reload();
    });
  }

  window.addEventListener("hashchange", () => {
    if (snapshot || readSnapshot(window.location.hash)) window.location.reload();
  });
}
