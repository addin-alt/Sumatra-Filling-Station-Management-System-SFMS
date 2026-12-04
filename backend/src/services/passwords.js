import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { fail } from './validation.js';

// =====================================================
// SECTION: PASSWORD SECURITY
// =====================================================
export function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 10 || password.length > 128) fail('Password must contain 10 to 128 characters.');
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}
export function verifyPassword(password, encoded) {
  if (typeof password !== 'string' || password.length > 128) return false;
  const [salt, digest] = encoded.split(':');
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(digest, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}
