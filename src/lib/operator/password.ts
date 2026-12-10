import {
  randomBytes,
  scrypt as callbackScrypt,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(callbackScrypt);

export function validOperatorPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 14 && value.length <= 128;
}

export async function hashOperatorPassword(password: string) {
  if (!validOperatorPassword(password))
    throw new Error('Use an operator password between 14 and 128 characters.');
  const salt = randomBytes(16);
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt:${salt.toString('base64url')}:${derived.toString('base64url')}`;
}

export async function verifyOperatorPassword(
  password: unknown,
  stored: string | null | undefined
) {
  if (typeof password !== 'string' || password.length > 128 || !stored)
    return false;
  const [algorithm, saltText, digestText] = stored.split(':');
  if (algorithm !== 'scrypt' || !saltText || !digestText) return false;
  const salt = Buffer.from(saltText, 'base64url');
  const expected = Buffer.from(digestText, 'base64url');
  if (salt.length !== 16 || expected.length !== 64) return false;
  const actual = (await scrypt(password, salt, 64)) as Buffer;
  return timingSafeEqual(actual, expected);
}
