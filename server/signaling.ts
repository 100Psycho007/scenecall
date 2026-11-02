import { WebSocket } from 'ws';
import { SignalingMessage, Participant, SlateMetadata } from '../shared/types.js';
import { roomManager } from './roomManager.js';
import { recordingService } from './recordingService.js';
import { networkEffectManager } from './networkEffects.js';
import { verifyToken, canControlRecording, canApplyNetworkEffects } from './auth.js';

interface ClientConnection {
  ws: WebSocket;
  userId: string;
  roomId?: string;
  participant?: Participant;
}

export class SignalingServer {
  private clients: Map<WebSocket, ClientConnection> = new Map();
  // Map of userId -> ClientConnection
  private userClients: Map<string, ClientConnection> = new Map();

  handleConnection(ws: WebSocket) {
    const conn: ClientConnection = {
      ws,
      userId: ''
    };
    this.clients.set(ws, conn);

    ws.on('message', (raw: any) => {
      try {
        const msg: SignalingMessage = JSON.parse(raw.toString());
        this.processMessage(conn, msg);
      } catch (err) {
        console.error('Failed to parse signaling message:', err);
      }
    });

    ws.on('close', () => {
      this.handleDisconnect(conn);
    });

    ws.on('error', (err) => {
      console.error('WebSocket connection error:', err);
    });
  }

  private processMessage(conn: ClientConnection, msg: SignalingMessage) {
    switch (msg.type) {
      case 'join-room':
        this.handleJoinRoom(conn, msg);
        break;

      case 'offer':
      case 'answer':
      case 'ice-candidate':
        this.handleRelayMessage(conn, msg);
        break;

      case 'mute-state-changed':
        this.handleMuteStateChanged(conn, msg);
        break;

      case 'speaker-state-changed':
        this.handleSpeakerStateChanged(conn, msg);
        break;

      case 'recording-consent':
        this.handleRecordingConsent(conn, msg);
        break;

      case 'start-take':
        this.handleStartTake(conn, msg);
        break;

      case 'stop-take':
        this.handleStopTake(conn, msg);
        break;

      case 'network-effect-update':
        this.handleNetworkEffectUpdate(conn, msg);
        break;

      case 'chat-message':
        this.handleChatMessage(conn, msg);
        break;

      case 'ping':
        conn.ws.send(JSON.stringify({ type: 'pong' }));
        break;
    }
  }

  private handleJoinRoom(conn: ClientConnection, msg: SignalingMessage) {
    const roomId = msg.data?.roomId || msg.roomId;
    const { token, participant } = msg.data || {};
    if (!roomId || !participant) return;

    // Verify token if provided
    let verifiedRole = participant.role || 'actor';
    if (token) {
      const payload = verifyToken(token);
      if (payload) {
        verifiedRole = payload.role;
        participant.isObserver = Boolean(payload.isObserver);
      }
    }

    participant.role = verifiedRole;
    conn.userId = participant.id;
    conn.roomId = roomId;
    conn.participant = participant;

    this.userClients.set(participant.id, conn);
    roomManager.getOrCreateRoom(roomId, roomId, participant.id);
    roomManager.addParticipant(roomId, participant);

    // Notify caller with current participants list
    // Observers see all participants. Normal actors see non-observers to preserve on-camera privacy
    const isObserver = participant.isObserver;
    const participants = roomManager.getParticipants(roomId, true);

    this.send(conn.ws, {
      type: 'participants-list',
      roomId,
      data: {
        participants: isObserver ? participants : participants.filter(p => !p.isObserver)
      }
    });

    // Notify existing participants
    this.broadcastToRoom(roomId, {
      type: 'participant-joined',
      roomId,
      senderId: participant.id,
      data: { participant }
    }, conn.userId, !participant.isObserver);
  }

  private handleRelayMessage(conn: ClientConnection, msg: SignalingMessage) {
    const targetId = msg.targetId;
    if (!targetId) return;

    const targetClient = this.userClients.get(targetId);
    if (targetClient && targetClient.ws.readyState === WebSocket.OPEN) {
      this.send(targetClient.ws, {
        ...msg,
        senderId: conn.userId
      });
    }
  }

  private handleMuteStateChanged(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.userId) return;
    const { isAudioMuted, isVideoMuted } = msg.data || {};

    roomManager.updateParticipantState(conn.roomId, conn.userId, {
      isAudioMuted,
      isVideoMuted
    });

    this.broadcastToRoom(conn.roomId, {
      type: 'mute-state-changed',
      roomId: conn.roomId,
      senderId: conn.userId,
      data: { isAudioMuted, isVideoMuted }
    }, conn.userId);
  }

  private handleSpeakerStateChanged(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.userId) return;
    const { isSpeaking, audioLevel } = msg.data || {};

    roomManager.updateParticipantState(conn.roomId, conn.userId, {
      isSpeaking,
      audioLevel
    });

    this.broadcastToRoom(conn.roomId, {
      type: 'speaker-state-changed',
      roomId: conn.roomId,
      senderId: conn.userId,
      data: { isSpeaking, audioLevel }
    }, conn.userId);
  }

  private handleRecordingConsent(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.userId) return;
    const { consented } = msg.data || {};

    roomManager.updateParticipantState(conn.roomId, conn.userId, {
      isRecordingConsented: Boolean(consented)
    });

    this.broadcastToRoom(conn.roomId, {
      type: 'recording-consent',
      roomId: conn.roomId,
      senderId: conn.userId,
      data: { participantId: conn.userId, consented }
    });
  }

  private handleStartTake(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.participant) return;
    if (!canControlRecording(conn.participant.role)) {
      this.send(conn.ws, { type: 'error', data: { message: 'Unauthorized: Director role required to start take' } });
      return;
    }

    const { slate } = msg.data as { slate: SlateMetadata };
    const participants = roomManager.getParticipants(conn.roomId, true).map(p => ({
      id: p.id,
      name: p.name,
      role: p.role,
      isConsented: p.isRecordingConsented
    }));

    const session = recordingService.startTake(conn.roomId, slate, participants);

    // Broadcast synchronized take start with precise server timestamp
    this.broadcastToRoom(conn.roomId, {
      type: 'take-state-update',
      roomId: conn.roomId,
      senderId: conn.userId,
      data: {
        action: 'started',
        session,
        serverTime: Date.now()
      }
    });
  }

  private handleStopTake(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.participant) return;
    if (!canControlRecording(conn.participant.role)) {
      this.send(conn.ws, { type: 'error', data: { message: 'Unauthorized: Director role required to stop take' } });
      return;
    }

    const { takeId } = msg.data || {};
    const session = recordingService.stopTake(takeId);

    this.broadcastToRoom(conn.roomId, {
      type: 'take-state-update',
      roomId: conn.roomId,
      senderId: conn.userId,
      data: {
        action: 'stopped',
        session,
        serverTime: Date.now()
      }
    });
  }

  private handleNetworkEffectUpdate(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.participant) return;
    if (!canApplyNetworkEffects(conn.participant.role)) {
      this.send(conn.ws, { type: 'error', data: { message: 'Unauthorized: Director role required for network effects' } });
      return;
    }

    const { targetParticipantId, preset, custom } = msg.data || {};
    let config;
    if (preset) {
      config = networkEffectManager.applyPreset(targetParticipantId, preset);
    } else if (custom) {
      config = networkEffectManager.updateCustom(targetParticipantId, custom);
    }

    // Broadcast network effect update to all participants (especially target actor)
    this.broadcastToRoom(conn.roomId, {
      type: 'network-effect-update',
      roomId: conn.roomId,
      senderId: conn.userId,
      data: { config }
    });
  }

  private handleChatMessage(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId) return;
    this.broadcastToRoom(conn.roomId, {
      type: 'chat-message',
      roomId: conn.roomId,
      senderId: conn.userId,
      data: msg.data
    });
  }

  private handleDisconnect(conn: ClientConnection) {
    this.clients.delete(conn.ws);
    if (conn.userId) {
      this.userClients.delete(conn.userId);
    }
    if (conn.roomId && conn.userId) {
      roomManager.removeParticipant(conn.roomId, conn.userId);
      this.broadcastToRoom(conn.roomId, {
        type: 'participant-left',
        roomId: conn.roomId,
        senderId: conn.userId,
        data: { participantId: conn.userId }
      }, conn.userId);
    }
  }

  private broadcastToRoom(roomId: string, message: SignalingMessage, excludeUserId?: string, onlyNonObservers: boolean = false) {
    for (const client of this.clients.values()) {
      if (client.roomId === roomId && client.userId !== excludeUserId) {
        if (onlyNonObservers && client.participant?.isObserver) {
          // If only broadcasting to actors, observers still get notified so they can monitor
        }
        if (client.ws.readyState === WebSocket.OPEN) {
          this.send(client.ws, message);
        }
      }
    }
  }

  private send(ws: WebSocket, message: SignalingMessage) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }
}
