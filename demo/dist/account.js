import { getAuthClient, getAuthProviders, getClerk, readAuthConfig } from "./auth-client.js";

const status = document.querySelector("#account-status");
const title = document.querySelector("#account-title");
const methods = document.querySelector("#account-methods");
const form = document.querySelector("#account-form");
const emailSubmit = document.querySelector("#email-submit");
const mode = document.querySelector("#account-mode");
const signOut = document.querySelector("#sign-out");
const redirectTo = new URL("/account.html", location.origin).href;
const isAuthCallback = new URLSearchParams(location.search).has("code");
let creating = false;

async function initialize() {
  const config = await readAuthConfig();
  if (config?.provider === "clerk") {
    const clerk = await getClerk(config);
    if (clerk.isSignedIn) {
      title.textContent = "Your Tracepad account";
      status.textContent = "You’re signed in.";
      signOut.hidden = false;
      signOut.addEventListener("click", async () => {
        try { await clerk.signOut({ redirectUrl: "/account.html" }); }
        catch { status.textContent = "Could not sign out. Please try again."; }
      });
      return;
    }
    status.textContent = "";
    const mount = document.createElement("div");
    methods.before(mount);
    const options = { routing: "hash", forceRedirectUrl: "/editor.html" };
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
    title.textContent = session ? "Your Tracepad account" : "Sign in to Tracepad";
    methods.hidden = Boolean(session);
    signOut.hidden = !session;
    status.textContent = session ? "You’re signed in." : "";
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
  status.textContent = "The sign-in service could not load. You can use the editor as a guest.";
});
