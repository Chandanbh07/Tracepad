import { getAuthClient } from "./auth-client.js";

const link = document.querySelector("#account-link");
getAuthClient().then((client) => {
  client?.auth.onAuthStateChange((_event, session) => {
    link.textContent = session ? "Account" : "Sign in";
  });
}).catch(() => {});
