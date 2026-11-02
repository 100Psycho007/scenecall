import { describe, it, expect, beforeEach } from 'vitest';
import { RoomManager } from '../server/roomManager.js';

describe('RoomManager & Observer Privacy', () => {
  let manager: RoomManager;

  beforeEach(() => {
    manager = new RoomManager();
  });

  it('creates and manages room lifecycle', () => {
    const room = manager.getOrCreateRoom('scene-4-room', 'Scene 4 Shoot', 'director-1');
    expect(room.id).toBe('scene-4-room');
    expect(manager.getRoom('scene-4-room')).toBeDefined();
  });

  it('correctly filters observers from on-camera participant grid', () => {
    manager.getOrCreateRoom('scene-4-room', 'Scene 4 Shoot', 'director-1');

    // Add 2 actors
    manager.addParticipant('scene-4-room', {
      id: 'actor-1',
      name: 'Alice',
      avatar: '',
      role: 'actor',
      isAudioMuted: false,
      isVideoMuted: false,
      isSpeaking: false,
      audioLevel: 0,
      isRecordingConsented: true,
      isRecordingActive: false,
      isObserver: false,
      networkQuality: 'excellent'
    });

    manager.addParticipant('scene-4-room', {
      id: 'actor-2',
      name: 'Bob',
      avatar: '',
      role: 'actor',
      isAudioMuted: false,
      isVideoMuted: false,
      isSpeaking: false,
      audioLevel: 0,
      isRecordingConsented: true,
      isRecordingActive: false,
      isObserver: false,
      networkQuality: 'excellent'
    });

    // Add private director observer
    manager.addParticipant('scene-4-room', {
      id: 'director-1',
      name: 'Director Nolan',
      avatar: '',
      role: 'director',
      isAudioMuted: true,
      isVideoMuted: true,
      isSpeaking: false,
      audioLevel: 0,
      isRecordingConsented: true,
      isRecordingActive: false,
      isObserver: true,
      networkQuality: 'excellent'
    });

    // When includeObservers is false (actor view), only actors appear
    const actorView = manager.getParticipants('scene-4-room', false);
    expect(actorView.length).toBe(2);
    expect(actorView.map(p => p.id)).toEqual(['actor-1', 'actor-2']);

    // When includeObservers is true (director console view), all 3 appear
    const directorView = manager.getParticipants('scene-4-room', true);
    expect(directorView.length).toBe(3);
  });
});
