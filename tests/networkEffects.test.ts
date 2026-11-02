import { describe, it, expect, beforeEach } from 'vitest';
import { NetworkEffectManager, NETWORK_PRESETS } from '../server/networkEffects.js';

describe('NetworkEffectManager & Rehearsal Simulation', () => {
  let manager: NetworkEffectManager;

  beforeEach(() => {
    manager = new NetworkEffectManager();
  });

  it('defaults to disabled / off state', () => {
    const config = manager.getConfig('actor-1');
    expect(config.enabled).toBe(false);
    expect(config.latencyMs).toBe(0);
    expect(config.profileName).toBe('off');
  });

  it('applies calibrated presets (mild, moderate, severe)', () => {
    const severe = manager.applyPreset('actor-1', 'severe');
    expect(severe.enabled).toBe(true);
    expect(severe.latencyMs).toBe(NETWORK_PRESETS.severe.latencyMs);
    expect(severe.packetLossPercent).toBe(NETWORK_PRESETS.severe.packetLossPercent);
    expect(severe.profileName).toBe('severe');

    const config = manager.getConfig('actor-1');
    expect(config.latencyMs).toBe(850);
  });

  it('resets immediately to clean state on command', () => {
    manager.applyPreset('actor-1', 'moderate');
    manager.applyPreset('actor-2', 'severe');

    manager.resetAll();

    expect(manager.getConfig('actor-1').enabled).toBe(false);
    expect(manager.getConfig('actor-2').enabled).toBe(false);
  });
});
