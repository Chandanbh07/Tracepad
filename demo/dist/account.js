import { getAuthClient, getAuthProviders, getClerk, readAuthConfig } from "./auth-client.js";

const status = document.querySelector("#account-status");
const title = document.querySelector("#account-title");
const card = document.querySelector("#account-card");
const accountEmail = document.querySelector("#account-email");
const actions = document.querySelector("#account-actions");
const methods = document.querySelector("#account-methods");
const form = document.querySelector("#account-form");
const emailSubmit = document.querySelector("#email-submit");
const mode = document.querySelector("#account-mode");
const signOut = document.querySelector("#sign-out");
const redirectTo = new URL("/account.html", location.origin).href;
const isAuthCallback = new URLSearchParams(location.search).has("code");
let creating = false;

function showSignedIn(email) {
  document.title = "Account — Tracepad";
  title.textContent = "Your Tracepad account";
  accountEmail.textContent = email || "";
  accountEmail.hidden = !email;
  status.textContent = email ? "" : "You’re signed in.";
  actions.hidden = false;
}

async function initialize() {
  const config = await readAuthConfig();
  if (config?.provider === "clerk") {
    const clerk = await getClerk(config);
    if (clerk.isSignedIn) {
      showSignedIn(clerk.user?.primaryEmailAddress?.emailAddress);
      signOut.addEventListener("click", async () => {
        try { await clerk.signOut({ redirectUrl: "/account.html" }); }
        catch { status.textContent = "Could not sign out. Please try again."; }
      });
      return;
    }
    status.textContent = "";
    const mount = document.createElement("div");
    mount.className = "account-clerk";
    card.classList.add("account-embedded");
    title.hidden = true;
    methods.before(mount);
    const options = {
      routing: "hash",
      forceRedirectUrl: "/editor.html",
      appearance: {
        variables: {
          colorPrimary: "var(--account-primary)",
          colorBackground: "var(--account-surface)",
          colorForeground: "var(--ink)",
          colorMutedForeground: "var(--muted)",
          colorInput: "var(--paper)",
          colorInputForeground: "var(--ink)",
          fontFamily: "system-ui, sans-serif",
          borderRadius: ".55rem",
        },
        elements: {
          cardBox: { border: "1px solid var(--line)", borderRadius: "1rem", boxShadow: "none" },
          card: { boxShadow: "none", padding: "clamp(1.25rem, 5vw, 2rem)" },
          headerTitle: { letterSpacing: "-.035em" },
          footer: { background: "var(--paper)", borderTop: "1px solid var(--line)" },
          socialButtonsBlockButton: { boxShadow: "none", border: "1px solid var(--line)" },
          formFieldInput: { boxShadow: "none", border: "1px solid var(--line)" },
          formButtonPrimary: {
            background: "var(--account-primary)",
            boxShadow: "none",
            fontWeight: 700,
            "&:hover:not(:disabled)": { filter: "brightness(.92)" },
          },
        },
      },
    };
    if (new URLSearchParams(location.search).get("mode") === "signup") {
      clerk.mountSignUp(mount, { ...options, signInUrl: "/account.html" });
    } else {
      clerk.mountSignIn(mount, { ...options, signUpUrl: "/account.html?mode=signup" });
    }
    return;
  }
  const client = config ? await getAuthClient(config) : null;
  if (!client) {
    status.textContent = "Account sign-in is awaiting configuration. You can use the editor as a guest.";
    return;
  }
  client.auth.onAuthStateChange((_event, session) => {
    if (session && isAuthCallback) {
      location.replace("/editor.html");
      return;
    }
    methods.hidden = Boolean(session);
    if (session) {
      showSignedIn(session.user?.email);
      return;
    }
    document.title = "Sign in — Tracepad";
    title.textContent = "Sign in to Tracepad";
    accountEmail.hidden = actions.hidden = true;
    status.textContent = "";
  });
  mode.addEventListener("click", () => {
    creating = !creating;
    emailSubmit.textContent = creating ? "Create account" : "Sign in";
    mode.textContent = creating ? "Use an existing account" : "Create an account";
    form.elements.password.autocomplete = creating ? "new-password" : "current-password";
  });
  for (const button of document.querySelectorAll("[data-provider]")) {
    button.disabled = true;
    button.hidden = true;
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const { error } = await client.auth.signInWithOAuth({
          provider: button.dataset.provider,
          options: {
            redirectTo,
            queryParams: button.dataset.provider === "google" ? { prompt: "select_account" } : undefined,
          },
        });
        if (error) status.textContent = "This sign-in provider is unavailable.";
      } catch {
        status.textContent = "Could not connect to the sign-in service.";
      } finally {
        button.disabled = false;
      }
    });
  }
  getAuthProviders().then((providers) => {
    for (const button of document.querySelectorAll("[data-provider]")) {
      const enabled = providers[button.dataset.provider] === true;
      button.hidden = button.disabled = !enabled;
    }
  }).catch(() => {});
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    emailSubmit.disabled = mode.disabled = true;
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    form.elements.password.value = "";
    try {
      const { data, error } = creating
        ? await client.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } })
        : await client.auth.signInWithPassword({ email, password });
      if (error) status.textContent = error.message;
      else if (!data.session) status.textContent = "Check your email to confirm your account.";
    } catch {
      status.textContent = "Could not connect to the sign-in service.";
    } finally {
      emailSubmit.disabled = mode.disabled = false;
    }
  });
  signOut.addEventListener("click", async () => {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) status.textContent = "Could not sign out. Please try again.";
  });
}

initialize().catch(() => {
  card.classList.remove("account-embedded");
  title.hidden = false;
  status.textContent = "The sign-in service could not load. You can use the editor as a guest.";
});
