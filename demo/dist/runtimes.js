const hostedRuntimes = {
  nodejs: { label: "Node.js", base: "main", extension: ".node.js", mode: "javascript", badge: "NODE",
    starter: 'const os = require("node:os");\nconsole.log("Hello from Tracepad");\nconsole.log(os.platform());\n' },
  typescript: { label: "TypeScript", base: "main", extension: ".ts", mode: "application/typescript", badge: "TS",
    starter: 'const message: string = "Hello from Tracepad";\nconsole.log(message);\n' },
  go: { label: "Go", base: "main", extension: ".go", mode: "text/x-go", badge: "GO",
    starter: 'package main\n\nimport "fmt"\n\nfunc main() {\n  fmt.Println("Hello from Tracepad")\n}\n' },
  rust: { label: "Rust", base: "main", extension: ".rs", mode: "text/x-rustsrc", badge: "RS",
    starter: 'fn main() {\n    println!("Hello from Tracepad");\n}\n' },
  csharp: { label: "C#", base: "Program", extension: ".cs", mode: "text/x-csharp", badge: "C#",
    starter: 'using System;\n\nclass Program {\n  static void Main() {\n    Console.WriteLine("Hello from Tracepad");\n  }\n}\n' },
  postgresql: { label: "PostgreSQL", base: "query", extension: ".pgsql", mode: "text/x-pgsql", badge: "PG",
    starter: "SELECT 'Hello from Tracepad' AS message;\n" },
  java: { label: "Java", base: "Main", extension: ".java", starter: 'class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello from Tracepad");\n  }\n}\n' },
  c: { label: "C", base: "main", extension: ".c", starter: '#include <stdio.h>\n\nint main(void) {\n  puts("Hello from Tracepad");\n  return 0;\n}\n' },
  cpp: { label: "C++", base: "main", extension: ".cpp", starter: '#include <iostream>\n\nint main() {\n  std::cout << "Hello from Tracepad\\n";\n}\n' },
};

function setupRuntimeCatalog(openRuntime, activeLanguage) {
  const launcher = document.querySelector("#runtimes");
  const catalog = document.querySelector("#runtime-catalog");
  const search = document.querySelector("#runtime-search");
  const choices = [...catalog.querySelectorAll("[data-runtime]")];
  const groups = [...catalog.querySelectorAll(".runtime-group")];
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
      choice.querySelector("small").textContent = hostedReady ? "Hosted runner" : "Runs in private workspace";
    }
    if (Object.values(hostedRuntimes).some((runtime) => runtime.label === activeLanguage())) update();
  }

  function update() {
    const language = activeLanguage();
    const current = language;
    launcher.querySelector("span").textContent = current;
    for (const choice of choices) {
      const label = choice.querySelector("span").textContent;
      if (label === current) choice.setAttribute("aria-current", "true");
      else choice.removeAttribute("aria-current");
    }
    const python = language === "Python";
    const sqlite = language === "SQLite";
    const hosted = Object.entries(hostedRuntimes).find(([, runtime]) => runtime.label === language)?.[0];
    const runnable = hosted ? hostedReady : python || sqlite || language === "JavaScript";
    stdinPanel.hidden = !python && !hosted;
    input.placeholder = "Input for programs that read stdin";
    note.textContent = python ? "The first run downloads Python. Code and input execute in this browser."
      : hostedReady ? "Running sends the active file and standard input to OneCompiler." : "";
    if (hosted && !hostedReady) {
      const link = document.createElement("a");
      link.href = "https://tracepad-js-editor.leftfairy32.chatgpt.site/";
      link.textContent = "Open the private workspace";
      note.append("This runtime needs hosted execution. ", link, " to run it.");
    }
    runButton.textContent = "Run";
    runButton.disabled = Boolean(activeRun) || !runnable;
    runButton.dataset.runtime = hosted ?? language.toLowerCase();
    runButton.dataset.hosted = hosted ?? "";
    runButton.dataset.unsupported = runnable ? "" : "true";
    runButton.title = runnable ? "Ctrl or Command + Enter" : "Select a runnable file";
    if (!activeRun) runStatus.textContent = runnable ? "Ready" : hosted ? "Private runner only" : "Select a runnable file";
  }

  refreshHostedStatus();
  launcher.hidden = false;
  launcher.addEventListener("click", () => {
    search.value = "";
    filterChoices();
    catalog.showModal();
    search.focus();
  });

  function filterChoices() {
    const query = search.value.trim().toLowerCase();
    for (const choice of choices) choice.hidden = !choice.dataset.search.includes(query);
    for (const group of groups) group.hidden = !group.querySelector("[data-runtime]:not([hidden])");
    empty.hidden = choices.some((choice) => !choice.hidden);
  }
  search.addEventListener("input", filterChoices);

  for (const choice of choices) {
    choice.addEventListener("click", () => {
      catalog.close();
      openRuntime(choice.dataset.runtime);
    });
  }

  return update;
}
