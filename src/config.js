const REQUIRED = [
  'BASE_URL',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
  'SESSION_SECRET',
  'ALLOWED_DOMAIN',
];

function loadConfig(env = process.env) {
  // Name the missing keys only; never print values.
  const missing = REQUIRED.filter((key) => !env[key]?.trim());
  if (missing.length) throw new Error(`Missing in .env: ${missing.join(', ')}`);

  const base = new URL(env.BASE_URL);
  const basePath = base.pathname.replace(/\/+$/, '');
  const expected = `${base.origin}${basePath}/auth/google/callback`;
  if (env.GOOGLE_REDIRECT_URI !== expected) {
    throw new Error(`GOOGLE_REDIRECT_URI must be ${expected} to match BASE_URL`);
  }

  return {
    port: Number(env.PORT) || 3100,
    origin: base.origin,
    basePath,
    secure: base.protocol === 'https:',
    sessionSecret: env.SESSION_SECRET,
    allowedDomain: env.ALLOWED_DOMAIN.trim().toLowerCase(),
    google: {
      clientId: env.GOOGLE_CLIENT_ID.trim(),
      clientSecret: env.GOOGLE_CLIENT_SECRET.trim(),
      redirectUri: env.GOOGLE_REDIRECT_URI,
    },
  };
}

module.exports = { loadConfig };
