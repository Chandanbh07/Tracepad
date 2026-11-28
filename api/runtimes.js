module.exports = function runtimes(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "GET") return response.status(405).end();
  const configured = Boolean(process.env.ONECOMPILER_API_KEY?.trim() && process.env.SUPABASE_URL &&
    process.env.SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_"));
  return response.status(200).json({ hosted: configured });
};
