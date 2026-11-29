const { getAuthConfig } = require("../worker/auth-config.cjs");

module.exports = function authConfig(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).end();
  }
  return response.status(200).json(getAuthConfig());
};
