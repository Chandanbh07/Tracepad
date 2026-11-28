const siteTheme = document.querySelector("#theme-toggle");
function applySiteTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const label = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  siteTheme.setAttribute("aria-label", label);
  siteTheme.title = label;
  if (siteTheme.hasAttribute("data-text-icon")) siteTheme.textContent = theme === "dark" ? "☀" : "☾";
}

let initialTheme = "light";
try {
  if (localStorage.getItem("tracepad.theme") === "dark") initialTheme = "dark";
} catch {}
applySiteTheme(initialTheme);
siteTheme.addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applySiteTheme(theme);
  try { localStorage.setItem("tracepad.theme", theme); } catch {}
});
