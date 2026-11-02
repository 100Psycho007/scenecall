import { describe, it, expect } from 'vitest';
import { generateToken, verifyToken, canControlRecording, canApplyNetworkEffects, canObservePrivately } from '../server/auth.js';

describe('Auth Service & Role Enforcement', () => {
  it('generates and verifies short-lived tokens', () => {
    const token = generateToken({
      userId: 'user-123',
      name: 'Director Nolan',
      role: 'director'
    });

    expect(typeof token).toBe('string');
    const payload = verifyToken(token);
    expect(payload).not.toBeNull();
    expect(payload?.userId).toBe('user-123');
    expect(payload?.role).toBe('director');
  });

  it('rejects invalid or tampered tokens', () => {
    const invalid = verifyToken('not-a-valid-jwt-token');
    expect(invalid).toBeNull();
  });

  it('enforces role authorization for film production actions', () => {
    expect(canControlRecording('director')).toBe(true);
    expect(canControlRecording('host')).toBe(true);
    expect(canControlRecording('actor')).toBe(false);
    expect(canControlRecording('observer')).toBe(false);

    expect(canApplyNetworkEffects('director')).toBe(true);
    expect(canApplyNetworkEffects('actor')).toBe(false);
    expect(canApplyNetworkEffects('observer')).toBe(false);

    expect(canObservePrivately('director')).toBe(true);
    expect(canObservePrivately('observer')).toBe(true);
    expect(canObservePrivately('actor')).toBe(false);
  });
});
