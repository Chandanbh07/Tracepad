function setupRuntimeCatalog(openRuntime, activeLanguage) {
  const launcher = document.querySelector("#runtimes");
  const catalog = document.querySelector("#runtime-catalog");
  const search = document.querySelector("#runtime-search");
  const choices = [...catalog.querySelectorAll("[data-runtime]")];
  const empty = document.querySelector("#runtime-empty");
  const stdinPanel = document.querySelector("#python-input-panel");

  function update() {
    const language = activeLanguage();
    const python = language === "Python";
    const sqlite = language === "SQLite";
    const runnable = python || sqlite || language === "JavaScript";
    stdinPanel.hidden = !python;
    runButton.textContent = runnable ? "Run " + language : "Run";
    runButton.disabled = Boolean(activeRun) || !runnable;
    runButton.dataset.runtime = language.toLowerCase();
    runButton.dataset.unsupported = runnable ? "" : "true";
    runButton.title = runnable ? "Ctrl or Command + Enter" : "Select a runnable file";
    if (!activeRun) runStatus.textContent = runnable ? "Ready" : "Select a runnable file";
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

  return update;
}
