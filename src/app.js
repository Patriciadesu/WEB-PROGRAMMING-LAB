const express = require('express');
const session = require('express-session');
const { createAuthRouter } = require('./auth');
const { renderPage } = require('./page');

function createApp({ config, oauth, users }) {
  const app = express();
  app.disable('x-powered-by');
  // Behind the HTTPS proxy, trust one hop so Secure cookies and client IPs work.
  if (config.secure) app.set('trust proxy', 1);

  // Secure cookies cannot work over HTTP, so send visitors to HTTPS.
  app.use((req, res, next) => {
    if (!config.secure || req.secure) return next();
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(403).send('Use HTTPS');
    res.redirect(308, `${config.origin}${config.basePath}/`);
  });

  const cookie = {
    path: config.basePath || '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: config.secure,
  };

  const site = express.Router();
  site.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; img-src https://*.googleusercontent.com; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    });
    next();
  });
  // MemoryStore is fine for this lab: restarting the server signs everyone out.
  site.use(
    session({
      name: 'sid',
      secret: config.sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: { ...cookie, maxAge: 24 * 60 * 60 * 1000 },
    })
  );

  site.get('/', async (req, res) => {
    const user = req.session.userId ? await users.findById(req.session.userId) : null;
    res.send(
      renderPage({
        user,
        sessionEnds: req.session.cookie.expires,
        basePath: config.basePath,
        allowedDomain: config.allowedDomain,
      })
    );
  });
  site.use(
    '/auth',
    createAuthRouter({
      config,
      oauth,
      users,
      clearSessionCookie: (res) => res.clearCookie('sid', cookie),
    })
  );

  app.use(config.basePath || '/', site);
  app.use((err, req, res, next) => {
    console.error('Request failed:', err.message);
    if (res.headersSent) return next(err);
    res.status(500).send('Something went wrong');
  });
  return app;
}

module.exports = { createApp };
