// Runs the whole flow over HTTP with the real MySQL database and the real
// google-auth-library, pointed at a local stand-in for Google that signs tokens.
const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const { OAuth2Client } = require('google-auth-library');
const mysql = require('mysql2/promise');
const { createApp } = require('../src/app');
const { loadConfig } = require('../src/config');
const { createUserStore } = require('../src/users');

const BASE = '/Web_Programming/minilab3';
const CLIENT_ID = 'test-client.apps.googleusercontent.com';
const SUB = `test-${crypto.randomUUID()}`;
const keys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const otherKeys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const codes = new Map(); // code -> { claims, challenge, key }
const servers = [];
let pool, origin, oauth, users, config;

const listen = (handler) =>
  new Promise((resolve) => {
    const server = http.createServer(handler).listen(0, '127.0.0.1', () => {
      servers.push(server);
      resolve(`http://127.0.0.1:${server.address().port}`);
    });
  });

function signToken(claims, key) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${part({ alg: 'RS256', kid: 'k1', typ: 'JWT' })}.${part({
    iss: 'https://accounts.google.com', aud: CLIENT_ID, iat: now, exp: now + 3600, ...claims,
  })}`;
  return `${body}.${crypto.sign('RSA-SHA256', Buffer.from(body), key).toString('base64url')}`;
}

async function fakeGoogle(req, res) {
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/certs') {
    return res.end(JSON.stringify({ k1: keys.publicKey.export({ type: 'spki', format: 'pem' }) }));
  }
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const form = new URLSearchParams(raw);
  const grant = codes.get(form.get('code'));
  codes.delete(form.get('code'));
  const challenge = crypto.createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url');
  if (!grant || grant.challenge !== challenge) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'invalid_grant' }));
  }
  res.end(JSON.stringify({ id_token: signToken(grant.claims, grant.key), access_token: 'x' }));
}

// A minimal browser: keeps the sid cookie and does not follow redirects.
function browser() {
  let sid;
  return {
    get sid() { return sid; },
    set sid(value) { sid = value; },
    async request(url, options = {}) {
      const res = await fetch(origin + BASE + url, {
        redirect: 'manual', ...options, headers: sid ? { cookie: `sid=${sid}` } : {},
      });
      const header = res.headers.get('set-cookie');
      if (header) sid = header.match(/^sid=([^;]*)/)[1] || undefined;
      return { status: res.status, headers: res.headers, setCookie: header, text: await res.text() };
    },
    async start() {
      const res = await this.request('/auth/google');
      return { res, google: new URL(res.headers.get('location')) };
    },
    async signIn(claims, key = keys.privateKey) {
      const { google } = await this.start();
      const code = crypto.randomUUID();
      codes.set(code, { claims, key, challenge: google.searchParams.get('code_challenge') });
      const url = `/auth/google/callback?code=${code}&state=${google.searchParams.get('state')}`;
      return { url, res: await this.request(url) };
    },
  };
}

const student = (extra) => ({
  sub: SUB, email: 'student@kmitl.ac.th', email_verified: true, name: 'Test <b>Student</b>', ...extra,
});
const rowsFor = async (sub) => (await pool.query('SELECT * FROM users WHERE google_sub = ?', [sub]))[0];

before(async () => {
  pool = mysql.createPool({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT), user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, database: process.env.DB_NAME, timezone: 'Z',
  });
  users = createUserStore(pool);
  const google = await listen(fakeGoogle);
  config = loadConfig({
    BASE_URL: `http://localhost:3100${BASE}`,
    GOOGLE_CLIENT_ID: CLIENT_ID, GOOGLE_CLIENT_SECRET: 'test-secret',
    GOOGLE_REDIRECT_URI: `http://localhost:3100${BASE}/auth/google/callback`,
    SESSION_SECRET: 'test-session-secret', ALLOWED_DOMAIN: 'kmitl.ac.th',
  });
  oauth = new OAuth2Client({
    ...config.google,
    endpoints: { oauth2TokenUrl: `${google}/token`, oauth2FederatedSignonPemCertsUrl: `${google}/certs` },
  });
  origin = await listen(createApp({ config, oauth, users }));
});

after(async () => {
  await pool.query("DELETE FROM users WHERE google_sub LIKE CONCAT(?, '%')", [SUB]);
  await pool.end();
  for (const server of servers) { server.closeAllConnections(); server.close(); }
});

test('sign-in redirects to Google with state, PKCE and minimal scopes', async () => {
  const { res, google } = await browser().start();
  const q = google.searchParams;
  assert.equal(res.status, 302);
  assert.equal(google.origin, 'https://accounts.google.com');
  assert.equal(q.get('scope'), 'openid email profile');
  assert.equal(q.get('code_challenge_method'), 'S256');
  assert.match(q.get('state'), /^[0-9a-f]{64}$/);
  assert.equal(q.get('redirect_uri'), config.google.redirectUri);
  assert.ok(!google.href.includes('test-secret'));
});

test('callback creates a user row and a session that survives refresh; logout ends it', async () => {
  const b = browser();
  const { res } = await b.signIn(student());
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), `${BASE}/`);
  assert.match(res.setCookie, /HttpOnly/);
  assert.match(res.setCookie, /SameSite=Lax/);
  assert.match(res.setCookie, new RegExp(`Path=${BASE}`));
  assert.equal((await rowsFor(SUB)).length, 1);

  for (let i = 0; i < 2; i++) {
    const page = await b.request('/');
    assert.match(page.text, /student@kmitl\.ac\.th/);
    assert.ok(!page.text.includes('<b>Student</b>'), 'name is escaped');
    assert.ok(page.text.includes(SUB), 'landing page shows the Google ID');
    assert.match(page.text, /First sign-in/);
  }

  const oldSid = b.sid;
  const out = await b.request('/auth/logout', { method: 'POST' });
  assert.equal(out.status, 303);
  assert.match(out.setCookie, /^sid=;/);
  assert.match(out.setCookie, /Expires=Thu, 01 Jan 1970/);
  b.sid = oldSid; // replaying the old cookie must not work
  assert.match((await b.request('/')).text, /Sign in with Google/);
});

test('landing page shows a Google picture but never one from another host', async () => {
  for (const [picture, shown] of [
    ['https://lh3.googleusercontent.com/a/photo=s96-c', true],
    ['https://evil.example/x.png', false],
    ['javascript:alert(1)', false],
  ]) {
    const b = browser();
    await b.signIn(student({ picture }));
    assert.equal((await b.request('/')).text.includes('<img'), shown);
  }
});

test('signing in again updates the same row', async () => {
  const sub = `${SUB}-again`;
  await browser().signIn(student({ sub }));
  const [first] = await rowsFor(sub);
  await browser().signIn(student({ sub, email: 'renamed@kmitl.ac.th' }));
  const rows = await rowsFor(sub);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, first.id);
  assert.equal(rows[0].email, 'renamed@kmitl.ac.th');
});

test('session ID changes at login', async () => {
  const b = browser();
  await b.start();
  const beforeLogin = b.sid;
  await b.signIn(student());
  assert.notEqual(b.sid, beforeLogin);
});

test('wrong domain or unverified email gets 403 and no row', async () => {
  const cases = [
    { email: 'someone@gmail.com' },
    { email: 'someone@evilkmitl.ac.th' },
    { email: 'someone@kmitl.ac.th.example.com' },
    { email_verified: false },
  ];
  for (const [i, extra] of cases.entries()) {
    const sub = `${SUB}-denied-${i}`;
    const b = browser();
    assert.equal((await b.signIn(student({ sub, ...extra }))).res.status, 403);
    assert.equal((await rowsFor(sub)).length, 0);
    assert.match((await b.request('/')).text, /Sign in with Google/);
  }
});

test('bad, missing or replayed state gets 400', async () => {
  assert.equal((await browser().request('/auth/google/callback?code=x&state=y')).status, 400);
  assert.equal((await browser().request('/auth/google/callback?code=x')).status, 400);
  const b = browser();
  await b.start();
  assert.equal((await b.request('/auth/google/callback?code=x&state=wrong')).status, 400);
  const { url } = await b.signIn(student());
  assert.equal((await b.request(url)).status, 400);
});

test('cancelling at Google gets 400', async () => {
  const b = browser();
  const { google } = await b.start();
  const res = await b.request(`/auth/google/callback?error=access_denied&state=${google.searchParams.get('state')}`);
  assert.equal(res.status, 400);
  assert.match(res.text, /cancelled/);
});

test('forged, expired or wrong-audience tokens are rejected', async (t) => {
  t.mock.method(console, 'error', () => {});
  const past = Math.floor(Date.now() / 1000) - 7200;
  assert.equal((await browser().signIn(student(), otherKeys.privateKey)).res.status, 500);
  assert.equal((await browser().signIn(student({ iat: past - 3600, exp: past }))).res.status, 500);
  assert.equal((await browser().signIn(student({ aud: 'someone-else' }))).res.status, 500);
});

test('an HTTPS base URL gives a Secure cookie behind the proxy', async () => {
  const secureOrigin = await listen(createApp({ config: { ...config, secure: true }, oauth, users }));
  const res = await fetch(`${secureOrigin}${BASE}/auth/google`, {
    redirect: 'manual', headers: { 'x-forwarded-proto': 'https' },
  });
  assert.match(res.headers.get('set-cookie'), /; Secure/);

  const plain = await fetch(`${secureOrigin}${BASE}/`, {
    redirect: 'manual', headers: { 'x-forwarded-proto': 'http' },
  });
  assert.equal(plain.status, 308);
  assert.equal(plain.headers.get('location'), `${config.origin}${BASE}/`);
});

test('config names missing keys and rejects a mismatched redirect URI', () => {
  assert.throws(() => loadConfig({}), /GOOGLE_CLIENT_ID/);
  assert.throws(
    () => loadConfig({
      BASE_URL: 'https://example.com/app', GOOGLE_CLIENT_ID: 'a', GOOGLE_CLIENT_SECRET: 'b',
      GOOGLE_REDIRECT_URI: 'https://example.com/auth/google/callback', SESSION_SECRET: 'c', ALLOWED_DOMAIN: 'd',
    }),
    /must be https:\/\/example\.com\/app\/auth\/google\/callback/
  );
});
