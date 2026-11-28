const runButton = document.querySelector("#run");
const runStatus = document.querySelector("#run-status");
const output = document.querySelector("#output");
const timeLimit = 3000;
let activeRun;
let stopActiveRun;
const stopRunButton = document.querySelector("#stop-run");
const runFeedback = document.querySelector("#run-feedback");

function showRunStatus(status) {
  runStatus.textContent = status;
  runFeedback.textContent = status + " · View console";
  runFeedback.hidden = false;
}

function appendOutput(text, kind, location) {
  const line = document.createElement("p");
  line.textContent = text;
  if (kind === "error" || kind === "warn") line.className = kind;
  if (location?.path && Number.isInteger(location.line) && location.line > 0) {
    const jump = document.createElement("button");
    jump.type = "button";
    jump.textContent = location.path + ":" + location.line;
    jump.addEventListener("click", () => output.dispatchEvent(new CustomEvent("tracepad:jump", { detail: location })));
    line.append(" ", jump);
  }
  output.append(line);
  output.scrollTop = output.scrollHeight;
}

function runCode() {
  if (activeRun || runButton.dataset.unsupported) return;

  const code = readCode();
  const path = document.querySelector("#share").dataset.path;
  if (runButton.dataset.handoff) {
    output.replaceChildren();
    try {
      const bytes = zipProject(new Map([[path, code]]));
      if (bytes.length > 11000) throw new Error("This file is too large to transfer by link. Download it and open it in the private workspace.");
      const link = document.createElement("a");
      link.href = "https://tracepad-js-editor.leftfairy32.chatgpt.site/#project=" + btoa(String.fromCharCode(...bytes));
      link.textContent = "Open code in the private runner";
      output.append(link);
      appendOutput("Choose Open workspace copy, then Run. Enter standard input there if your program needs it.");
      showRunStatus("Ready for private runner");
    } catch (error) {
      appendOutput(error.message, "error");
      showRunStatus("Could not prepare run");
    }
    return;
  }
  if (runButton.dataset.hosted) return runHostedCode(runButton.dataset.hosted, code);
  const runtime = runButton.dataset.runtime;
  const python = runtime === "python";
  const sqlite = runtime === "sqlite";
  const runtimeName = python ? "Python" : sqlite ? "SQLite" : "JavaScript";
  const loadsRuntime = python || sqlite;
  const stdin = python ? document.querySelector("#python-input").value : "";
  const frame = document.createElement("iframe");
  const channel = new MessageChannel();
  frame.hidden = true;
  frame.title = runtimeName + " sandbox";
  frame.setAttribute("sandbox", "allow-scripts");
  if (python) frame.srcdoc = pythonSandboxDocument;
  else if (sqlite) frame.srcdoc = sqliteSandboxDocument;
  else frame.src = "sandbox.html?v=debug-1";
  output.replaceChildren();
  runButton.disabled = true;
  showRunStatus(loadsRuntime ? "Loading " + runtimeName : "Running");
  stopRunButton.hidden = false;
  stopActiveRun = () => finish("Stopped", "Run cancelled.");
  activeRun = frame;
  let messages = 0;
  let timer;

  function finish(status, message, location) {
    if (activeRun !== frame) return;
    clearTimeout(timer);
    channel.port1.close();
    frame.remove();
    activeRun = null;
    runButton.disabled = Boolean(runButton.dataset.unsupported);
    stopRunButton.hidden = true;
    stopActiveRun = null;
    showRunStatus(status);
    if (message) appendOutput(message, status === "Finished" ? "" : "error", location);
  }

  function transferCode() {
    frame.contentWindow.postMessage({ type: "run", code, stdin }, "*", [channel.port2]);
  }

  channel.port1.onmessage = ({ data }) => {
    if (data?.type === "ready") {
      showRunStatus("Running");
      clearTimeout(timer);
      timer = setTimeout(() => finish("Timed out", "Execution stopped after 3 seconds."), timeLimit);
      return;
    }
    if (data?.type === "done") {
      finish("Finished", messages === 0 ? "Finished with no console output." : "");
      return;
    }
    if (data?.type === "failed") {
      finish("Failed", typeof data.text === "string" ? data.text.slice(0, 4000) : "Execution failed.",
        python || sqlite ? undefined : { path, line: data.line, column: data.column });
      return;
    }
    if (data?.type !== "log" || typeof data.text !== "string") return;
    messages += 1;
    if (messages <= 100) appendOutput(data.text.slice(0, 4000), data.kind);
    if (messages === 101) appendOutput("Additional output hidden.", "warn");
  };

  frame.addEventListener("load", transferCode, { once: true });
  const startupError = loadsRuntime
    ? runtimeName + " did not load. Check your connection and try again."
    : "The JavaScript sandbox did not start.";
  timer = setTimeout(() => finish("Unavailable", startupError), loadsRuntime ? 35000 : 8000);
  document.body.append(frame);
}

runButton.addEventListener("click", runCode);
stopRunButton.addEventListener("click", () => {
  stopActiveRun?.();
  runButton.focus();
});
runFeedback.addEventListener("click", (event) => {
  event.preventDefault();
  document.querySelector("#console-title").focus();
});
window.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.isComposing) return;
  event.preventDefault();
  runCode();
});

async function runHostedCode(language, code) {
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]);
  const run = {};
  activeRun = run;
  runButton.disabled = true;
  stopRunButton.hidden = false;
  stopActiveRun = () => {
    controller.abort();
    finish("Stopped", "Run cancelled in Tracepad.");
  };
  output.replaceChildren();
  showRunStatus("Running on server");

  function finish(status, message) {
    if (activeRun !== run) return;
    activeRun = null;
    stopActiveRun = null;
    stopRunButton.hidden = true;
    runButton.disabled = Boolean(runButton.dataset.unsupported);
    showRunStatus(status);
    if (message) appendOutput(message, status === "Finished" ? "" : "error");
  }

  try {
    const { getAuthClient } = await import("./auth-client.js");
    const auth = await getAuthClient();
    const session = (await auth?.auth.getSession())?.data.session;
    if (!session) return finish("Sign in required", "Sign in to Tracepad to use the hosted compiler.");
    const response = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
      body: JSON.stringify({ language, code, stdin: document.querySelector("#python-input").value }),
      signal,
    });
    const result = await response.json();
    if (activeRun !== run) return;
    if (!response.ok) return finish("Failed", result.error || "Hosted execution failed.");
    if (result.stdout) appendOutput(result.stdout);
    if (result.stderr) appendOutput(result.stderr, "error");
    if (result.exception && result.exception !== result.stderr) appendOutput(result.exception, "error");
    finish(result.exception || result.stderr ? "Check output" : "Finished",
      !result.stdout && !result.stderr && !result.exception ? "Finished with no console output." : "");
  } catch (error) {
    finish(error.name === "TimeoutError" ? "Timed out" : "Failed", "The hosted runner did not respond.");
  }
}
