const snapshotPrefix = "#snapshot=";
const snapshotUrlLimit = 16000;

function readSnapshot(hash) {
  if (!hash.startsWith(snapshotPrefix)) return null;
  try {
    if (hash.length > snapshotUrlLimit) throw new RangeError();
    return { code: decodeURIComponent(hash.slice(snapshotPrefix.length)) };
  } catch {
    return { invalid: true };
  }
}

function makeSnapshotUrl(href, code) {
  const url = new URL(href);
  url.hash = snapshotPrefix + encodeURIComponent(code);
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
      field.value = makeSnapshotUrl(window.location.href, readCode());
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
    if (snapshot || window.location.hash.startsWith(snapshotPrefix)) window.location.reload();
  });
}
