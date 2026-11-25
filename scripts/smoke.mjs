// Run against the local application, with or without authentication configured.
import assert from 'node:assert/strict';
const base = process.env.MINUTES_TEST_ORIGIN || 'http://localhost:3000';
const authResponse = await fetch(`${base}/api/auth/get-session`, {
  redirect: 'manual',
});
const authAvailable = authResponse.status === 200;
const protectedStatus = authAvailable ? 401 : 503;
const checks = [
  ['/', 200, 'A little clarity.'],
  ['/login', 200, 'Welcome back.'],
  ['/organization', 307, null],
  ['/individual-account', 307, null],
  ['/public/demo-record-0', 404, null],
  ['/api/minutes/workspaces', protectedStatus, null],
  ['/api/minutes/records?workspaceId=demo-org', protectedStatus, null],
  ['/api/entries?userSub=forged-user', protectedStatus, null],
  ['/invite/test-invitation', 200, 'Sign in to join'],
];
await Promise.all(
  checks.map(async ([path, status, text]) => {
    const response = await fetch(`${base}${path}`, { redirect: 'manual' });
    assert.equal(response.status, status, path);
    if (text)
      assert.ok(
        (await response.text()).includes(text),
        `${path}: expected page content`
      );
    if (path === '/organization')
      assert.equal(response.headers.get('location'), '/?space=organization');
    console.log(`PASS ${path} (${status})`);
  })
);
