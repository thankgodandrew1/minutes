import test from 'node:test';
import assert from 'node:assert/strict';
import { safeReturnTo, emailConfigured } from '../src/lib/auth/config.ts';
test('return URLs allow only local paths', () => {
  for (const value of [
    'https://attacker.invalid',
    '//attacker.invalid',
    '/\\attacker.invalid',
    '/\n/attacker.invalid',
    undefined,
    ['//attacker.invalid'],
  ])
    assert.equal(safeReturnTo(value), '/');
  assert.equal(
    safeReturnTo('/invite/token?source=email'),
    '/invite/token?source=email'
  );
});
test('local email delivery is disabled in production', () => {
  const previous = {
    mode: process.env.AUTH_EMAIL_MODE,
    env: process.env.NODE_ENV,
    base: process.env.APP_BASE_URL,
  };
  try {
    process.env.AUTH_EMAIL_MODE = 'local';
    process.env.APP_BASE_URL = 'http://localhost:3000';
    process.env.NODE_ENV = 'development';
    assert.equal(emailConfigured(), true);
    process.env.NODE_ENV = 'production';
    assert.equal(emailConfigured(), false);
    process.env.NODE_ENV = 'development';
    process.env.APP_BASE_URL = 'https://minutes.example.com';
    assert.equal(emailConfigured(), false);
  } finally {
    for (const [key, value] of Object.entries({
      AUTH_EMAIL_MODE: previous.mode,
      NODE_ENV: previous.env,
      APP_BASE_URL: previous.base,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
