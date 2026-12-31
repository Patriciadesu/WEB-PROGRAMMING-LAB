const crypto = require('crypto');
const express = require('express');
const { rateLimit } = require('express-rate-limit');

function createAuthRouter({ config, oauth, users, clearSessionCookie }) {
  const router = express.Router();
  const home = `${config.basePath}/`;

  router.use(rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }));

  router.get('/google', (req, res, next) => {
    const state = crypto.randomBytes(32).toString('hex');
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');

    req.session.oauth = { state, verifier };
    const url = oauth.generateAuthUrl({
      access_type: 'online',
      scope: ['openid', 'email', 'profile'],
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });
    req.session.save((err) => (err ? next(err) : res.redirect(url)));
  });

  
  router.get('/google/callback', async (req, res) => {
    const { code, state, error } = req.query;
    const saved = req.session.oauth;
    delete req.session.oauth; // single use, whatever happens next

    // Check the type too: a missing state must not equal a missing session.
    if (typeof state !== 'string' || !saved || state !== saved.state) {
      return res.status(400).send('Invalid OAuth state');
    }
    if (error) return res.status(400).send('Sign-in cancelled');
    if (typeof code !== 'string' || !code) return res.status(400).send('Missing code');

    try {
      const { tokens } = await oauth.getToken({ code, codeVerifier: saved.verifier });
      // Checks signature, issuer, audience and expiry.
      const ticket = await oauth.verifyIdToken({
        idToken: tokens.id_token,
        audience: config.google.clientId,
      });
      const p = ticket.getPayload();
      const allowed =
        p.email_verified === true &&
        typeof p.email === 'string' &&
        p.email.toLowerCase().endsWith(`@${config.allowedDomain}`);
      if (!allowed) {
        return res.status(403).send(`Use a verified @${config.allowedDomain} account`);
      }

      const user = await users.upsert(p);
      // A new session ID on login prevents session fixation.
      req.session.regenerate((err) => {
        if (err) return res.status(500).send('Session error');
        req.session.userId = user.id;
        req.session.save((saveErr) =>
          saveErr ? res.status(500).send('Session error') : res.redirect(home)
        );
      });
    } catch (err) {
      // Message only: the full error object can contain the code and secret.
      console.error('OAuth callback failed:', err.message);
      res.status(500).send('Sign-in failed');
    }
  });

  //LOGOUT
  router.post('/logout', (req, res, next) => {
    req.session.destroy((err) => {
      if (err) return next(err);
      clearSessionCookie(res);
      res.redirect(303, home);
    });
  });

  return router;
}

module.exports = { createAuthRouter };
