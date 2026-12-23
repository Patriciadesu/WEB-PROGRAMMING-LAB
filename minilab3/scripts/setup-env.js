// Creates .env from .env.example with random local secrets. Never overwrites.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const target = path.join(root, '.env');
if (fs.existsSync(target)) {
  console.log('.env already exists; left unchanged');
} else {
  const random = () => crypto.randomBytes(32).toString('hex');
  const text = fs
    .readFileSync(path.join(root, '.env.example'), 'utf8')
    .replace(/^SESSION_SECRET=$/m, `SESSION_SECRET=${random()}`)
    .replace(/^DB_PASSWORD=$/m, `DB_PASSWORD=${random()}`);
  fs.writeFileSync(target, text, { mode: 0o600 });
  console.log('Created .env (mode 600). Now fill in GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.');
}
