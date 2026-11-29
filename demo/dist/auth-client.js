async function readAuthConfig() {
  const response = await fetch("/api/auth-config");
  if (!response.ok) return null;
  const { url, publishableKey } = (await response.json()) ?? {};
  if (!url || !publishableKey) return null;
  return { url, publishableKey };
}

export async function getAuthClient() {
  const config = await readAuthConfig();
  if (!config) return null;
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm");
  return createClient(config.url, config.publishableKey, { auth: { flowType: "pkce" } });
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
