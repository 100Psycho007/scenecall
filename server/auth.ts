import jwt from 'jsonwebtoken';
import { UserRole } from '../shared/types.js';

const JWT_SECRET = process.env.JWT_SECRET || 'scenecall-production-secret-key-2026';
const TOKEN_EXPIRY = '4h'; // Short-lived session token

export interface AuthTokenPayload {
  userId: string;
  name: string;
  role: UserRole;
  roomId?: string;
  isObserver?: boolean;
}

export function generateToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: TOKEN_EXPIRY });
}

export function verifyToken(token: string): AuthTokenPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as AuthTokenPayload;
  } catch (err) {
    return null;
  }
}

export function canControlRecording(role: UserRole): boolean {
  return role === 'director' || role === 'host';
}

export function canApplyNetworkEffects(role: UserRole): boolean {
  return role === 'director';
}

export function canObservePrivately(role: UserRole): boolean {
  return role === 'director' || role === 'observer';
}
