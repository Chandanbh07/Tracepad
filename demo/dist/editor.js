const source = document.querySelector("#source");
const saveStatus = document.querySelector("#save-status");
const cursor = document.querySelector("#cursor");
const storageKey = "tracepad.scratch.js";

const snapshot = readSnapshot(window.location.hash);
if (snapshot?.code !== undefined) {
  source.value = snapshot.code;
  saveStatus.textContent = "Snapshot · temporary edits";
} else {
  try {
    source.value = localStorage.getItem(storageKey) ?? source.value;
  } catch {
    saveStatus.textContent = "Browser storage unavailable";
  }
}

const editor = window.CodeMirror?.fromTextArea(source, {
  mode: "javascript",
  theme: "tracepad",
  lineNumbers: true,
  indentUnit: 2,
  autoCloseBrackets: true,
  inputStyle: "contenteditable",
  screenReaderLabel: "Source code",
  extraKeys: {
    Tab: (instance) => instance.somethingSelected()
      ? instance.indentSelection("add")
      : instance.execCommand("insertSoftTab"),
    "Shift-Tab": "indentLess",
    Escape: (instance) => instance.getInputField().blur(),
  },
});

const readCode = () => editor?.getValue() ?? source.value;

let workspaceOwnsDraft = false;

function saveDraft() {
  if (workspaceOwnsDraft || snapshot?.code !== undefined) return;
  try {
    localStorage.setItem(storageKey, readCode());
    saveStatus.textContent = "Saved on this device";
  } catch {
    saveStatus.textContent = "Draft could not be saved";
  }
}

function showPosition(line, ch) {
  cursor.textContent = "Ln " + (line + 1) + ", Col " + (ch + 1);
}

if (editor) {
  editor.on("change", saveDraft);
  editor.on("cursorActivity", () => {
    const { line, ch } = editor.getCursor();
    showPosition(line, ch);
  });
} else {
  const updatePosition = () => {
    const lines = source.value.slice(0, source.selectionStart).split("\n");
    showPosition(lines.length - 1, lines.at(-1).length);
  };
  source.addEventListener("input", saveDraft);
  source.addEventListener("selectionchange", updatePosition);
}

function downloadTextFile(content, filename) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
document.querySelector("#download").addEventListener("click", (event) => {
  downloadTextFile(readCode(), event.currentTarget.dataset.filename || "scratch.js");
});

setupSnapshotSharing(readCode, snapshot);
if (snapshot?.code !== undefined) {
  const updateComparison = setupComparison(snapshot.code, readCode);
  if (editor) editor.on("change", updateComparison);
  else source.addEventListener("input", updateComparison);
}
