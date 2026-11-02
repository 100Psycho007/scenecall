import { describe, it, expect } from 'vitest';
import { RecordingService } from '../server/recordingService.js';
import { SlateMetadata } from '../shared/types.js';

describe('RecordingService & Multi-Track Take Synchronization', () => {
  it('starts a take only with consenting participants', () => {
    const service = new RecordingService();
    const slate: SlateMetadata = {
      scene: 'Scene-12',
      take: 1,
      director: 'Director Greta',
      production: 'Film Studio A',
      timestamp: Date.now()
    };

    const participants = [
      { id: 'actor-1', name: 'Alice', role: 'actor' as const, isConsented: true },
      { id: 'actor-2', name: 'Bob', role: 'actor' as const, isConsented: false }, // did not consent
      { id: 'actor-3', name: 'Charlie', role: 'actor' as const, isConsented: true }
    ];

    const session = service.startTake('room-1', slate, participants);
    expect(session.isActive).toBe(true);
    expect(session.tracks.length).toBe(2);
    expect(session.tracks.map(t => t.participantId)).toEqual(['actor-1', 'actor-3']);
  });

  it('stops a take and computes track duration', () => {
    const service = new RecordingService();
    const slate: SlateMetadata = {
      scene: 'Scene-12',
      take: 2,
      director: 'Director Greta',
      production: 'Film Studio A',
      timestamp: Date.now()
    };

    const session = service.startTake('room-1', slate, [
      { id: 'actor-1', name: 'Alice', role: 'actor' as const, isConsented: true }
    ]);

    const stopped = service.stopTake(session.takeId);
    expect(stopped?.isActive).toBe(false);
    expect(stopped?.endTime).toBeGreaterThanOrEqual(session.startTime);
    expect(stopped?.tracks[0].durationMs).toBeGreaterThanOrEqual(0);
  });
});
