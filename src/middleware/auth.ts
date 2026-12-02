import { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { AdminTokenPayload, verifyAdminToken } from '../lib/admin-auth.ts';
import { getUserByExtensionToken, upsertUserOnAuth } from '../db/users.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  authProvider: string;
  emailVerified: boolean;
  isSuspended: boolean;
  suspendedReason: string;
  extensionToken: string;
  createdAt: Date;
  lastLoginAt: Date;
}

export interface AuthRequest extends Request {
  dbUser?: AuthenticatedUser;
  firebaseDecoded?: {
    uid: string;
    email: string;
    fullName: string;
    authProvider: string;
    emailVerified: boolean;
  };
}

export interface AdminRequest extends Request {
  adminSession?: AdminTokenPayload;
}

export const requireAuthOrExtension = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  const extensionKey = req.headers['x-traderxbd-key'];

  if (typeof extensionKey === 'string' && extensionKey.trim().length > 0) {
    try {
      const user = await getUserByExtensionToken(extensionKey.trim());
      if (!user) {
        return res.status(401).json({ error: 'Invalid TraderXBD Extension Sync Key.' });
      }
      if (!user.emailVerified) {
        return res.status(403).json({
          error: 'Email verification is required before using the TraderXBD Extension.',
          code: 'auth/email-not-verified',
        });
      }
      if (user.isSuspended) {
        return res.status(403).json({
          error: 'This TraderXBD account has been suspended by an administrator.',
          code: 'auth/account-suspended',
          reason: user.suspendedReason,
        });
      }
      req.dbUser = user;
      return next();
    } catch (error) {
      console.error('Extension token lookup failed:', error);
      return res.status(500).json({ error: 'Authentication service unavailable.' });
    }
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res
      .status(401)
      .json({ error: 'Unauthorized: Sign in or provide Extension Sync Key.' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || '';
    if (!email) {
      return res
        .status(400)
        .json({ error: 'Authenticated account must include a valid email address.' });
    }

    const emailVerified = Boolean(decoded.email_verified);
    if (!emailVerified) {
      return res.status(403).json({
        error: 'Please verify your email address before accessing TraderXBD AI BOT.',
        code: 'auth/email-not-verified',
      });
    }

    const signInProvider =
      typeof decoded.firebase?.sign_in_provider === 'string'
        ? decoded.firebase.sign_in_provider
        : 'password';
    const fullName = typeof decoded.name === 'string' ? decoded.name : '';

    const dbUser = await upsertUserOnAuth({
      uid: decoded.uid,
      email,
      fullName,
      authProvider: signInProvider,
      emailVerified: true,
    });

    if (dbUser.isSuspended) {
      return res.status(403).json({
        error: dbUser.suspendedReason
          ? `Account suspended: ${dbUser.suspendedReason}`
          : 'Your account has been suspended by an administrator.',
        code: 'auth/account-suspended',
        reason: dbUser.suspendedReason,
      });
    }

    req.dbUser = dbUser;
    return next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res
      .status(401)
      .json({ error: 'Unauthorized: Invalid or expired session token.' });
  }
};

export const requireFirebaseTokenForSync = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing Firebase token.' });
  }
  const token = authHeader.split('Bearer ')[1];
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || '';
    if (!email) {
      return res.status(400).json({ error: 'Account email is required.' });
    }
    const signInProvider =
      typeof decoded.firebase?.sign_in_provider === 'string'
        ? decoded.firebase.sign_in_provider
        : 'password';
    req.firebaseDecoded = {
      uid: decoded.uid,
      email,
      fullName: typeof decoded.name === 'string' ? decoded.name : '',
      authProvider: signInProvider,
      emailVerified: Boolean(decoded.email_verified),
    };
    return next();
  } catch (error) {
    console.error('Error verifying Firebase token during profile sync:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired token.' });
  }
};

export const requireSuperAdmin = (
  req: AdminRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Super Admin authentication required.' });
  }
  const token = authHeader.split('Bearer ')[1];
  const session = verifyAdminToken(token);
  if (!session) {
    return res.status(401).json({ error: 'Invalid or expired Super Admin session.' });
  }
  req.adminSession = session;
  return next();
};
