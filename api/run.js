const { getAuthConfig } = require("../worker/auth-config.cjs");

module.exports = async function run(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") return response.status(405).end();
  const origin = request.headers.origin;
  const expected = "https://" + request.headers.host;
  if (origin !== expected) return response.status(403).json({ error: "Run code from the Tracepad editor." });

  const headers = {
    origin,
    "content-type": request.headers["content-type"] || "",
    authorization: request.headers.authorization || "",
  };
  const body = typeof request.body === "string" ? request.body : JSON.stringify(request.body);
  const { executionApi } = await import("../worker/execution.mjs");
  const result = await executionApi(new Request(expected + "/api/run", { method: "POST", headers, body }),
    process.env, undefined, authenticate);
  return response.status(result.status).json(await result.json());
};

async function authenticate(request) {
  const authorization = request.headers.get("authorization");
  const config = getAuthConfig();
  if (!config || !authorization?.startsWith("Bearer ")) return false;
  try {
    if (config.provider === "clerk") {
      const { createClerkClient } = await import("@clerk/backend");
      const client = createClerkClient({
        publishableKey: config.publishableKey,
        secretKey: process.env.CLERK_SECRET_KEY.trim(),
      });
      const state = await client.authenticateRequest(request, {
        acceptsToken: "session_token",
        authorizedParties: [new URL(request.url).origin],
      });
      return state.isAuthenticated && Boolean(state.toAuth().userId);
    }
    const endpoint = new URL("/auth/v1/user", config.url);
    if (endpoint.protocol !== "https:") return false;
    const user = await fetch(endpoint, {
      headers: { authorization, apikey: config.publishableKey },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    return user.ok && typeof (await user.json()).id === "string";
  } catch {
    return false;
  }
}
