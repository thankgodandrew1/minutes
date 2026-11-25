# Minutes authentication

Minutes manages email/password authentication inside the application using Better Auth and MongoDB. No Auth0 tenant or hosted authentication subscription is required.

## Local pilot

The real MongoDB settings and generated authentication secret belong in `.env.local`, which Git ignores. `.env.example` is a blank template. Never put credentials back into the example file.

```powershell
npm ci
npm run dev
```

Open `http://localhost:3000/login?mode=signup`, create your own account, then open the **development inbox** linked on the page. Follow the verification link and sign in. The local inbox previews messages; it does not send email.

The inbox is available only in development, with `AUTH_EMAIL_MODE=local`, a loopback application origin, a loopback incoming connection, and a matching Host header. It returns 404 in production. Mail previews live in ignored `.local-mail/` files; they contain sensitive verification/reset links, so do not share or commit them.

## Configuration

| Variable                     | Purpose                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `APP_BASE_URL`               | Exact application origin, including the local port; HTTPS in production                                                   |
| `AUTH_SECRET`                | At least 32 random characters; generated locally and never exposed to the browser                                         |
| `MONGODB_URI`                | Private MongoDB connection string                                                                                         |
| `DATABASE_NAME`              | Database shared by authentication and workspace records                                                                   |
| `MONGODB_TRANSACTIONS`       | `true` for a verified replica set/sharded cluster; `false` for standalone MongoDB                                         |
| `MONGODB_DNS_SERVERS`        | Optional comma-separated resolver IPs for this Node process; used locally because the system resolver refused SRV queries |
| `AUTH_EMAIL_MODE`            | `local` for local previews, `smtp` for real delivery                                                                      |
| `SMTP_HOST`, `SMTP_PORT`     | Mail server, normally port 587 or 465                                                                                     |
| `SMTP_USER`, `SMTP_PASSWORD` | SMTP credentials, if required by the provider                                                                             |
| `EMAIL_FROM`                 | Sender address authorized by your mail provider                                                                           |

The setup helper `node scripts/configure-auth-env.cjs` preserves existing private settings, generates a missing authentication secret, and sanitizes the example template. It never displays credentials.

## Security behavior

- Passwords are hashed by Better Auth using its scrypt implementation; plaintext passwords are never stored.
- Email verification is required before sign-in. Passwords must contain 12–128 characters.
- Sessions are stored in MongoDB and use signed HttpOnly, SameSite=Lax cookies. HTTPS enables Secure cookies. Session cookie caching is disabled, so revocation is checked against the database.
- Sessions expire after seven days, with daily renewal. Password reset revokes all existing sessions. Reset and verification links expire after one hour.
- Sign-out is a POST operation. A GET navigation does not revoke a session.
- Better Auth validates write origins; workspace/legacy APIs also validate the configured application origin. Return paths are restricted to the local application.
- Rate limits are enabled in development and production and stored in MongoDB. Sign-in allows eight requests per minute per client IP; registration allows five; reset and verification requests allow three.
- The route overwrites its client-IP header using the socket address. Client-supplied forwarding headers cannot bypass throttling. Configure the deployment's trusted reverse-proxy handling before a public launch; without it, clients behind one proxy share a limit.
- Unique user-email, session-token and provider-account indexes are created before accepting registrations. Session expiry has a TTL index.
- Application APIs derive identity from the session. They never accept a browser-supplied user ID as authentication.

Auth collections are `minutes_auth_users`, `minutes_auth_accounts`, `minutes_auth_sessions`, `minutes_auth_verifications` and `minutes_auth_rate_limits`. Existing legacy Auth0 IDs are not silently linked to new accounts: any historical ownership migration needs a deliberate, verified mapping.

## Validation

```powershell
npm test
npm run test:auth
npm run test:smoke
npm run build
```

`test:auth` requires the running local development server and local email mode. It creates two uniquely named temporary users and a temporary workspace in the configured database. It tests registration, verification, sessions, CSRF protection, isolation, record persistence, publication, invitations, password reset, logout and rate limits, then removes only its own generated accounts, records and email previews. Existing users and workspaces are untouched.

## Before production

Set `AUTH_EMAIL_MODE=smtp`, configure a sender and SMTP credentials, use an HTTPS `APP_BASE_URL`, and restart. Local preview email is intentionally unavailable in production. Verify delivery, domain authentication, password reset, backups, and reverse-proxy rate limits in the deployment environment. Keep secrets out of Git and hosting logs.

Reference: [Better Auth Next.js integration](https://better-auth.com/docs/integrations/next), [MongoDB adapter](https://better-auth.com/docs/adapters/mongo), [email/password](https://better-auth.com/docs/authentication/email-password).
