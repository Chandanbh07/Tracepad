function startSandboxFrame(runtimeWorker) {
window.addEventListener("message", (event) => {
  if (event.source !== window.parent || event.data?.type !== "run" ||
      typeof event.data.code !== "string" || !event.ports[0]) return;

  const port = event.ports[0];
  const url = URL.createObjectURL(new Blob(["(" + runtimeWorker.toString() + ")()"], { type: "text/javascript" }));
  let worker;
  try {
    worker = new Worker(url);
    worker.addEventListener("message", ({ data }) => {
      URL.revokeObjectURL(url);
      port.postMessage(data);
      if (data.type === "done" || data.type === "failed" || data.type === "needs-input") worker.terminate();
    });
    worker.addEventListener("error", (event) => {
      event.preventDefault();
      URL.revokeObjectURL(url);
      port.postMessage({ type: "failed", text: "The runtime worker could not start." });
      worker.terminate();
    });
    window.addEventListener("pagehide", () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    }, { once: true });
    worker.postMessage({ code: event.data.code, stdin: event.data.stdin });
  } catch {
    port.postMessage({ type: "failed", text: "This browser could not start the runtime sandbox." });
    worker?.terminate();
    URL.revokeObjectURL(url);
  }
}, { once: true });
}

function browserRuntimeDocument(worker, assets) {
  const policy = "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' " + assets +
    "; worker-src blob:; connect-src " + assets + "; base-uri 'none'; form-action 'none'";
  return '<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer">' +
    '<meta http-equiv="Content-Security-Policy" content="' + policy + '">' +
    "<script>(" + startSandboxFrame.toString() + ")(" + worker.toString() + ");</script>";
}

const pythonRuntimeSources = [
  "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/",
  "https://unpkg.com/pyodide@0.27.7/",
];

async function pythonWorker() {
  const send = self.postMessage.bind(self);
  Object.defineProperty(self, "postMessage", { value: undefined });
  const runtimeUrl = self.tracepadRuntimeUrl;
  self.addEventListener("message", async ({ data }) => {
    let python;
    try {
      importScripts(runtimeUrl + "pyodide.js");
      python = await loadPyodide({ indexURL: runtimeUrl });
    } catch {
      send({ type: "failed", startup: true, text: "Python could not load. Check your connection and try again." });
      return;
    }
    const lines = data.stdin ? data.stdin.split(/\r\n|\r|\n/) : [];
    if (lines.at(-1) === "") lines.pop();
    let nextLine = 0;
    let reachedEof = false;
    let count = 0;
    const log = (kind) => (text) => {
      if (++count <= 101) send({ type: "log", kind, text: text.slice(0, 4000) });
    };
    python.setStdin({ stdin: () => {
      if (nextLine < lines.length) return lines[nextLine++];
      reachedEof = true;
      return null;
    } });
    python.setStdout({ batched: log("log") });
    python.setStderr({ batched: log("error") });
    send({ type: "ready" });
    try {
      await python.runPythonAsync(data.code);
      send({ type: "done" });
    } catch (error) {
      const message = String(error);
      if (reachedEof && /\nEOFError: EOF when reading a line\s*$/.test(message)) {
        send({ type: "needs-input" });
      } else {
        send({ type: "failed", text: message.slice(0, 4000) });
      }
    }
  }, { once: true });
}
const pythonSandboxDocuments = pythonRuntimeSources.map((url) =>
  browserRuntimeDocument(
    `function () {
      self.tracepadRuntimeUrl = ${JSON.stringify(url)};
      (${pythonWorker.toString()})();
    }`,
    url,
  ));
