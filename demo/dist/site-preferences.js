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

const siteAccount = document.querySelector("#account-link");
const accountsOrigin = "https://tracepad-debug-demo.leftfairy32.chatgpt.site";
const returnParams = new URLSearchParams({ return_to: location.pathname + location.search });
siteAccount.href = accountsOrigin + "/signin-with-chatgpt?" + returnParams;
if (location.origin === accountsOrigin) {
  fetch("/api/account", { cache: "no-store" })
    .then((response) => response.ok ? response.json() : null)
    .then((account) => {
      if (!account?.signedIn) return;
      siteAccount.textContent = "Sign out";
      siteAccount.href = "/signout-with-chatgpt?" + returnParams;
    }).catch(() => {});
}
