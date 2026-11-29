#!/usr/bin/env node
/* eslint-disable */
'use strict';
/*
 * sunsea-admin.cjs - account management helper for the `sunsea` CLI / installer.
 *
 * Run as the `sunsea` user from /opt/sunsea/app/backend (so the backend .env is
 * loaded and the app's own node_modules are used). One JSON object is read from
 * STDIN (passwords therefore never appear in argv); the result is written to
 * stdout. Exit code 0 = ok, 2 = refused/failed (message on stderr).
 *
 *   {"action":"list|roles|add|passwd|role|set|disable|enable|delete|update-admin|ping",
 *    "out":"json"|"tsv"|"text", ...fields}
 *
 * App model (verified against backend/prisma/schema.prisma + src):
 *  - `Admin`  (table admins)  : the bootstrapped super admin (bootstrapAdmin.ts). username, email,
 *                               fullName, passwordHash, roleId -> Role ROLE_ADMIN, status.
 *  - `User`   (table users)   : normal login accounts. userService.create() first creates an
 *                               `Employee` (empCode EMP001, EMP002 ...) then the User linked to it,
 *                               bcrypt cost 10, status active, mustChangePw=false.
 *  - `Role`   (table roles)   : only ROLE_ADMIN ("Super Admin") is seeded; every other role is
 *                               created in the app UI. We therefore always read roles from the DB.
 *  - Password changes inside the app use hashPassword() = bcrypt cost 12; we mirror that for `passwd`.
 * Safety rule: the last active super account (any active Admin, or active User holding
 * ROLE_ADMIN) can never be disabled, deleted or demoted.
 */
const path = require('path');
const { createRequire } = require('module');
// Resolve app dependencies from the backend dir (cwd), not from deploy/.
const req = createRequire(path.join(process.cwd(), 'package.json'));
try { req('dotenv').config({ quiet: true }); } catch (_) { /* env may already be set */ }
const { PrismaClient } = req('@prisma/client');
const bcrypt = req('bcrypt');

const prisma = new PrismaClient();
const ADMIN_ROLE_CODE = 'ROLE_ADMIN';

class Refuse extends Error {}
const refuse = (m) => { throw new Refuse(m); };

function readStdin() {
  return new Promise((resolve, reject) => {
    let d = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => (d += c));
    process.stdin.on('end', () => resolve(d));
    process.stdin.on('error', reject);
  });
}

const str = (v) => (typeof v === 'string' ? v.trim() : '');
function checkUsername(u) {
  if (!/^[A-Za-z0-9._@-]{3,64}$/.test(u)) refuse('Username must be 3-64 chars: letters, digits . _ @ -');
}
function checkEmail(e) {
  if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) refuse('Invalid email address');
}
function checkPassword(p) {
  if (typeof p !== 'string' || p.length < 8) refuse('Password must be at least 8 characters');
}

async function findAccount(username) {
  if (!username) refuse('username is required');
  const admin = await prisma.admin.findUnique({ where: { username }, include: { role: true } });
  if (admin) return { kind: 'admin', rec: admin };
  const user = await prisma.user.findUnique({ where: { username }, include: { role: true } });
  if (user) return { kind: 'user', rec: user };
  return refuse(`No such account: ${username}`);
}

const isSuper = (acc) => acc.kind === 'admin' || (acc.rec.role && acc.rec.role.code === ADMIN_ROLE_CODE);

async function activeSuperCount() {
  const a = await prisma.admin.count({ where: { status: 'active' } });
  const u = await prisma.user.count({ where: { status: 'active', role: { code: ADMIN_ROLE_CODE } } });
  return a + u;
}

// Throws unless removing `acc` from the active-super set still leaves >= 1.
async function guardLastSuper(acc, what) {
  if (isSuper(acc) && acc.rec.status === 'active' && (await activeSuperCount()) <= 1) {
    refuse(`Refusing to ${what} the last active administrator (${acc.rec.username})`);
  }
}

async function roleByCode(code) {
  if (!code) refuse('role is required');
  const r = await prisma.role.findUnique({ where: { code } });
  if (!r) refuse(`Unknown role code '${code}' (see: sunsea users roles)`);
  if (r.status !== 'active') refuse(`Role '${code}' is inactive`);
  return r;
}

async function nextEmpCode(tx) {
  // Mirrors employeeService.getNextEmployeeCode()
  const last = await tx.employee.findFirst({ where: { status: { not: 'draft' } }, orderBy: { empCode: 'desc' } });
  if (!last) return 'EMP001';
  const code = last.empCode;
  const m = code.match(/\d+(?!.*\d)/);
  if (!m) return code + '001';
  const n = String(parseInt(m[0], 10) + 1).padStart(m[0].length, '0');
  const i = code.lastIndexOf(m[0]);
  return code.substring(0, i) + n + code.substring(i + m[0].length);
}

function p2002(e) {
  if (e && e.code === 'P2002') refuse(`Already in use: ${(e.meta && e.meta.target) || 'unique field'}`);
  if (e && e.code === 'P2003') refuse('Account has linked history and cannot be deleted; disable it instead');
  throw e;
}

const actions = {
  async ping() { await prisma.$queryRaw`SELECT 1`; return { message: 'database reachable' }; },

  async roles() {
    const rows = await prisma.role.findMany({ orderBy: { id: 'asc' } });
    return {
      rows: rows.map((r) => ({ code: r.code, name: r.name, status: r.status })),
      cols: ['code', 'name', 'status'],
    };
  },

  async list() {
    const [admins, users] = await Promise.all([
      prisma.admin.findMany({ include: { role: true }, orderBy: { id: 'asc' } }),
      prisma.user.findMany({ include: { role: true }, orderBy: { createdOn: 'asc' } }),
    ]);
    const rows = [
      ...admins.map((a) => ({ kind: 'admin', username: a.username, email: a.email || '', name: a.fullName, role: a.role ? a.role.code : '', status: a.status })),
      ...users.map((u) => ({ kind: 'user', username: u.username, email: u.email || '', name: u.fullName, role: u.role ? u.role.code : '', status: u.status })),
    ];
    return { rows, cols: ['kind', 'username', 'email', 'name', 'role', 'status'] };
  },

  async add(i) {
    const username = str(i.username), email = str(i.email), fullName = str(i.fullName) || username;
    checkUsername(username); checkEmail(email); checkPassword(i.password);
    const role = await roleByCode(str(i.role));
    if (await prisma.admin.findUnique({ where: { username } })) refuse('Username already exists');
    const passwordHash = await bcrypt.hash(i.password, 10); // userService.create uses 10
    try {
      const user = await prisma.$transaction(async (tx) => {
        const emp = await tx.employee.create({
          data: { empCode: await nextEmpCode(tx), fullName, email: email || undefined, status: 'active' },
        });
        return tx.user.create({
          data: { username, fullName, email: email || undefined, passwordHash, employeeId: emp.id,
                  roleId: role.id, status: 'active', mustChangePw: false, createdBy: 'ADMIN' },
        });
      });
      return { message: `Created user '${username}' with role ${role.code}`, userId: user.userId };
    } catch (e) { return p2002(e); }
  },

  async passwd(i) {
    checkPassword(i.password);
    const acc = await findAccount(str(i.username));
    const passwordHash = await bcrypt.hash(i.password, 12); // hashPassword() cost
    if (acc.kind === 'admin') {
      await prisma.admin.update({ where: { id: acc.rec.id }, data: { passwordHash } });
      await prisma.userSession.updateMany({ where: { adminId: acc.rec.id, isActive: true }, data: { isActive: false, logoutAt: new Date() } });
      await prisma.loginAttempt.deleteMany({ where: { adminId: acc.rec.id, success: false } });
    } else {
      await prisma.user.update({ where: { userId: acc.rec.userId }, data: { passwordHash, failedAttempts: 0, lockedUntil: null, mustChangePw: false } });
      await prisma.userSession.updateMany({ where: { userId: acc.rec.userId, isActive: true }, data: { isActive: false, logoutAt: new Date() } });
      await prisma.loginAttempt.deleteMany({ where: { userId: acc.rec.userId, success: false } });
    }
    return { message: `Password updated for '${acc.rec.username}' (sessions signed out)` };
  },

  async role(i) {
    const acc = await findAccount(str(i.username));
    const role = await roleByCode(str(i.role));
    if (role.code !== ADMIN_ROLE_CODE) await guardLastSuper(acc, 'demote');
    if (acc.kind === 'admin') await prisma.admin.update({ where: { id: acc.rec.id }, data: { roleId: role.id } });
    else await prisma.user.update({ where: { userId: acc.rec.userId }, data: { roleId: role.id } });
    return { message: `'${acc.rec.username}' now has role ${role.code}` };
  },

  async set(i) {
    const acc = await findAccount(str(i.username));
    const data = {};
    if (i.newUsername !== undefined && str(i.newUsername)) { checkUsername(str(i.newUsername)); data.username = str(i.newUsername); }
    if (i.email !== undefined) { checkEmail(str(i.email)); data.email = str(i.email) || null; }
    if (i.fullName !== undefined && str(i.fullName)) data.fullName = str(i.fullName);
    if (!Object.keys(data).length) refuse('Nothing to change');
    try {
      if (acc.kind === 'admin') await prisma.admin.update({ where: { id: acc.rec.id }, data });
      else await prisma.user.update({ where: { userId: acc.rec.userId }, data });
    } catch (e) { return p2002(e); }
    return { message: `Updated '${acc.rec.username}'` };
  },

  async disable(i) {
    const acc = await findAccount(str(i.username));
    await guardLastSuper(acc, 'disable');
    const data = { status: 'suspended' };
    if (acc.kind === 'admin') await prisma.admin.update({ where: { id: acc.rec.id }, data });
    else await prisma.user.update({ where: { userId: acc.rec.userId }, data });
    const where = acc.kind === 'admin' ? { adminId: acc.rec.id } : { userId: acc.rec.userId };
    await prisma.userSession.updateMany({ where: { ...where, isActive: true }, data: { isActive: false, logoutAt: new Date() } });
    return { message: `Disabled '${acc.rec.username}'` };
  },

  async enable(i) {
    const acc = await findAccount(str(i.username));
    if (acc.kind === 'admin') await prisma.admin.update({ where: { id: acc.rec.id }, data: { status: 'active' } });
    else await prisma.user.update({ where: { userId: acc.rec.userId }, data: { status: 'active', failedAttempts: 0, lockedUntil: null } });
    return { message: `Enabled '${acc.rec.username}'` };
  },

  async delete(i) {
    const acc = await findAccount(str(i.username));
    await guardLastSuper(acc, 'delete');
    try {
      if (acc.kind === 'admin') await prisma.admin.delete({ where: { id: acc.rec.id } });
      else await prisma.user.delete({ where: { userId: acc.rec.userId } });
    } catch (e) { return p2002(e); }
    return { message: `Deleted '${acc.rec.username}'` };
  },

  // Installer re-run: change the bootstrapped (oldest) admin directly.
  async 'update-admin'(i) {
    const admin = await prisma.admin.findFirst({ orderBy: { id: 'asc' } });
    if (!admin) refuse('No admin exists yet');
    const msgs = [];
    const data = {};
    if (str(i.newUsername)) { checkUsername(str(i.newUsername)); data.username = str(i.newUsername); }
    if (str(i.email)) { checkEmail(str(i.email)); data.email = str(i.email); }
    if (str(i.fullName)) data.fullName = str(i.fullName);
    if (Object.keys(data).length) {
      try { await prisma.admin.update({ where: { id: admin.id }, data }); } catch (e) { return p2002(e); }
      msgs.push('profile updated');
    }
    if (i.password) {
      checkPassword(i.password);
      await actions.passwd({ username: data.username || admin.username, password: i.password });
      msgs.push('password updated');
    }
    return { message: `Admin '${data.username || admin.username}': ${msgs.join(', ') || 'no changes'}` };
  },
};

function render(res, mode) {
  if (mode === 'tsv' && res.rows) return res.rows.map((r) => res.cols.map((c) => String(r[c] ?? '').replace(/[\t\n]/g, ' ')).join('\t')).join('\n');
  if (mode === 'text') return res.message || '';
  return JSON.stringify({ ok: true, ...res }, (_, v) => (typeof v === 'bigint' ? v.toString() : v));
}

process.stdout.on('error', () => {}); // ignore EPIPE when the reader (head, column) exits early
(async () => {
  let mode = 'json';
  try {
    const raw = await readStdin();
    const input = raw.trim() ? JSON.parse(raw) : {};
    mode = input.out || 'json';
    const fn = actions[input.action];
    if (!fn) refuse(`Unknown action '${input.action}'`);
    const res = await fn(input);
    const text = render(res, mode);
    if (text) process.stdout.write(text + '\n');
    process.exitCode = 0;
  } catch (e) {
    const msg = e instanceof Refuse ? e.message : `Unexpected error: ${e && e.message}`;
    if (mode === 'json') process.stdout.write(JSON.stringify({ ok: false, error: msg }) + '\n');
    process.stderr.write(`ERROR: ${msg}\n`);
    process.exitCode = 2;
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
})();
