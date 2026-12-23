const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );

const formatDate = (value) =>
  new Date(value).toLocaleString('en-GB', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
  });

// Only load pictures from Google's image host; otherwise show an initial.
function renderAvatar(user) {
  const url = URL.canParse(user.picture ?? '') ? new URL(user.picture) : null;
  if (url?.protocol === 'https:' && url.hostname.endsWith('.googleusercontent.com')) {
    return `<img class="avatar" src="${escapeHtml(url.href)}" alt="" width="72" height="72">`;
  }
  const initial = [...(user.name || user.email)][0].toUpperCase();
  return `<div class="avatar" aria-hidden="true">${escapeHtml(initial)}</div>`;
}

function renderProfile({ user, sessionEnds, basePath }) {
  const rows = [
    ['Name', user.name || 'Not shared'],
    ['Email', user.email],
    ['Google ID', user.google_sub],
    ['First sign-in', formatDate(user.created_at)],
    ['Session ends', formatDate(sessionEnds)],
  ];
  return `<div class="person">
      ${renderAvatar(user)}
      <h1>You\u2019re signed in, ${escapeHtml(user.name || user.email)}</h1>
    </div>
    <dl>
      ${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join('\n      ')}
    </dl>
    <form method="post" action="${basePath}/auth/logout"><button type="submit">Sign out</button></form>`;
}

function renderSignIn({ basePath, allowedDomain }) {
  return `<h1>Mini-lab 3: Google sign-in</h1>
    <p>Sign in with your @${escapeHtml(allowedDomain)} Google account.</p>
    <a class="button" href="${basePath}/auth/google">Sign in with Google</a>`;
}

function renderPage(view) {
  const body = view.user ? renderProfile(view) : renderSignIn(view);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Mini-lab 3: Google sign-in</title>
  <style>
    body { font: 1rem/1.5 system-ui, sans-serif; color: #17202a; background: #f6f8fa; margin: 0; }
    main { max-width: 32rem; margin: 12vh auto; padding: 0 1.25rem; }
    h1 { font-size: 1.5rem; line-height: 1.2; }
    .person { display: flex; align-items: center; gap: 1.25rem; }
    .person h1 { margin: 0; overflow-wrap: anywhere; }
    .avatar { flex: none; width: 72px; height: 72px; border-radius: 50%; background: #d3e3fd; color: #0842a0;
      display: grid; place-items: center; font-size: 1.75rem; font-weight: 600; }
    dl { margin: 2rem 0; border-top: 1px solid #d0d7de; }
    dl div { display: grid; grid-template-columns: 8rem 1fr; gap: 1rem; padding: .75rem 0; border-bottom: 1px solid #d0d7de; }
    dt { color: #57606a; }
    dd { margin: 0; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
    @media (max-width: 26rem) { dl div { grid-template-columns: 1fr; gap: 0; } }
    button, .button { display: inline-block; font: inherit; font-weight: 600; padding: .65rem 1rem;
      border: 0; border-radius: 6px; background: #0b57d0; color: #fff; text-decoration: none; cursor: pointer; }
    button:hover, .button:hover { background: #0842a0; }
    :focus-visible { outline: 3px solid #0b57d0; outline-offset: 3px; }
    footer { margin-top: 2.5rem; font-size: .875rem; color: #57606a; }
  </style>
</head>
<body>
  <main>
    ${body}
    <footer>Student coursework for the Web Programming Lab. Not a commercial service.</footer>
  </main>
</body>
</html>`;
}

module.exports = { renderPage };
