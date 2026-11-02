import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { SignalingServer } from '../server/signaling.js';
import { generateToken } from '../server/auth.js';
import { roomManager } from '../server/roomManager.js';
import { recordingService } from '../server/recordingService.js';
import { networkEffectManager } from '../server/networkEffects.js';
import { SlateMetadata } from '../shared/types.js';

describe('End-to-End Signaling & Room Integration', () => {
  let server: http.Server;
  let wss: WebSocketServer;
  let port: number;
  let signalingServer: SignalingServer;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    server = http.createServer(app);
    wss = new WebSocketServer({ server });
    signalingServer = new SignalingServer();

    wss.on('connection', (ws) => {
      signalingServer.handleConnection(ws);
    });

    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address() as any;
        port = addr.port;
        resolve();
      });
    });
  });

  afterAll(async () => {
    for (const client of wss.clients) {
      client.terminate();
    }
    await new Promise<void>((resolve) => {
      wss.close(() => {
        server.close(() => resolve());
      });
    });
  });

  it('connects 2 clients, exchanges signaling, synchronizes take recording, and updates network effects', async () => {
    const directorToken = generateToken({
      userId: 'dir-1',
      name: 'Director Nolan',
      role: 'director'
    });

    const actorToken = generateToken({
      userId: 'actor-1',
      name: 'Emma Vance',
      role: 'actor'
    });

    const wsUrl = `ws://localhost:${port}`;
    const wsDirector = new WebSocket(wsUrl);
    const wsActor = new WebSocket(wsUrl);

    await Promise.all([
      new Promise(res => wsDirector.on('open', res)),
      new Promise(res => wsActor.on('open', res))
    ]);

    // Track messages
    const directorMessages: any[] = [];
    const actorMessages: any[] = [];

    wsDirector.on('message', (data) => directorMessages.push(JSON.parse(data.toString())));
    wsActor.on('message', (data) => actorMessages.push(JSON.parse(data.toString())));

    // 1. Director joins room
    wsDirector.send(JSON.stringify({
      type: 'join-room',
      roomId: 'test-room-1',
      data: {
        token: directorToken,
        participant: {
          id: 'dir-1',
          name: 'Director Nolan',
          role: 'director',
          isAudioMuted: false,
          isVideoMuted: false,
          isSpeaking: false,
          audioLevel: 0,
          isRecordingConsented: true,
          isRecordingActive: false,
          isObserver: false,
          networkQuality: 'excellent'
        }
      }
    }));

    // 2. Actor joins room
    wsActor.send(JSON.stringify({
      type: 'join-room',
      roomId: 'test-room-1',
      data: {
        token: actorToken,
        participant: {
          id: 'actor-1',
          name: 'Emma Vance',
          role: 'actor',
          isAudioMuted: false,
          isVideoMuted: false,
          isSpeaking: false,
          audioLevel: 0,
          isRecordingConsented: true,
          isRecordingActive: false,
          isObserver: false,
          networkQuality: 'excellent'
        }
      }
    }));

    // Wait for join propagation
    await new Promise(r => setTimeout(r, 200));

    // Verify room state
    const participants = roomManager.getParticipants('test-room-1', true);
    expect(participants.length).toBe(2);

    // 3. Director starts a synchronized take
    const slate: SlateMetadata = {
      scene: 'Scene 4',
      take: 1,
      director: 'Director Nolan',
      production: 'Feature Film',
      timestamp: Date.now()
    };

    wsDirector.send(JSON.stringify({
      type: 'start-take',
      roomId: 'test-room-1',
      data: { slate }
    }));

    await new Promise(r => setTimeout(r, 200));

    const actorTakeMessage = actorMessages.find(m => m.type === 'take-state-update' && m.data.action === 'started');
    expect(actorTakeMessage).toBeDefined();
    expect(actorTakeMessage.data.session.slate.scene).toBe('Scene 4');
    expect(actorTakeMessage.data.serverTime).toBeGreaterThan(0);

    // 4. Director applies moderate network effect to actor
    wsDirector.send(JSON.stringify({
      type: 'network-effect-update',
      roomId: 'test-room-1',
      data: {
        targetParticipantId: 'actor-1',
        preset: 'moderate'
      }
    }));

    await new Promise(r => setTimeout(r, 200));

    const networkMsg = actorMessages.find(m => m.type === 'network-effect-update');
    expect(networkMsg).toBeDefined();
    expect(networkMsg.data.config.latencyMs).toBe(380);
    expect(networkMsg.data.config.packetLossPercent).toBe(10);

    // 5. Director stops the take
    wsDirector.send(JSON.stringify({
      type: 'stop-take',
      roomId: 'test-room-1',
      data: { takeId: actorTakeMessage.data.session.takeId }
    }));

    await new Promise(r => setTimeout(r, 200));

    const stopMsg = actorMessages.find(m => m.type === 'take-state-update' && m.data.action === 'stopped');
    expect(stopMsg).toBeDefined();
    expect(stopMsg.data.session.isActive).toBe(false);

    wsDirector.close();
    wsActor.close();
  });
});
