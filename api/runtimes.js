const { getAuthConfig } = require("../worker/auth-config.cjs");

module.exports = function runtimes(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "GET") return response.status(405).end();
  const configured = Boolean(process.env.ONECOMPILER_API_KEY?.trim() && getAuthConfig());
  return response.status(200).json({ hosted: configured });
};
