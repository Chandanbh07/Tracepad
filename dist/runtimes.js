const pythonInput = document.querySelector("#python-input");
let updateRunControl = () => {};

function setupRuntimeCatalog(openRuntime, activeLanguage) {
  const launcher = document.querySelector("#runtimes");
  const catalog = document.querySelector("#runtime-catalog");
  const search = document.querySelector("#runtime-search");
  const choices = [...catalog.querySelectorAll("[data-runtime]")];
  const empty = document.querySelector("#runtime-empty");
  const stdinPanel = document.querySelector("#python-input-panel");
  const note = document.querySelector("#python-note");
  const availability = document.querySelector("#python-availability");
  let pythonReady = false;
  let checking = true;

  function update() {
    const language = activeLanguage();
    const python = language === "Python";
    const runnable = python ? pythonReady : language === "JavaScript";
    const description = checking ? "Checking hosted Python…" : "Hosted Python setup required";
    stdinPanel.hidden = !python;
    note.textContent = pythonReady ? "Running sends this file and its input to OneCompiler." : description;
    availability.textContent = pythonReady ? "Hosted runner" : description;
    runButton.textContent = python ? "Run Python" : "Run JavaScript";
    runButton.disabled = Boolean(activeRun) || !runnable;
    runButton.dataset.runtime = python ? "python" : "javascript";
    runButton.dataset.unsupported = runnable ? "" : "true";
    runButton.title = runnable ? "Ctrl or Command + Enter" : python ? description : "Select a runnable file";
    if (!activeRun) runStatus.textContent = runnable ? "Ready" : python ? description : "Select a runnable file";
  }

  launcher.hidden = false;
  launcher.addEventListener("click", () => {
    search.value = "";
    choices.forEach((choice) => { choice.hidden = false; });
    empty.hidden = true;
    catalog.showModal();
    search.focus();
  });

  search.addEventListener("input", () => {
    const query = search.value.trim().toLowerCase();
    for (const choice of choices) choice.hidden = !choice.dataset.search.includes(query);
    empty.hidden = choices.some((choice) => !choice.hidden);
  });

  for (const choice of choices) {
    choice.addEventListener("click", () => {
      catalog.close();
      openRuntime(choice.dataset.runtime);
    });
  }

  async function checkAvailability() {
    try {
      const response = await fetch("/api/runtimes", { signal: AbortSignal.timeout(5000) });
      if (response.ok) pythonReady = (await response.json()).python === true;
    } catch {
      pythonReady = false;
    } finally {
      checking = false;
      update();
    }
  }

  updateRunControl = update;
  checkAvailability();
  return update;
}

async function runHostedPython(code) {
  const stdin = pythonInput.value;
  activeRun = {};
  runButton.disabled = true;
  runStatus.textContent = "Running Python";
  output.replaceChildren();
  let status = "Failed";
  try {
    const response = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: "python", code, stdin }),
      signal: AbortSignal.timeout(20000),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Python could not start.");
    if (result.stdout) appendOutput(result.stdout);
    if (result.stderr) appendOutput(result.stderr, "error");
    if (result.exception && result.exception !== result.stderr) appendOutput(result.exception, "error");
    status = result.status === "success" && !result.exception ? "Finished" : "Failed";
    if (!output.childElementCount) appendOutput(status === "Finished" ? "Finished with no output." : "Python execution failed.", status === "Failed" ? "error" : "");
  } catch (error) {
    appendOutput(error.name === "TimeoutError" ? "The hosted runner did not respond in time." : error.message, "error");
  } finally {
    activeRun = null;
    updateRunControl();
    runStatus.textContent = status;
  }
}
