const hostedRuntimes = {
  java: { label: "Java", base: "Main", extension: ".java", starter: 'class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello from Tracepad");\n  }\n}\n' },
  c: { label: "C", base: "main", extension: ".c", starter: '#include <stdio.h>\n\nint main(void) {\n  puts("Hello from Tracepad");\n  return 0;\n}\n' },
  cpp: { label: "C++", base: "main", extension: ".cpp", starter: '#include <iostream>\n\nint main() {\n  std::cout << "Hello from Tracepad\\n";\n}\n' },
};

function setupRuntimeCatalog(openRuntime, activeLanguage) {
  const launcher = document.querySelector("#runtimes");
  const catalog = document.querySelector("#runtime-catalog");
  const search = document.querySelector("#runtime-search");
  const choices = [...catalog.querySelectorAll("[data-runtime]")];
  const empty = document.querySelector("#runtime-empty");
  const stdinPanel = document.querySelector("#python-input-panel");

  const note = document.querySelector("#python-note");
  const input = document.querySelector("#python-input");
  let hostedReady = false;

  async function refreshHostedStatus() {
    try {
      const response = await fetch("/api/runtimes", { signal: AbortSignal.timeout(5000) });
      hostedReady = response.ok && (await response.json()).hosted === true;
    } catch {
      hostedReady = false;
    }
    for (const choice of choices.filter((item) => item.hasAttribute("data-hosted"))) {
      choice.querySelector("small").textContent = hostedReady ? "Hosted compiler" : "Setup required";
    }
    if (Object.values(hostedRuntimes).some((runtime) => runtime.label === activeLanguage())) update();
  }

  function update() {
    const language = activeLanguage();
    const python = language === "Python";
    const sqlite = language === "SQLite";
    const hosted = Object.entries(hostedRuntimes).find(([, runtime]) => runtime.label === language)?.[0];
    const runnable = hosted ? hostedReady : python || sqlite || language === "JavaScript";
    stdinPanel.hidden = !python && !hosted;
    input.placeholder = "Input for programs that read stdin";
    note.textContent = python ? "The first run downloads Python. Code and input execute in this browser."
      : hostedReady ? "Running sends the active file and standard input to OneCompiler."
      : "Hosted compilation needs a OneCompiler key in Tracepad’s server settings.";
    runButton.textContent = runnable || hosted ? "Run " + language : "Run";
    runButton.disabled = Boolean(activeRun) || !runnable;
    runButton.dataset.runtime = hosted ?? language.toLowerCase();
    runButton.dataset.hosted = hosted ?? "";
    runButton.dataset.unsupported = runnable ? "" : "true";
    runButton.title = runnable ? "Ctrl or Command + Enter" : "Select a runnable file";
    if (!activeRun) runStatus.textContent = runnable ? "Ready" : hosted ? "Hosted setup required" : "Select a runnable file";
  }

  refreshHostedStatus();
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

  return update;
}
