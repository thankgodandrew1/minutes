const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const dotenv = require('dotenv');
const read = (file) =>
  fs.existsSync(file) ? dotenv.parse(fs.readFileSync(file)) : {};
const example = read('.env.example');
const local = read('.env.local');
for (const key of [
  'MONGODB_URI',
  'DATABASE_NAME',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USER',
  'SMTP_PASSWORD',
  'EMAIL_FROM',
]) {
  if (!local[key] && example[key]) local[key] = example[key];
}
local.DATABASE_NAME ||= 'minutes';
if (local.MONGODB_URI)
  local.MONGODB_URI = local.MONGODB_URI.replace(
    /^(?:MONGODB_URI\s*=\s*)+/,
    ''
  ).trim();
local.APP_BASE_URL ||= 'http://localhost:3000';
local.AUTH_SECRET ||= randomBytes(48).toString('base64url');
local.AUTH_EMAIL_MODE ||= 'local';
fs.writeFileSync(
  '.env.local',
  '# Local credentials. Never commit this file.\n' +
    Object.entries(local)
      .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
      .join('\n') +
    '\n',
  { mode: 0o600 }
);
fs.writeFileSync(
  '.env.example',
  `# Copy to .env.local and enter credentials there. Never put secrets in this template.
APP_BASE_URL=http://localhost:3000
AUTH_SECRET=
MONGODB_URI=
DATABASE_NAME=minutes
# Local development: messages go to ignored .local-mail/ files.
# Production requires AUTH_EMAIL_MODE=smtp and a configured SMTP service.
AUTH_EMAIL_MODE=local
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
EMAIL_FROM=
# Enable only if MongoDB is a replica set or sharded cluster.
MONGODB_TRANSACTIONS=false
# Optional per-process DNS override when the system resolver rejects SRV queries.
MONGODB_DNS_SERVERS=
`
);
console.log(
  'Private environment configured; example template sanitized. No credentials displayed.'
);
