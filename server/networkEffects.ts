import { NetworkEffectConfig } from '../shared/types.js';

export const NETWORK_PRESETS = {
  off: {
    latencyMs: 0,
    jitterMs: 0,
    packetLossPercent: 0,
    bandwidthLimitKbps: 0
  },
  mild: {
    latencyMs: 150,
    jitterMs: 40,
    packetLossPercent: 3,
    bandwidthLimitKbps: 1500
  },
  moderate: {
    latencyMs: 380,
    jitterMs: 95,
    packetLossPercent: 10,
    bandwidthLimitKbps: 600
  },
  severe: {
    latencyMs: 850,
    jitterMs: 250,
    packetLossPercent: 25,
    bandwidthLimitKbps: 200
  }
} as const;

export class NetworkEffectManager {
  private activeConfigs: Map<string, NetworkEffectConfig> = new Map();

  getConfig(participantId: string): NetworkEffectConfig {
    const config = this.activeConfigs.get(participantId);
    if (config) return config;

    return {
      targetParticipantId: participantId,
      enabled: false,
      latencyMs: 0,
      jitterMs: 0,
      packetLossPercent: 0,
      bandwidthLimitKbps: 0,
      profileName: 'off',
      updatedAt: Date.now()
    };
  }

  applyPreset(participantId: string, presetName: 'mild' | 'moderate' | 'severe' | 'off'): NetworkEffectConfig {
    const preset = NETWORK_PRESETS[presetName];
    const config: NetworkEffectConfig = {
      targetParticipantId: participantId,
      enabled: presetName !== 'off',
      latencyMs: preset.latencyMs,
      jitterMs: preset.jitterMs,
      packetLossPercent: preset.packetLossPercent,
      bandwidthLimitKbps: preset.bandwidthLimitKbps,
      profileName: presetName,
      updatedAt: Date.now()
    };

    if (presetName === 'off') {
      this.activeConfigs.delete(participantId);
    } else {
      this.activeConfigs.set(participantId, config);
    }

    return config;
  }

  updateCustom(participantId: string, updates: Partial<Omit<NetworkEffectConfig, 'targetParticipantId' | 'updatedAt'>>): NetworkEffectConfig {
    const current = this.getConfig(participantId);
    const updated: NetworkEffectConfig = {
      ...current,
      ...updates,
      targetParticipantId: participantId,
      profileName: 'custom',
      updatedAt: Date.now()
    };

    if (!updated.enabled) {
      this.activeConfigs.delete(participantId);
    } else {
      this.activeConfigs.set(participantId, updated);
    }

    return updated;
  }

  resetAll(): void {
    this.activeConfigs.clear();
  }
}

export const networkEffectManager = new NetworkEffectManager();
