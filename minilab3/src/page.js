const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );

function renderPage({ user, basePath, allowedDomain }) {
  const body = user
    ? `<p>Signed in as <strong>${escapeHtml(user.name || user.email)}</strong><br>${escapeHtml(user.email)}</p>
    <form method="post" action="${basePath}/auth/logout"><button type="submit">Sign out</button></form>`
    : `<p>Sign in with your @${escapeHtml(allowedDomain)} Google account.</p>
    <a class="button" href="${basePath}/auth/google">Sign in with Google</a>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Mini-lab 3: Google sign-in</title>
  <style>
    body { font: 1rem/1.5 system-ui, sans-serif; color: #17202a; background: #f6f8fa; margin: 0; }
    main { max-width: 26rem; margin: 15vh auto; padding: 0 1.25rem; }
    h1 { font-size: 1.5rem; line-height: 1.2; }
    button, .button { display: inline-block; font: inherit; font-weight: 600; padding: .65rem 1rem;
      border: 0; border-radius: 6px; background: #0b57d0; color: #fff; text-decoration: none; cursor: pointer; }
    button:hover, .button:hover { background: #0842a0; }
    :focus-visible { outline: 3px solid #0b57d0; outline-offset: 3px; }
    footer { margin-top: 2.5rem; font-size: .875rem; color: #57606a; }
  </style>
</head>
<body>
  <main>
    <h1>Mini-lab 3: Google sign-in</h1>
    ${body}
    <footer>Student coursework for the Web Programming Lab. Not a commercial service.</footer>
  </main>
</body>
</html>`;
}

module.exports = { renderPage };
