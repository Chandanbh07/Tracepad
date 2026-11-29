export async function readAuthConfig() {
  const response = await fetch("/api/auth-config");
  if (!response.ok) return null;
  const { provider, url, publishableKey } = (await response.json()) ?? {};
  if (!publishableKey || (provider !== "clerk" && !url)) return null;
  return { provider: provider ?? "supabase", url, publishableKey };
}

export async function getAuthClient(config = null) {
  config ??= await readAuthConfig();
  if (!config || config.provider === "clerk") return null;
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm");
  return createClient(config.url, config.publishableKey, { auth: { flowType: "pkce" } });
}

let clerkPromise;
function loadScript(url, publishableKey) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.crossOrigin = "anonymous";
    script.src = url;
    if (publishableKey) script.dataset.clerkPublishableKey = publishableKey;
    script.onload = resolve;
    script.onerror = () => reject(new Error("Clerk could not load."));
    document.head.append(script);
  });
}

export function getClerk(config) {
  clerkPromise ??= (async () => {
    const decoded = atob(config.publishableKey.split("_")[2]);
    const domain = decoded.slice(0, -1);
    if (!decoded.endsWith("$") || !/^[a-z0-9.-]+$/i.test(domain)) throw new Error("Invalid Clerk publishable key.");
    const origin = "https://" + domain;
    await Promise.all([
      loadScript(origin + "/npm/@clerk/ui@1/dist/ui.browser.js"),
      loadScript(origin + "/npm/@clerk/clerk-js@6/dist/clerk.browser.js", config.publishableKey),
    ]);
    const clerk = window.Clerk;
    await clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor } });
    return clerk;
  })().catch((error) => {
    clerkPromise = undefined;
    throw error;
  });
  return clerkPromise;
}

export async function getSessionToken() {
  const config = await readAuthConfig();
  if (!config) return null;
  if (config.provider === "clerk") return (await getClerk(config)).session?.getToken();
  const client = await getAuthClient(config);
  return (await client.auth.getSession()).data.session?.access_token;
}

export async function getAuthProviders() {
  const config = await readAuthConfig();
  if (!config) return {};
  const response = await fetch(new URL("/auth/v1/settings", config.url), {
    headers: { apikey: config.publishableKey },
    signal: AbortSignal.timeout(5000),
  });
  return response.ok ? (await response.json()).external ?? {} : {};
}
