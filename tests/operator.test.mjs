import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  hashOperatorPassword,
  verifyOperatorPassword,
} from '../src/lib/operator/password.ts';
import {
  canOperate,
  operatorText,
  validOperatorRole,
} from '../src/lib/operator/policy.ts';
import {
  decryptSecret,
  encryptSecret,
  hashToken,
  matchingTotpStep,
  newSetupCode,
  newTotpSecret,
} from '../src/lib/operator/totp.ts';

test('operator passwords have independent salted hashes', async () => {
  const password = 'a distinct operator password';
  const first = await hashOperatorPassword(password);
  const second = await hashOperatorPassword(password);
  assert.notEqual(first, second);
  assert.equal(await verifyOperatorPassword(password, first), true);
  assert.equal(await verifyOperatorPassword('wrong password', first), false);
});

test('platform roles grant only their own actions', () => {
  assert.equal(canOperate('owner', 'grant'), true);
  assert.equal(canOperate('operations', 'grant'), false);
  assert.equal(canOperate('support', 'support'), true);
  assert.equal(canOperate('support', 'revoke_session'), false);
  assert.equal(canOperate('auditor', 'view'), true);
  assert.equal(canOperate('auditor', 'support'), false);
  assert.equal(validOperatorRole('head_admin'), false);
});

test('operator input rejects empty and oversized text', () => {
  assert.equal(operatorText('  incident  ', 'Title', 20), 'incident');
  assert.throws(() => operatorText(' ', 'Title', 20));
  assert.throws(() => operatorText('longer than five', 'Title', 5));
});

test('operator setup secrets encrypt and codes do not repeat', () => {
  const before = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = 'test-secret-with-more-than-thirty-two-characters';
  try {
    const secret = newTotpSecret();
    assert.match(secret, /^[A-Z2-7]{32}$/);
    const sealed = encryptSecret(secret);
    assert.notEqual(sealed, secret);
    assert.equal(decryptSecret(sealed), secret);
    assert.throws(() => decryptSecret(`${sealed.slice(0, -2)}xx`));
    const code = newSetupCode();
    assert.equal(code.length, 32);
    assert.equal(hashToken(code), hashToken(code));
    assert.notEqual(hashToken(code), code);
  } finally {
    if (before === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = before;
  }
});

test('TOTP accepts one time step and rejects replay and malformed codes', () => {
  // RFC 6238 test seed: 59 seconds yields 94287082 (eight digits), hence 287082 at six digits.
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(matchingTotpStep(secret, '287082', 59_000), 1);
  assert.equal(matchingTotpStep(secret, '287082', 59_000, 1), null);
  assert.equal(matchingTotpStep(secret, '287082', 59_000 + 90_000), null);
  assert.equal(matchingTotpStep(secret, 'abc123', 59_000), null);
});
