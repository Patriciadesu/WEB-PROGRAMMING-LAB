# Mini-lab 3: Google sign-in

Express owns the whole OAuth 2.0 Authorization Code + PKCE flow. Users are stored in MySQL by Google `sub`, and login state is a server-side session.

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

Google only accepts HTTPS redirect URIs outside localhost, so the domain needs a certificate and a proxy or tunnel to `127.0.0.1:3100` that **keeps the path** and sends `X-Forwarded-Proto` and `X-Forwarded-For`. Then set these in `.env` and register the same redirect URI with Google:

```
BASE_URL=https://krungsinsurance.bond/Web_Programming/minilab3
GOOGLE_REDIRECT_URI=https://krungsinsurance.bond/Web_Programming/minilab3/auth/google/callback
```

An HTTPS `BASE_URL` turns on Secure cookies.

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
