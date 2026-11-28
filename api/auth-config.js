module.exports = function authConfig(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).end();
  }
  const url = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  return response.status(200).json(url && publishableKey?.startsWith("sb_publishable_") ? { url, publishableKey } : null);
};
