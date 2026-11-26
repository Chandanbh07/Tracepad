const diffCellLimit = 1_000_000;
const shownLineLimit = 300;

function compareLines(original, current) {
  const before = original === "" ? [] : original.split(/\r\n?|\n/);
  const after = current === "" ? [] : current.split(/\r\n?|\n/);
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let oldEnd = before.length;
  let newEnd = after.length;
  while (oldEnd > start && newEnd > start && before[oldEnd - 1] === after[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }

  const removed = before.slice(start, oldEnd);
  const added = after.slice(start, newEnd);
  const columns = added.length + 1;
  const cells = (removed.length + 1) * columns;
  const coarse = removed.length > 0 && added.length > 0 && cells > diffCellLimit;
  const matches = !coarse && removed.length && added.length ? new Uint32Array(cells) : null;

  if (matches) {
    for (let i = removed.length - 1; i >= 0; i--) {
      for (let j = added.length - 1; j >= 0; j--) {
        const cell = i * columns + j;
        matches[cell] = removed[i] === added[j]
          ? 1 + matches[cell + columns + 1]
          : Math.max(matches[cell + columns], matches[cell + 1]);
      }
    }
  }

  const lines = [];
  let additions = 0;
  let deletions = 0;
  let i = 0;
  let j = 0;
  while (i < removed.length || j < added.length) {
    if (matches && i < removed.length && j < added.length && removed[i] === added[j]) {
      i++;
      j++;
      continue;
    }
    if (i < removed.length && (j === added.length || !matches ||
        matches[(i + 1) * columns + j] >= matches[i * columns + j + 1])) {
      if (lines.length < shownLineLimit) lines.push({ kind: "removed", number: start + i + 1, text: removed[i] });
      i++;
      deletions++;
    } else {
      if (lines.length < shownLineLimit) lines.push({ kind: "added", number: start + j + 1, text: added[j] });
      j++;
      additions++;
    }
  }
  return { lines, additions, deletions, coarse };
}

function setupComparison(original, readCode) {
  const button = document.querySelector("#compare");
  const panel = document.querySelector("#diff-panel");
  const summary = document.querySelector("#diff-summary");
  const list = document.querySelector("#diff-lines");
  let scheduled = false;
  button.hidden = false;

  function render() {
    const { lines, additions, deletions, coarse } = compareLines(original, readCode());
    const total = additions + deletions;
    const counts = additions + " added, " + deletions + " removed.";
    summary.textContent = total === 0 ? "No changes from the original." : [
      counts,
      coarse && "Large comparison shown as a single replacement.",
      total > lines.length && "Showing the first " + lines.length + " changed lines.",
    ].filter(Boolean).join(" ");
    list.hidden = total === 0;
    const fragment = document.createDocumentFragment();
    for (const { kind, number, text } of lines) {
      const row = document.createElement("div");
      row.className = "diff-row " + kind;
      const marker = document.createElement("span");
      marker.textContent = (kind === "added" ? "+ " : "− ") + number;
      marker.setAttribute("aria-label", kind + " line " + number);
      const code = document.createElement("code");
      code.textContent = text || " ";
      row.append(marker, code);
      fragment.append(row);
    }
    list.replaceChildren(fragment);
  }

  function close() {
    panel.hidden = true;
    button.setAttribute("aria-expanded", "false");
    button.focus();
  }

  button.addEventListener("click", () => {
    if (!panel.hidden) return close();
    panel.hidden = false;
    button.setAttribute("aria-expanded", "true");
    render();
    document.querySelector("#diff-title").focus();
  });
  document.querySelector("#close-diff").addEventListener("click", close);
  return () => {
    if (panel.hidden || scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      if (!panel.hidden) render();
    });
  };
}
