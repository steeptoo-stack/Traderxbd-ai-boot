import { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser, getUserByExtensionToken } from '../db/users.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  extensionToken: string;
}

export interface AuthRequest extends Request {
  dbUser?: AuthenticatedUser;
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
      req.dbUser = user;
      return next();
    } catch (error) {
      console.error('Extension token lookup failed:', error);
      return res.status(500).json({ error: 'Authentication service unavailable.' });
    }
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Sign in or provide Extension Sync Key.' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || `${decoded.uid}@traderxbd.local`;
    const dbUser = await getOrCreateUser(decoded.uid, email);
    req.dbUser = dbUser;
    return next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired session token.' });
  }
};
