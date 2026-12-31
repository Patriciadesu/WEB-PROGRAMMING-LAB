# Mini-lab 3: Google sign-in

Express owns the whole OAuth 2.0 Authorization Code + PKCE flow. Users are stored in MySQL by Google `sub`, and login state is a server-side session. After sign-in, the landing page shows the person's picture, name, email, Google ID, first sign-in time and session expiry.

## Run it

Needs Node 22+ and Docker.

```bash
npm install
npm run setup   # creates .env with random local secrets
npm run db      # MySQL on 127.0.0.1:3307
npm test        # full flow against a local stand-in for Google
npm start       # needs the Google client ID and secret in .env
```

Open http://localhost:3100/Web_Programming/minilab3/

## Google Cloud client

1. Create a project. On the OAuth consent screen choose External, add the scopes `openid`, `email` and `profile`, and add each test account as a test user.
2. Create an OAuth client ID of type Web application.
3. Add the authorized redirect URI exactly: `http://localhost:3100/Web_Programming/minilab3/auth/google/callback`
4. Put the client ID and secret in `.env`. Never commit them.

## Deploy at krungsinsurance.bond

Google only accepts HTTPS redirect URIs outside localhost. Cloudflare Tunnel provides HTTPS and forwards only the lab's path to `127.0.0.1:3100`.

1. Add the domain to a Cloudflare account and set the nameservers it gives you at the registrar. Wait until Cloudflare shows the domain as active.
2. If Cloudflare imported an `A` record for `krungsinsurance.bond`, delete it so the tunnel can take its place.
3. Create the tunnel, once:

   ```bash
   cloudflared tunnel login
   cloudflared tunnel create minilab3
   cloudflared tunnel route dns minilab3 krungsinsurance.bond
   ```

4. Set these in `.env`, and register the same redirect URI with Google:

   ```
   BASE_URL=https://krungsinsurance.bond/Web_Programming/minilab3
   GOOGLE_REDIRECT_URI=https://krungsinsurance.bond/Web_Programming/minilab3/auth/google/callback
   ```

5. Run `npm start` in one terminal and `npm run tunnel` in another. The site is public only while both run.

An HTTPS `BASE_URL` turns on Secure cookies, so use the public address, not localhost, while it is set.

## Evidence

| Requirement | Automated test | Real Google account |
| --- | --- | --- |
| Sign-in redirects to Google | Pass | To capture: Network redirect chain |
| Callback creates session and user row | Pass | To capture: `users` row |
| Refresh keeps session | Pass | To capture: `sid` in Application > Cookies |
| Logout clears cookie and session | Pass | To capture |
| Wrong domain gets 403 | Pass | To capture: sign in with a Gmail account |
| `.env` not in git | `git check-ignore -v .env` | n/a |

Show the users table:

```bash
docker compose exec db sh -c 'mysql -u$MYSQL_USER -p$MYSQL_PASSWORD $MYSQL_DATABASE -e "SELECT * FROM users"'
```

## Limits

Sessions use the in-memory store, so restarting the server signs everyone out. Production needs a persistent store.
