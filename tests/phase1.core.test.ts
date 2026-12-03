import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

// Point DB_PATH to an isolated temporary SQLite file BEFORE importing server modules
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kojaqom-p1-test-'));
process.env.DB_PATH = path.join(tmpDir, 'test.db');
delete process.env.SECRETS_MASTER_KEY;
delete process.env.SMS_API_KEY;

const cryptoMod = await import('../server/crypto.ts');
const dbMod = await import('../server/db.ts');
const rbacMod = await import('../server/rbac.ts');
const secretsMod = await import('../server/secrets.ts');
const authMod = await import('../server/auth.ts');
const mwMod = await import('../server/middleware.ts');
const smsMod = await import('../server/sms.ts');

before(() => {
  dbMod.initSchema();
});

after(() => {
  try {
    dbMod.db.close();
  } catch {
    // ignore
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('Phase 1 Core: Argon2id & Legacy Password Hashing', () => {
  it('hashes with Argon2id PHC format and verifies accurately', () => {
    const hash = cryptoMod.hashPassword('Str0ng!QomPass#2026');
    assert.ok(hash.startsWith('$argon2id$v=19$'), 'must produce RFC 9106 Argon2id PHC string');
    assert.equal(cryptoMod.verifyPassword('Str0ng!QomPass#2026', hash), true);
    assert.equal(cryptoMod.verifyPassword('WrongPassword123', hash), false);
  });

  it('retains backward verification for legacy scrypt$ hashes', () => {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync('LegacyPass#99', salt, 64).toString('hex');
    const legacy = `scrypt$${salt}$${derived}`;
    assert.equal(cryptoMod.isLegacyPasswordHash(legacy), true);
    assert.equal(cryptoMod.verifyPassword('LegacyPass#99', legacy), true);
    assert.equal(cryptoMod.verifyPassword('BadPass', legacy), false);
  });
});

describe('Phase 1 Core: TOTP 2FA (RFC 6238) + Replay Guard', () => {
  it('generates Base32 secret, verifies current code, rejects wrong codes and replays', () => {
    const secret = cryptoMod.generateTotpSecret();
    assert.ok(secret.length >= 16);
    const nowMs = Date.now();
    const step = Math.floor(nowMs / 1000 / 30);
    const validCode = cryptoMod.computeTotpCode(secret, step);
    assert.match(validCode, /^\d{6}$/);

    const first = cryptoMod.verifyTotpCode(secret, validCode, 0, nowMs);
    assert.equal(first.valid, true);
    if (first.valid) {
      assert.equal(first.matchedStep, step);
      // Replay of same step MUST be rejected
      const replay = cryptoMod.verifyTotpCode(secret, validCode, first.matchedStep, nowMs);
      assert.equal(replay.valid, false);
    }

    const wrong = cryptoMod.verifyTotpCode(secret, '000000', 0, nowMs);
    assert.equal(wrong.valid, false);
  });
});

describe('Phase 1 Core: Granular 6-Role RBAC Invariants', () => {
  it('enforces deny-by-default and protects restricted prefixes below manager', () => {
    assert.equal(rbacMod.roleHasPermission(dbMod.db, 'owner_admin', 'rbac.manage'), true);
    assert.equal(rbacMod.roleHasPermission(dbMod.db, 'manager', 'rbac.manage'), false);
    assert.equal(rbacMod.roleHasPermission(dbMod.db, 'sales', 'lead.read'), true);
    assert.equal(rbacMod.roleHasPermission(dbMod.db, 'sales', 'settings.manage'), false);
    assert.equal(rbacMod.roleHasPermission(dbMod.db, 'support', 'payment.read'), false);
    assert.equal(rbacMod.roleHasPermission(dbMod.db, 'editor', 'user.manage'), false);

    // Non-owner_admin CANNOT edit RBAC matrix
    const deniedActor = rbacMod.updateRolePermissions(dbMod.db, 'manager', 'sales', ['lead.read']);
    assert.equal(deniedActor.ok, false);

    // Even owner_admin CANNOT grant settings.*, user.*, or payment.* to sales/support/editor
    const deniedRestricted = rbacMod.updateRolePermissions(dbMod.db, 'owner_admin', 'sales', ['lead.read', 'payment.read']);
    assert.equal(deniedRestricted.ok, false);

    const deniedSettings = rbacMod.updateRolePermissions(dbMod.db, 'owner_admin', 'support', ['ticket.read', 'settings.manage']);
    assert.equal(deniedSettings.ok, false);

    // owner_admin cannot be restricted
    const deniedOwnerAdmin = rbacMod.updateRolePermissions(dbMod.db, 'owner_admin', 'owner_admin', ['lead.read']);
    assert.equal(deniedOwnerAdmin.ok, false);

    // Valid edit by owner_admin succeeds
    const validEdit = rbacMod.updateRolePermissions(dbMod.db, 'owner_admin', 'editor', ['place.read', 'content.manage']);
    assert.equal(validEdit.ok, true);
    assert.equal(rbacMod.roleHasPermission(dbMod.db, 'editor', 'content.manage'), true);
    assert.equal(rbacMod.roleHasPermission(dbMod.db, 'editor', 'offer.manage'), false);
  });

  it('enforces mandatory 2FA for owner_admin and manager', () => {
    assert.equal(rbacMod.roleRequiresTwoFactor(dbMod.db, 'owner_admin'), true);
    assert.equal(rbacMod.roleRequiresTwoFactor(dbMod.db, 'manager'), true);
    assert.equal(rbacMod.roleRequiresTwoFactor(dbMod.db, 'sales'), false);
    assert.equal(rbacMod.roleRequiresTwoFactor(dbMod.db, 'owner'), false);
  });
});

describe('Phase 1 Core: AES-256-GCM Secrets Vault & Key Rotation', () => {
  it('refuses storing secrets in plaintext when SECRETS_MASTER_KEY is unset', () => {
    delete process.env.SECRETS_MASTER_KEY;
    const status = secretsMod.listVaultSecretStatuses();
    assert.equal(status.masterKeyConfigured, false);
    assert.ok(status.warning);

    assert.throws(() => {
      secretsMod.setVaultSecret('zarinpal_merchant_id', '12345678-1234-1234-1234-1234567890ab', null);
    }, cryptoMod.MasterKeyMissingError);
  });

  it('encrypts, masks, decrypts, and rotates keys cleanly across versions', () => {
    const keyV1 = crypto.randomBytes(32).toString('hex');
    const keyV2 = crypto.randomBytes(32).toString('hex');

    process.env.SECRETS_MASTER_KEY = keyV1;
    process.env.SECRETS_KEY_VERSION = 'v1';
    delete process.env.SECRETS_PREVIOUS_KEYS;

    const secretVal = 'zp-merchant-live-9876543210abcdef';
    const saved = secretsMod.setVaultSecret('zarinpal_merchant_id', secretVal, null);
    assert.equal(saved.key_version, 'v1');
    assert.equal(saved.masked_hint, '••••cdef');

    // Status view MUST NEVER return plaintext
    const status = secretsMod.listVaultSecretStatuses();
    assert.equal(JSON.stringify(status).includes(secretVal), false);
    assert.equal(secretsMod.resolveServerSecret('zarinpal_merchant_id'), secretVal);

    // Rotate to v2 keeping v1 in SECRETS_PREVIOUS_KEYS
    process.env.SECRETS_PREVIOUS_KEYS = JSON.stringify({ v1: keyV1 });
    process.env.SECRETS_MASTER_KEY = keyV2;
    process.env.SECRETS_KEY_VERSION = 'v2';

    const rotated = secretsMod.rotateAllVaultSecrets(null);
    assert.equal(rotated.rotatedCount, 1);
    assert.equal(rotated.activeKeyVersion, 'v2');

    // Remove old key and confirm secret still decrypts strictly with v2!
    delete process.env.SECRETS_PREVIOUS_KEYS;
    assert.equal(secretsMod.resolveServerSecret('zarinpal_merchant_id'), secretVal);

    // Clean up env
    delete process.env.SECRETS_MASTER_KEY;
    delete process.env.SECRETS_KEY_VERSION;
  });
});

describe('Phase 1 Core: Owner SMS OTP, Rate Limit & Strict Real SMS Provider Check', () => {
  it('enforces 6-digit OTP verify, max 5 attempts lockout, and atomic rate limit', async () => {
    const mobile = cryptoMod.normalizeIranMobileE164('۰۹۱۲۳۴۵۶۷۸۹');
    assert.equal(mobile, '+989123456789');

    // Strict real key check: without SMS_API_KEY must refuse cleanly
    const smsResp = await smsMod.dispatchRealOtpSms(mobile, '123456');
    assert.equal(smsResp.ok, false);
    assert.equal(smsResp.code, 'PROVIDER_NOT_CONFIGURED');

    // Challenge & 5-attempt lockout
    const ch = authMod.createOtpChallenge(mobile, '203.0.113.10');
    assert.match(ch.otpCode, /^\d{6}$/);
    for (let i = 1; i <= 4; i++) {
      const r = authMod.verifyOtpChallenge(mobile, '000000');
      assert.equal(r.ok, false);
      if (!r.ok) assert.equal(r.reason, 'invalid');
    }
    const fifth = authMod.verifyOtpChallenge(mobile, '000000');
    assert.equal(fifth.ok, false);
    if (!fifth.ok) assert.equal(fifth.reason, 'locked');

    // Even the real code is rejected after 5 failed attempts
    const afterLock = authMod.verifyOtpChallenge(mobile, ch.otpCode);
    assert.equal(afterLock.ok, false);

    // Fresh challenge succeeds once, cannot be reused
    const ch2 = authMod.createOtpChallenge(mobile, '203.0.113.10');
    const okVerify = authMod.verifyOtpChallenge(mobile, ch2.otpCode);
    assert.equal(okVerify.ok, true);
    const replay = authMod.verifyOtpChallenge(mobile, ch2.otpCode);
    assert.equal(replay.ok, false);

    // Atomic SQLite rate limit: 3 allowed, 4th blocked
    const key = `test_otp_bucket_${Date.now()}`;
    assert.equal(dbMod.consumeRateLimit(key, 3, 60_000).allowed, true);
    assert.equal(dbMod.consumeRateLimit(key, 3, 60_000).allowed, true);
    assert.equal(dbMod.consumeRateLimit(key, 3, 60_000).allowed, true);
    assert.equal(dbMod.consumeRateLimit(key, 3, 60_000).allowed, false);
  });
});

describe('Phase 1 Core: Immutable Audit Logs & Phone Masking + Trusted Proxy IP', () => {
  it('masks Iranian phones automatically and blocks UPDATE/DELETE via SQLite triggers', () => {
    dbMod.logAudit({
      actorName: 'تست 09123456789',
      actorRole: 'owner_admin',
      action: 'test_mask_and_immutability',
      details: 'تلفن ثبت‌شده +989351112233 و 09129998877',
      diff: { phone: '09123456789', password: 'secret-value' },
      ip: '198.51.100.7',
    });

    const row = dbMod.db
      .prepare(`SELECT id, actor_name, details, diff_json FROM audit_logs WHERE action = 'test_mask_and_immutability' ORDER BY id DESC LIMIT 1`)
      .get() as { id: number; actor_name: string; details: string; diff_json: string };

    assert.ok(row);
    assert.equal(row.actor_name.includes('09123456789'), false);
    assert.equal(row.details.includes('9351112233'), false);
    assert.equal(row.details.includes('9129998877'), false);
    assert.equal(row.diff_json.includes('secret-value'), false);
    assert.ok(row.diff_json.includes('[REDACTED]'));

    // Immutability triggers MUST abort UPDATE and recent DELETE
    assert.throws(() => {
      dbMod.db.prepare('UPDATE audit_logs SET details = ? WHERE id = ?').run('tampered', row.id);
    }, /AUDIT_LOG_IMMUTABLE/);

    assert.throws(() => {
      dbMod.db.prepare('DELETE FROM audit_logs WHERE id = ?').run(row.id);
    }, /AUDIT_LOG_IMMUTABLE/);
  });

  it('prevents X-Forwarded-For IP spoofing from untrusted peers', () => {
    const spoofedReq = {
      socket: { remoteAddress: '203.0.113.55' },
      headers: { 'x-forwarded-for': '1.2.3.4' },
    } as unknown as import('express').Request;
    assert.equal(mwMod.getClientIp(spoofedReq), '203.0.113.55');

    const trustedProxyReq = {
      socket: { remoteAddress: '127.0.0.1' },
      headers: { 'x-forwarded-for': '198.51.100.22, 127.0.0.1' },
    } as unknown as import('express').Request;
    assert.equal(mwMod.getClientIp(trustedProxyReq), '198.51.100.22');
  });
});
