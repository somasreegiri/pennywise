import type { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { deleteOne, findOne, insertOne, nowStr, updateOne } from '../db/database.ts';
import { sha256 } from '../security/crypto.ts';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'user' | 'banking_reviewer' | 'super_admin';
  mfaEnabled: boolean;
  onboardingCompleted: boolean;
  emailVerified: boolean;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const SESSION_COOKIE_NAME = 'pw_session';

export function setSessionCookie(res: Response, rawToken: string, maxAgeMs: number): void {
  const isSecureContext =
    process.env.NODE_ENV === 'production' ||
    Boolean(process.env.APP_URL?.startsWith('https://'));

  const parts = [
    `${SESSION_COOKIE_NAME}=${rawToken}`,
    'Path=/',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
    'HttpOnly',
    isSecureContext ? 'Secure' : '',
    isSecureContext ? 'SameSite=None' : 'SameSite=Lax',
    isSecureContext ? 'Partitioned' : '',
  ].filter(Boolean);

  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response): void {
  const isSecureContext =
    process.env.NODE_ENV === 'production' ||
    Boolean(process.env.APP_URL?.startsWith('https://'));

  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    isSecureContext ? 'Secure' : '',
    isSecureContext ? 'SameSite=None' : 'SameSite=Lax',
    isSecureContext ? 'Partitioned' : '',
  ].filter(Boolean);

  res.setHeader('Set-Cookie', parts.join('; '));
}

export function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string') {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
}

export function logSecurityEvent(
  userId: string | null,
  eventType: string,
  req: Request,
  metadata: Record<string, unknown> = {}
): void {
  // Non-blocking audit write
  insertOne('security_events', {
    user_id: userId,
    event_type: eventType,
    ip_address: getClientIp(req),
    user_agent: String(req.headers['user-agent'] || '').slice(0, 200),
    metadata_json: JSON.stringify(metadata),
  }).catch(() => {});
}

export function createNotification(
  userId: string,
  type: string,
  title: string,
  message: string
): void {
  // Non-blocking notification insert
  insertOne('notifications', { user_id: userId, type, title, message }).catch(() => {});
}

function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.length >= 32) return token;
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length >= 32) {
    return cookieToken;
  }
  return null;
}

export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  // If using Authorization: Bearer exclusively without cookies, CSRF doesn't apply;
  // for cookie-based mutations, enforce custom header or matching Origin.
  const hasCustomHeader = req.headers['x-requested-with'] === 'PennyWise-Client';
  if (hasCustomHeader) {
    return next();
  }
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        return next();
      }
    } catch {
      // fall through to 403
    }
  }
  res.status(403).json({ error: 'CSRF validation failed. Please reload and retry.' });
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const rawToken = extractSessionToken(req);
  if (!rawToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const tokenHash = sha256(rawToken);
  const session = await findOne('sessions', { token_hash: tokenHash });
  const user = session ? await findOne('users', { id: session.user_id }) : null;

  if (!session || !user) {
    res.status(401).json({ error: 'Session is invalid or has expired.' });
    return;
  }

  if (new Date(session.expires_at).getTime() <= Date.now()) {
    await deleteOne('sessions', { id: session.id });
    clearSessionCookie(res);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  await updateOne('sessions', { id: session.id }, { last_active_at: nowStr() });

  req.user = {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    mfaEnabled: Boolean(user.mfa_enabled),
    onboardingCompleted: Boolean(user.onboarding_completed),
    emailVerified: Boolean(user.email_verified),
    sessionId: session.id,
  };

  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.user.role !== 'super_admin' && req.user.role !== 'banking_reviewer') {
    logSecurityEvent(req.user.id, 'unauthorized_admin_attempt', req, { path: req.originalUrl });
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait a few minutes and try again.' },
});

export const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI request limit reached. Please pause briefly before sending another question.' },
});

export const apiRateLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Rate limit exceeded. Please slow down.' },
});
