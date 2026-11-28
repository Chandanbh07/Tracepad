const runButton = document.querySelector("#run");
const runStatus = document.querySelector("#run-status");
const output = document.querySelector("#output");
const timeLimit = 3000;
let activeRun;

function appendOutput(text, kind) {
  const line = document.createElement("p");
  line.textContent = text;
  if (kind === "error" || kind === "warn") line.className = kind;
  output.append(line);
  output.scrollTop = output.scrollHeight;
}

function runCode() {
  if (activeRun || runButton.dataset.unsupported) return;

  const code = readCode();
  const python = runButton.dataset.runtime === "python";
  const stdin = python ? document.querySelector("#python-input").value : "";
  const frame = document.createElement("iframe");
  const channel = new MessageChannel();
  frame.hidden = true;
  frame.title = python ? "Python sandbox" : "JavaScript sandbox";
  frame.setAttribute("sandbox", "allow-scripts");
  if (python) frame.srcdoc = pythonSandboxDocument;
  else frame.src = "sandbox.html";
  output.replaceChildren();
  runButton.disabled = true;
  runStatus.textContent = python ? "Loading Python" : "Running";
  activeRun = frame;
  let messages = 0;
  let timer;

  function finish(status, message) {
    if (activeRun !== frame) return;
    clearTimeout(timer);
    channel.port1.close();
    frame.remove();
    activeRun = null;
    runButton.disabled = Boolean(runButton.dataset.unsupported);
    runStatus.textContent = status;
    if (message) appendOutput(message, status === "Finished" ? "" : "error");
  }

  function transferCode() {
    frame.contentWindow.postMessage({ type: "run", code, stdin }, "*", [channel.port2]);
  }

  channel.port1.onmessage = ({ data }) => {
    if (data?.type === "ready") {
      runStatus.textContent = "Running";
      clearTimeout(timer);
      timer = setTimeout(() => finish("Timed out", "Execution stopped after 3 seconds."), timeLimit);
      return;
    }
    if (data?.type === "done") {
      finish("Finished", messages === 0 ? "Finished with no console output." : "");
      return;
    }
    if (data?.type === "failed") {
      finish("Failed", typeof data.text === "string" ? data.text.slice(0, 4000) : "Execution failed.");
      return;
    }
    if (data?.type !== "log" || typeof data.text !== "string") return;
    messages += 1;
    if (messages <= 100) appendOutput(data.text.slice(0, 4000), data.kind);
    if (messages === 101) appendOutput("Additional output hidden.", "warn");
  };

  frame.addEventListener("load", transferCode, { once: true });
  const startupError = python
    ? "Python did not load. Check your connection and try again."
    : "The JavaScript sandbox did not start.";
  timer = setTimeout(() => finish("Unavailable", startupError), python ? 35000 : 8000);
  document.body.append(frame);
}

runButton.addEventListener("click", runCode);
window.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.isComposing) return;
  event.preventDefault();
  runCode();
});
