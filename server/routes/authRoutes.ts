import { z } from 'zod';
import {
  col,
  countDocs,
  deleteMany,
  deleteOne,
  deleteUserCascade,
  findMany,
  findOne,
  insertOne,
  isDuplicateKeyError,
  nowStr,
  updateOne,
} from '../db/database.ts';
import { createRouter } from '../utils/asyncRouter.ts';
import {
  generateId,
  generateRecoveryCodes,
  generateSecureToken,
  generateTotpSecret,
  hashPassword,
  sha256,
  verifyPassword,
  verifyTotpCode,
} from '../security/crypto.ts';
import {
  authRateLimiter,
  clearSessionCookie,
  createNotification,
  getClientIp,
  logSecurityEvent,
  requireAuth,
  setSessionCookie,
} from '../middleware/auth.ts';

const router = createRouter();
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const registerSchema = z.object({
  email: z.string().trim().email().max(160),
  fullName: z.string().trim().min(2).max(100),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must include a letter.')
    .regex(/[0-9]/, 'Password must include a number.'),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
  totpCode: z.string().trim().optional(),
  recoveryCode: z.string().trim().optional(),
});

async function createUserSession(userId: string, req: Parameters<typeof getClientIp>[0]) {
  const rawToken = generateSecureToken(32);
  const tokenHash = sha256(rawToken);
  const sessionId = generateId();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await insertOne('sessions', {
    id: sessionId,
    user_id: userId,
    token_hash: tokenHash,
    user_agent: String(req.headers['user-agent'] || '').slice(0, 200),
    ip_address: getClientIp(req),
    expires_at: expiresAt,
  });

  return { rawToken, sessionId, expiresAt };
}

async function getUserPayload(userId: string) {
  const user = await findOne('users', { id: userId });
  if (!user) return null;

  const prefs = await findOne('user_preferences', { user_id: userId });
  const adminCount = await countDocs('users', { role: 'super_admin' });

  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    emailVerified: Boolean(user.email_verified),
    mfaEnabled: Boolean(user.mfa_enabled),
    onboardingCompleted: Boolean(user.onboarding_completed),
    createdAt: user.created_at,
    canClaimFirstAdmin: adminCount === 0 && !process.env.ADMIN_BOOTSTRAP_SECRET,
    hasEnvAdminSecret: Boolean(process.env.ADMIN_BOOTSTRAP_SECRET),
    preferences: prefs
      ? {
          userType: prefs.user_type,
          livingSituation: prefs.living_situation,
          monthlyIncomeRange: prefs.monthly_income_range,
          budgetPeriod: prefs.budget_period,
          primaryGoals: JSON.parse(String(prefs.primary_goals_json || '[]')),
          currency: prefs.currency,
          notifyBudgetAlerts: Boolean(prefs.notify_budget_alerts),
          notifySavingsMilestones: Boolean(prefs.notify_savings_milestones),
          notifyUpcomingPayments: Boolean(prefs.notify_upcoming_payments),
          notifySecurityEvents: Boolean(prefs.notify_security_events),
        }
      : null,
  };
}

router.post('/register', authRateLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await findOne('users', { email });
  if (existing) {
    // Generic message to minimize account enumeration
    res.status(409).json({
      error: 'Unable to complete registration with that email. Try signing in or resetting your password.',
    });
    return;
  }

  const userId = generateId();
  const passwordHash = hashPassword(parsed.data.password);

  try {
    await insertOne('users', {
      id: userId,
      email,
      full_name: parsed.data.fullName,
      password_hash: passwordHash,
      role: 'user',
      email_verified: 1,
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      res.status(409).json({
        error: 'Unable to complete registration with that email. Try signing in or resetting your password.',
      });
      return;
    }
    throw err;
  }
  await insertOne('user_preferences', { user_id: userId });

  const session = await createUserSession(userId, req);
  setSessionCookie(res, session.rawToken, SESSION_TTL_MS);
  logSecurityEvent(userId, 'account_registered', req);
  createNotification(
    userId,
    'security',
    'Welcome to PennyWise',
    'Your account is active. Start by recording your monthly allowance and exploring verified Indian banking products.'
  );

  res.status(201).json({
    token: session.rawToken,
    user: await getUserPayload(userId),
  });
});

router.post('/login', authRateLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email and password.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const user = await findOne('users', { email });

  if (!user) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    res.status(429).json({
      error: 'Account temporarily locked after repeated failed attempts. Please wait 15 minutes.',
    });
    return;
  }

  const valid = verifyPassword(parsed.data.password, user.password_hash);
  if (!valid) {
    const attempts = user.failed_login_attempts + 1;
    const lockUntil =
      attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
    await updateOne('users', { id: user.id }, { failed_login_attempts: attempts, locked_until: lockUntil });
    logSecurityEvent(user.id, 'login_failed', req, { attempts });
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  // MFA challenge check
  if (user.mfa_enabled && user.mfa_secret) {
    const { totpCode, recoveryCode } = parsed.data;
    if (!totpCode && !recoveryCode) {
      res.status(200).json({
        mfaRequired: true,
        message: 'Enter the 6-digit code from your authenticator app or a recovery code.',
      });
      return;
    }

    let mfaPassed = false;
    if (totpCode && verifyTotpCode(user.mfa_secret, totpCode)) {
      mfaPassed = true;
    } else if (recoveryCode && user.recovery_codes_json) {
      const hashedCodes = JSON.parse(user.recovery_codes_json) as string[];
      const targetHash = sha256(recoveryCode.trim().toUpperCase());
      const idx = hashedCodes.indexOf(targetHash);
      if (idx !== -1) {
        hashedCodes.splice(idx, 1);
        await updateOne('users', { id: user.id }, { recovery_codes_json: JSON.stringify(hashedCodes) });
        mfaPassed = true;
        logSecurityEvent(user.id, 'mfa_recovery_code_used', req);
      }
    }

    if (!mfaPassed) {
      logSecurityEvent(user.id, 'mfa_failed', req);
      res.status(401).json({ error: 'Invalid authentication or recovery code.' });
      return;
    }
  }

  // Reset failed counter and rotate/issue new session
  await updateOne('users', { id: user.id }, { failed_login_attempts: 0, locked_until: null });

  const session = await createUserSession(user.id, req);
  setSessionCookie(res, session.rawToken, SESSION_TTL_MS);
  logSecurityEvent(user.id, 'login_success', req);

  res.json({
    token: session.rawToken,
    user: await getUserPayload(user.id),
  });
});

router.post('/logout', requireAuth, async (req, res) => {
  await deleteOne('sessions', { id: req.user!.sessionId, user_id: req.user!.id });
  clearSessionCookie(res);
  logSecurityEvent(req.user!.id, 'logout', req);
  res.json({ ok: true });
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: await getUserPayload(req.user!.id) });
});

router.put('/preferences', requireAuth, async (req, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2).max(100).optional(),
    userType: z.enum(['student', 'recent_graduate', 'working_professional']).optional(),
    livingSituation: z.enum(['hostel', 'pg', 'home', 'rented_flat']).optional(),
    monthlyIncomeRange: z.string().trim().max(40).optional(),
    budgetPeriod: z.enum(['monthly', 'semester']).optional(),
    primaryGoals: z.array(z.string().trim().max(50)).max(6).optional(),
    notifyBudgetAlerts: z.boolean().optional(),
    notifySavingsMilestones: z.boolean().optional(),
    notifyUpcomingPayments: z.boolean().optional(),
    notifySecurityEvents: z.boolean().optional(),
    onboardingCompleted: z.boolean().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preference settings.' });
    return;
  }

  const d = parsed.data;
  const userId = req.user!.id;

  if (d.fullName) {
    await updateOne('users', { id: userId }, { full_name: d.fullName });
  }
  if (typeof d.onboardingCompleted === 'boolean') {
    await updateOne('users', { id: userId }, { onboarding_completed: d.onboardingCompleted ? 1 : 0 });
  }

  const existingPrefs = await findOne('user_preferences', { user_id: userId });
  if (!existingPrefs) {
    await insertOne('user_preferences', { user_id: userId });
  }

  const flag = (v: boolean | undefined) => (typeof v === 'boolean' ? (v ? 1 : 0) : undefined);
  const patch: Record<string, unknown> = {
    user_type: d.userType,
    living_situation: d.livingSituation,
    monthly_income_range: d.monthlyIncomeRange,
    budget_period: d.budgetPeriod,
    primary_goals_json: d.primaryGoals ? JSON.stringify(d.primaryGoals) : undefined,
    notify_budget_alerts: flag(d.notifyBudgetAlerts),
    notify_savings_milestones: flag(d.notifySavingsMilestones),
    notify_upcoming_payments: flag(d.notifyUpcomingPayments),
    notify_security_events: flag(d.notifySecurityEvents),
  };
  for (const k of Object.keys(patch)) if (patch[k] === undefined) delete patch[k];
  await updateOne('user_preferences', { user_id: userId }, { ...patch, updated_at: nowStr() });

  res.json({ user: await getUserPayload(userId) });
});

router.post('/password-change', requireAuth, async (req, res) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters.')
      .max(128)
      .regex(/[A-Za-z]/, 'Must include a letter.')
      .regex(/[0-9]/, 'Must include a number.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password input.' });
    return;
  }

  const row = (await findOne('users', { id: req.user!.id }))!;

  if (!verifyPassword(parsed.data.currentPassword, row.password_hash)) {
    logSecurityEvent(req.user!.id, 'password_change_failed_reauth', req);
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const newHash = hashPassword(parsed.data.newPassword);
  await updateOne('users', { id: req.user!.id }, { password_hash: newHash });
  // Revoke all existing sessions on password change
  await deleteMany('sessions', { user_id: req.user!.id });

  const rotated = await createUserSession(req.user!.id, req);
  setSessionCookie(res, rotated.rawToken, SESSION_TTL_MS);
  logSecurityEvent(req.user!.id, 'password_changed', req);
  createNotification(
    req.user!.id,
    'security',
    'Password updated',
    'Your password was changed and other active sessions were signed out.'
  );

  res.json({ ok: true, token: rotated.rawToken });
});

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must be at most 128 characters.')
  .regex(/[A-Za-z]/, 'Password must include at least one letter.')
  .regex(/[0-9]/, 'Password must include at least one number.');

// Single-use expiring password reset flow (dev fallback when no SMTP server is configured; production supports MFA backup recovery codes)
router.post('/password-reset/request', authRateLimiter, async (req, res) => {
  const schema = z.object({ email: z.string().trim().email() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const emailDeliveryConfigured = false;
  const user = await findOne('users', { email });

  let devResetToken: string | undefined;
  if (user) {
    const rawToken = generateSecureToken(24);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    await insertOne('password_resets', {
      user_id: user.id,
      token_hash: sha256(rawToken),
      expires_at: expiresAt,
      used_at: null,
    });
    logSecurityEvent(user.id, 'password_reset_requested', req);
    if (process.env.NODE_ENV !== 'production') {
      devResetToken = rawToken;
    }
  }

  if (devResetToken) {
    res.json({
      ok: true,
      emailDeliveryConfigured,
      message:
        'A single-use 15-minute reset token has been generated for this development preview.',
      devModeNotice:
        'Development preview fallback (no email server configured): use this pre-filled token within 15 minutes.',
      devResetToken,
    });
    return;
  }

  res.json({
    ok: true,
    emailDeliveryConfigured,
    message: emailDeliveryConfigured
      ? 'If an account exists for that email, a single-use 15-minute reset token has been sent.'
      : 'Email password reset is not configured on this server. If you enabled two-factor authentication, reset below with a backup recovery code — or create a new account if you have not registered on this site yet.',
  });
});

router.post('/password-reset/confirm', authRateLimiter, async (req, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
    string,
    unknown
  >;

  const passwordCheck = strongPasswordSchema.safeParse(body.newPassword);
  if (!passwordCheck.success) {
    res.status(400).json({
      error:
        passwordCheck.error.issues[0]?.message ||
        'Password must be at least 8 characters and include a letter and a number.',
    });
    return;
  }
  const newPassword = passwordCheck.data;

  // Path A: Reset using a single-use MFA backup recovery code
  if (typeof body.recoveryCode === 'string' && body.recoveryCode.trim().length > 0) {
    const recoverySchema = z.object({
      email: z.string().trim().email('Enter a valid email address.'),
      recoveryCode: z.string().trim().min(4, 'Enter a valid backup recovery code.'),
    });
    const parsedRecovery = recoverySchema.safeParse({
      email: body.email,
      recoveryCode: body.recoveryCode,
    });
    if (!parsedRecovery.success) {
      res.status(400).json({
        error: parsedRecovery.error.issues[0]?.message || 'Enter your email and recovery code.',
      });
      return;
    }

    const email = parsedRecovery.data.email.toLowerCase();
    const user = await findOne('users', { email });

    let hashedCodes: string[] = [];
    if (user?.recovery_codes_json) {
      try {
        const decoded = JSON.parse(user.recovery_codes_json);
        if (Array.isArray(decoded)) {
          hashedCodes = decoded.filter((c): c is string => typeof c === 'string');
        }
      } catch {
        hashedCodes = [];
      }
    }

    const targetHash = sha256(parsedRecovery.data.recoveryCode.toUpperCase());
    const matchIndex = hashedCodes.indexOf(targetHash);

    if (!user || matchIndex === -1) {
      if (user) {
        logSecurityEvent(user.id, 'password_reset_recovery_failed', req);
      }
      res.status(400).json({
        error: 'Invalid email or backup recovery code. Recovery codes are single-use.',
      });
      return;
    }

    hashedCodes.splice(matchIndex, 1);
    await updateOne('users', { id: user.id }, {
      password_hash: hashPassword(newPassword),
      recovery_codes_json: JSON.stringify(hashedCodes),
      failed_login_attempts: 0,
      locked_until: null,
    });
    await deleteMany('sessions', { user_id: user.id });

    logSecurityEvent(user.id, 'password_reset_via_recovery_code', req);
    createNotification(
      user.id,
      'security',
      'Password reset completed',
      'Your password was reset using a backup recovery code and all previous sessions were signed out.'
    );
    res.json({ ok: true, message: 'Password updated. Please sign in with your new password.' });
    return;
  }

  // Path B: Reset using a single-use expiring reset token
  const tokenCheck = z
    .string()
    .trim()
    .min(20, 'Please enter the full single-use reset token (at least 20 characters).')
    .max(256, 'Reset token is invalid.')
    .safeParse(body.token);

  if (!tokenCheck.success) {
    res.status(400).json({
      error:
        tokenCheck.error.issues[0]?.message ||
        'Provide a valid reset token or MFA backup recovery code.',
    });
    return;
  }

  const resetRow = await findOne('password_resets', { token_hash: sha256(tokenCheck.data) });

  if (!resetRow || resetRow.used_at || new Date(resetRow.expires_at).getTime() <= Date.now()) {
    res.status(400).json({ error: 'Reset token is invalid or expired.' });
    return;
  }

  // Atomic single-use consume: only one request can flip used_at from null
  const consumeResult = await col('password_resets').updateOne(
    { id: resetRow.id, used_at: null },
    { $set: { used_at: nowStr() } }
  );
  const consumed = consumeResult.modifiedCount === 1;
  if (consumed) {
    await updateOne('users', { id: resetRow.user_id }, {
      password_hash: hashPassword(newPassword),
      failed_login_attempts: 0,
      locked_until: null,
    });
    await deleteMany('sessions', { user_id: resetRow.user_id });
  }

  if (!consumed) {
    res.status(400).json({ error: 'Reset token has already been used.' });
    return;
  }

  logSecurityEvent(resetRow.user_id, 'password_reset_completed', req);
  res.json({ ok: true, message: 'Password updated. Please sign in with your new password.' });
});

// TOTP MFA Setup & Verification
router.post('/mfa/setup', requireAuth, async (req, res) => {
  const secret = generateTotpSecret(20);
  await updateOne('users', { id: req.user!.id }, { mfa_pending_secret: secret });
  const issuer = encodeURIComponent('PennyWise');
  const account = encodeURIComponent(req.user!.email);
  const otpauthUrl = `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
  res.json({ secret, otpauthUrl });
});

router.post('/mfa/verify-enable', requireAuth, async (req, res) => {
  const schema = z.object({ code: z.string().trim().regex(/^\d{6}$/) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter the 6-digit authenticator code.' });
    return;
  }

  const row = (await findOne('users', { id: req.user!.id }))!;

  if (!row.mfa_pending_secret || !verifyTotpCode(row.mfa_pending_secret, parsed.data.code)) {
    res.status(400).json({ error: 'Verification code did not match. Check device time and retry.' });
    return;
  }

  const recoveryCodes = generateRecoveryCodes(6);
  const hashedCodes = recoveryCodes.map((c) => sha256(c));

  await updateOne('users', { id: req.user!.id }, {
    mfa_enabled: 1,
    mfa_secret: row.mfa_pending_secret,
    mfa_pending_secret: null,
    recovery_codes_json: JSON.stringify(hashedCodes),
  });

  logSecurityEvent(req.user!.id, 'mfa_enabled', req);
  createNotification(
    req.user!.id,
    'security',
    'Two-factor authentication enabled',
    'Store your 6 single-use recovery codes in a safe place.'
  );

  res.json({ ok: true, recoveryCodes, user: await getUserPayload(req.user!.id) });
});

router.post('/mfa/disable', requireAuth, async (req, res) => {
  const schema = z.object({ password: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Password confirmation is required.' });
    return;
  }

  const row = (await findOne('users', { id: req.user!.id }))!;
  if (!verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Password is incorrect.' });
    return;
  }

  await updateOne('users', { id: req.user!.id }, {
    mfa_enabled: 0,
    mfa_secret: null,
    recovery_codes_json: null,
  });
  logSecurityEvent(req.user!.id, 'mfa_disabled', req);
  res.json({ ok: true, user: await getUserPayload(req.user!.id) });
});

// Sessions & Security History
router.get('/sessions', requireAuth, async (req, res) => {
  const sessionProjection = ['id', 'user_agent', 'ip_address', 'expires_at', 'last_active_at', 'created_at'];
  const pick = (r: Record<string, any>, keys: string[]) =>
    Object.fromEntries(keys.map((k) => [k, r[k] ?? null]));

  const sessions = (
    await findMany('sessions', { user_id: req.user!.id }, { sort: { last_active_at: -1 } })
  ).map((r) => pick(r, sessionProjection));

  const events = (
    await findMany('security_events', { user_id: req.user!.id }, { sort: { created_at: -1 }, limit: 20 })
  ).map((r) => pick(r, ['id', 'event_type', 'ip_address', 'user_agent', 'created_at']));

  res.json({
    sessions: sessions.map((s) => ({
      ...s,
      isCurrent: s.id === req.user!.sessionId,
    })),
    securityEvents: events,
  });
});

router.delete('/sessions/:id', requireAuth, async (req, res) => {
  const targetId = String(req.params.id);
  await deleteOne('sessions', { id: targetId, user_id: req.user!.id });
  logSecurityEvent(req.user!.id, 'session_revoked', req, { sessionId: targetId });
  res.json({ ok: true });
});

router.post('/sessions/revoke-others', requireAuth, async (req, res) => {
  await deleteMany('sessions', { user_id: req.user!.id, id: { $ne: req.user!.sessionId } });
  logSecurityEvent(req.user!.id, 'other_sessions_revoked', req);
  res.json({ ok: true });
});

// Secure First-Run Admin Bootstrap or Env Passcode Elevation
router.post('/admin-bootstrap', requireAuth, async (req, res) => {
  const schema = z.object({
    password: z.string().min(1),
    secret: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Password confirmation is required.' });
    return;
  }

  // Step-up reauthentication
  const userRow = (await findOne('users', { id: req.user!.id }))!;

  if (!verifyPassword(parsed.data.password, userRow.password_hash)) {
    logSecurityEvent(req.user!.id, 'admin_claim_failed_reauth', req);
    res.status(401).json({ error: 'Account password verification failed.' });
    return;
  }

  const envSecret = process.env.ADMIN_BOOTSTRAP_SECRET?.trim();
  if (envSecret) {
    if (!parsed.data.secret || parsed.data.secret !== envSecret) {
      logSecurityEvent(req.user!.id, 'admin_claim_invalid_secret', req);
      res.status(403).json({ error: 'Invalid administrator bootstrap secret.' });
      return;
    }
  } else {
    // First-run atomic check: only allow claim if zero super_admins exist yet
    const existingAdminCount = await countDocs('users', { role: 'super_admin' });
    if (existingAdminCount > 0) {
      res.status(403).json({
        error: 'A Super Administrator already exists. Ask an existing Super Admin to grant access.',
      });
      return;
    }
  }

  await updateOne('users', { id: req.user!.id }, { role: 'super_admin' });
  await insertOne('admin_audit_logs', {
    admin_user_id: req.user!.id,
    action: 'admin_role_claimed',
    target_type: 'user',
    target_id: req.user!.id,
    details_json: JSON.stringify({ viaEnvSecret: Boolean(envSecret) }),
  });
  // Rotate session on privilege change
  await deleteOne('sessions', { id: req.user!.sessionId });

  const rotated = await createUserSession(req.user!.id, req);
  setSessionCookie(res, rotated.rawToken, SESSION_TTL_MS);
  logSecurityEvent(req.user!.id, 'privilege_elevated_super_admin', req);

  res.json({
    ok: true,
    token: rotated.rawToken,
    user: await getUserPayload(req.user!.id),
  });
});

router.delete('/account', requireAuth, async (req, res) => {
  const schema = z.object({ password: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Confirm your password to delete your account.' });
    return;
  }

  const row = (await findOne('users', { id: req.user!.id }))!;

  if (!verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Password confirmation failed.' });
    return;
  }

  await deleteUserCascade(req.user!.id);
  clearSessionCookie(res);
  res.json({ ok: true });
});

export default router;
