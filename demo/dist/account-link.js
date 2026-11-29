import { getAuthClient, getClerk, readAuthConfig } from "./auth-client.js";

const link = document.querySelector("#account-link");
readAuthConfig().then(async (config) => {
  if (!config) return;
  if (config.provider === "clerk") {
    const clerk = await getClerk(config);
    link.textContent = clerk.session ? "Account" : "Sign in";
    clerk.addListener(({ session }) => { link.textContent = session ? "Account" : "Sign in"; });
    return;
  }
  const client = await getAuthClient(config);
  client?.auth.onAuthStateChange((_event, session) => {
    link.textContent = session ? "Account" : "Sign in";
  });
}).catch(() => {});
