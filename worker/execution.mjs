const endpoint = "https://api.onecompiler.com/v1/run";
const maxRequest = 96 * 1024;
const hostedFiles = Object.freeze({
  python: "main.py",
  java: "Main.java",
  c: "main.c",
  cpp: "main.cpp",
  nodejs: "index.js",
  typescript: "index.ts",
  go: "main.go",
  rust: "main.rs",
  csharp: "Program.cs",
  postgresql: "query.sql",
});

function json(payload, status = 200) {
  return Response.json(payload, { status, headers: { "Cache-Control": "no-store" } });
}

async function readInput(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new TypeError("Missing request body");
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxRequest) {
      await reader.cancel();
      throw new RangeError("Request too large");
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

export async function executionApi(request, env, callProvider = (url, options) => globalThis.fetch(url, options),
  authenticate = (request) => Boolean(request.headers.get("oai-authenticated-user-id"))) {
  const url = new URL(request.url);
  if (!await authenticate(request)) return json({ error: "Sign in to use hosted runtimes." }, 401);
  const apiKey = env.ONECOMPILER_API_KEY?.trim();
  if (url.pathname === "/api/runtimes" && request.method === "GET") {
    return json({ hosted: Boolean(apiKey) });
  }
  if (url.pathname !== "/api/run" || request.method !== "POST") return json({ error: "Unsupported request." }, 405);
  if (request.headers.get("origin") !== url.origin) return json({ error: "Run code from the Tracepad editor." }, 403);
  if (!apiKey) return json({ error: "Hosted compilation has not been configured." }, 503);
  if (!/^[\x21-\x7e]+$/.test(apiKey)) {
    return json({ error: "The stored OneCompiler key contains unsupported characters. Copy the raw key again." }, 503);
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return json({ error: "Expected a JSON request." }, 415);
  }

  let input;
  try {
    input = await readInput(request);
  } catch (error) {
    return json({ error: "The run request is too large or invalid." }, error instanceof RangeError ? 413 : 400);
  }
  if (typeof input?.language !== "string" || !Object.hasOwn(hostedFiles, input.language) || typeof input.code !== "string" ||
      input.code.length > 24000 || typeof input.stdin !== "string" || input.stdin.length > 8000) {
    return json({ error: "Choose a supported hosted language. Runs accept up to 24,000 code characters and 8,000 input characters." }, 400);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  let stage = "fetch";
  try {
    const response = await callProvider(endpoint, {
      method: "POST",
      redirect: "manual",
      headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
      body: JSON.stringify({
        language: input.language,
        stdin: input.stdin,
        files: [{ name: hostedFiles[input.language], content: input.code }],
      }),
      signal: controller.signal,
    });
    if (!response.ok) return json({ error: "The execution provider rejected this run. Check the runner configuration or quota." }, 502);
    stage = "response";
    const result = await response.json();
    if (!result || typeof result.status !== "string") return json({ error: "The execution provider returned an invalid result." }, 502);
    if (result.error || result.status !== "success") {
      const code = typeof result.error === "string" ? /^E\d{3}\b/.exec(result.error)?.[0] : undefined;
      const messages = {
        E001: "OneCompiler timed out.",
        E002: "OneCompiler API quota exceeded. Check available credits.",
        E003: "OneCompiler rejected the saved API key.",
        E004: "OneCompiler did not receive an API key.",
        E005: "OneCompiler rejected the length of standard input.",
        E006: "OneCompiler does not support this runtime.",
      };
      const message = messages[code] ?? "OneCompiler rejected the run without a recognized error code.";
      return json({ error: message }, 502);
    }
    const output = (value) => typeof value === "string" ? value.slice(0, 16000) : "";
    return json({
      status: result.status,
      stdout: output(result.stdout),
      stderr: output(result.stderr),
      exception: output(result.exception),
      executionTime: Number.isFinite(result.executionTime) ? result.executionTime : null,
    });
  } catch (error) {
    const category = /illegal invocation/i.test(error.message) ? "fetch receiver" :
      error.name === "TimeoutError" || error.name === "AbortError" ? "timeout" :
      error instanceof SyntaxError ? "response format" : "transport";
    console.error("Hosted compiler request failed:", stage, category);
    return json({ error: "The execution provider is unavailable or timed out." }, 502);
  } finally {
    clearTimeout(timer);
  }
}
