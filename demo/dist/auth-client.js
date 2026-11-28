export async function getAuthClient() {
  const response = await fetch("/api/auth-config");
  if (!response.ok) return null;
  const { url, publishableKey } = (await response.json()) ?? {};
  if (!url || !publishableKey) return null;
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm");
  return createClient(url, publishableKey, { auth: { flowType: "pkce" } });
}
