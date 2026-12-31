const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const { OAuth2Client } = require('google-auth-library');
const mysql = require('mysql2/promise');
const { createApp } = require('./app');
const { loadConfig } = require('./config');
const { createUserStore } = require('./users');

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  timezone: 'Z', // the MySQL container stores UTC
});
const { clientId, clientSecret, redirectUri } = config.google;
const oauth = new OAuth2Client({ clientId, clientSecret, redirectUri });

// Loopback only: the public side goes through the HTTPS proxy.
createApp({ config, oauth, users: createUserStore(pool) }).listen(config.port, '127.0.0.1', (err) => {
  if (err) throw err;
  console.log(`Listening on http://localhost:${config.port}${config.basePath}/`);
});
