import { randomBytes, createHash } from 'node:crypto';
import { hashPassword, verifyPassword } from './passwords.js';
import { fail, found, required, choice, integer, now } from './validation.js';
import { transaction } from '../database.js';

export const sessionHash = token => createHash('sha256').update(token).digest('hex');
export const safeStaff = user => ({ id: user.id, name: user.name, username: user.username, role: user.role, active: user.active });
const dummyHash = hashPassword('Timing-only-placeholder-password');

// =====================================================
// SECTION: STAFF LOGIN AND AUTHENTICATION
// =====================================================
export function login(db, body) {
  const username = required(body.username, 'Username', 50);
  const user = db.prepare('SELECT * FROM staff_users WHERE username = ?').get(username);
  const valid = verifyPassword(body.password, user?.password_hash || dummyHash);
  if (!user || !valid || !user.active) fail('Invalid username or password, or account inactive.', 401);
  const token = randomBytes(32).toString('hex');
  const csrfToken = randomBytes(24).toString('hex');
  const expires = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
  db.prepare('DELETE FROM auth_sessions WHERE expires_at <= ?').run(now());
  db.prepare('INSERT INTO auth_sessions VALUES (?, ?, ?, ?)').run(sessionHash(token), user.id, csrfToken, expires);
  return { token, csrfToken, user: safeStaff(user) };
}
export function authenticate(db, token) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) fail('Please sign in.', 401);
  const session = db.prepare(`SELECT u.*, s.csrf_token FROM auth_sessions s JOIN staff_users u ON u.id = s.staff_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`).get(sessionHash(token), now());
  if (!session) fail('Your session has expired. Please sign in again.', 401);
  return session;
}

// =====================================================
// SECTION: STAFF LOGOUT AND ROLE BASED PERMISSIONS
// =====================================================
export function logout(db, token) { db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(sessionHash(token)); }
export function permit(user, ...roles) { if (!roles.includes(user.role)) fail('You do not have permission for this operation.', 403); }

// =====================================================
// SECTION: STAFF ACCOUNT MANAGEMENT
// =====================================================
export function saveStaff(db, actor, body, id) {
  permit(actor, 'MANAGER');
  const name = required(body.name, 'Staff name', 80);
  const username = required(body.username, 'Username', 50).toLowerCase();
  if (!/^[a-z0-9._-]+$/.test(username)) fail('Username may contain letters, numbers, dots, underscores and hyphens.');
  const role = choice(body.role, ['ATTENDANT','CASHIER'], 'staff role');
  const active = integer(body.active ?? 1, 'Active status', 0, 1);
  const hash = body.password ? hashPassword(body.password) : null;
  return transaction(db, () => {
    if (id) {
      const existing = found(db.prepare('SELECT * FROM staff_users WHERE id = ?').get(id));
      if (existing.role === 'MANAGER') fail('Use Profile to update the manager account.');
      const busy = db.prepare("SELECT id FROM fuel_sales WHERE attendant_id = ? AND fueling_status IN ('AUTHORIZED','DISPENSING')").get(id)
        || db.prepare("SELECT id FROM payments WHERE cashier_id = ? AND status = 'PENDING'").get(id);
      if (busy && (!active || role !== existing.role)) fail('Resolve this staff member’s active fueling or pending payments first.', 409);
      db.prepare('UPDATE staff_users SET name=?, username=?, role=?, active=?, password_hash=? WHERE id=?').run(name, username, role, active, hash || existing.password_hash, id);
      db.prepare('DELETE FROM auth_sessions WHERE staff_id=?').run(id);
    } else {
      if (!hash) fail('A password is required for a new account.');
      id = Number(db.prepare('INSERT INTO staff_users(name,username,role,active,password_hash) VALUES (?,?,?,?,?)').run(name,username,role,active,hash).lastInsertRowid);
    }
    return safeStaff(db.prepare('SELECT * FROM staff_users WHERE id=?').get(id));
  });
}
export function updateProfile(db, user, body) {
  const name = required(body.name, 'Name', 80);
  if (!verifyPassword(body.current_password, user.password_hash)) fail('Current password is incorrect.', 400);
  const hash = body.password ? hashPassword(body.password) : user.password_hash;
  transaction(db, () => {
    db.prepare('UPDATE staff_users SET name=?, password_hash=? WHERE id=?').run(name,hash,user.id);
    db.prepare('DELETE FROM auth_sessions WHERE staff_id=?').run(user.id);
  });
  return { message: 'Profile updated. Please sign in again.' };
}
