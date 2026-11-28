const currentUrl = new URL(location.href);
if (currentUrl.searchParams.has("workspace") || currentUrl.searchParams.has("language") ||
    /^#(?:snapshot|snippet|project)=/.test(currentUrl.hash)) {
  currentUrl.pathname = "/editor.html";
  location.replace(currentUrl);
}

const languages = [
  ["JavaScript", "javascript", "programming", "Browser runner", true],
  ["Python", "python", "programming", "Browser runner", true],
  ["HTML", "html", "web", "Website preview", true, "web"],
  ["CSS", "css", "web", "Stylesheet", true],
  ["SQLite", "sqlite", "databases", "Browser database", true],
  ["Java", "java", "programming", "Hosted runner"],
  ["C", "c", "programming", "Hosted runner"],
  ["C++", "cpp", "programming", "Hosted runner"],
  ["C#", "csharp", "programming", "Hosted runner"],
  ["TypeScript", "typescript", "programming", "Hosted runner"],
  ["Go", "go", "programming", "Hosted runner"],
  ["Rust", "rust", "programming", "Hosted runner"],
  ["Node.js", "nodejs", "web", "Hosted runner"],
  ["PostgreSQL", "postgresql", "databases", "Hosted database"],
];
const privateEditor = "https://tracepad-js-editor.leftfairy32.chatgpt.site/";
const grid = document.querySelector("#language-grid");
const query = document.querySelector("#language-query");
const filters = [...document.querySelectorAll("[data-filter]")];
let category = "all";

function renderLanguages() {
  const search = query.value.trim().toLowerCase();
  const cards = [];
  for (const [label, id, group, description, included, icon = id] of languages) {
    if (category !== "all" && category !== group) continue;
    if (!(label + " " + id + " " + description).toLowerCase().includes(search)) continue;
    const link = document.createElement("a");
    link.className = "language-card";
    link.href = included ? "editor.html?language=" + id : privateEditor;
    const image = document.createElement("img");
    image.alt = "";
    image.src = "logos/" + icon + ".svg";
    const text = document.createElement("span");
    const name = document.createElement("strong");
    const detail = document.createElement("small");
    name.textContent = label;
    detail.textContent = included ? description : "Private workspace";
    text.append(name, detail);
    link.append(image, text);
    cards.push(link);
  }
  grid.replaceChildren(...cards);
  document.querySelector("#language-empty").hidden = cards.length > 0;
}

for (const filter of filters) filter.addEventListener("click", () => {
  category = filter.dataset.filter;
  for (const button of filters) button.setAttribute("aria-pressed", String(button === filter));
  renderLanguages();
});
query.addEventListener("input", renderLanguages);
renderLanguages();

const toggle = document.querySelector("#example-toggle");
const preview = document.querySelector(".code-preview");
toggle.addEventListener("click", () => {
  const fixed = preview.classList.toggle("fixed");
  document.querySelector("#example-token").textContent = fixed ? "tasks" : "task";
  document.querySelector("#example-output").textContent = fixed ? "Ship the demo" : "ReferenceError: task is not defined";
  document.querySelector(".source-location").hidden = fixed;
  toggle.textContent = fixed ? "Reset example" : "Apply fix";
});
