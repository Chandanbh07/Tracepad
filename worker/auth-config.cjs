function getAuthConfig(env = process.env) {
  if (env.AUTH_PROVIDER === "clerk") {
    const publishableKey = env.CLERK_PUBLISHABLE_KEY?.trim();
    const secretKey = env.CLERK_SECRET_KEY?.trim();
    return /^(pk_live_|pk_test_)/.test(publishableKey ?? "") &&
      secretKey?.startsWith(publishableKey.startsWith("pk_live_") ? "sk_live_" : "sk_test_")
      ? { provider: "clerk", publishableKey }
      : null;
  }
  const url = env.SUPABASE_URL;
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY;
  return url && publishableKey?.startsWith("sb_publishable_") ? { provider: "supabase", url, publishableKey } : null;
}

module.exports = { getAuthConfig };
