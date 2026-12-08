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

      case 'role-changed':
        this.handleRoleChanged(conn, msg);
        break;

      case 'pin-participant':
        this.handlePinParticipant(conn, msg);
        break;

      case 'visibility-changed':
        this.handleVisibilityChanged(conn, msg);
        break;

      case 'remote-mic-control':
        this.handleRemoteMicControl(conn, msg);
        break;

      case 'video-filter-update':
        this.handleVideoFilterUpdate(conn, msg);
        break;

      case 'session-terminated':
        this.handleSessionTerminated(conn);
        break;

      case 'sync-clap':
        this.handleSyncClap(conn, msg);
        break;

      case 'rename-participant':
        this.handleRenameParticipant(conn, msg);
        break;

      case 'actor-cue':
        this.handleActorCue(conn, msg);
        break;

      case 'freeze-participant':
        this.handleFreezeParticipant(conn, msg);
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
      }
    }

    participant.role = verifiedRole;
    // Directors and Observers are invisible (private monitoring) by default unless explicitly set otherwise
    if (verifiedRole === 'director' || verifiedRole === 'observer') {
      participant.isObserver = participant.isObserver !== false;
    } else {
      participant.isObserver = false;
    }
    conn.userId = participant.id;
    conn.roomId = roomId;
    conn.participant = participant;

    this.userClients.set(participant.id, conn);
    roomManager.getOrCreateRoom(roomId, roomId, participant.id);
    roomManager.addParticipant(roomId, participant);

    // Send participants list: Directors & Observers see everyone; Actors only see on-camera participants
    const canSeeAll = participant.role === 'director' || participant.isObserver;
    const allParticipants = roomManager.getParticipants(roomId, true);

    this.send(conn.ws, {
      type: 'participants-list',
      roomId,
      data: {
        participants: canSeeAll ? allParticipants : allParticipants.filter(p => !p.isObserver)
      }
    });

    // Notify existing participants (only notify directors/observers when an invisible user joins)
    this.broadcastToRoom(roomId, {
      type: 'participant-joined',
      roomId,
      senderId: participant.id,
      data: { participant }
    }, conn.userId, participant.isObserver);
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

  private handleRoleChanged(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.participant) return;
    if (conn.participant.role !== 'director') {
      this.send(conn.ws, { type: 'error', data: { message: 'Unauthorized: Only Director can change roles' } });
      return;
    }

    const { targetParticipantId, newRole } = msg.data || {};
    if (!targetParticipantId || !['director', 'actor', 'observer'].includes(newRole)) return;

    const isObserver = newRole === 'director' || newRole === 'observer';
    const updated = roomManager.updateParticipantState(conn.roomId, targetParticipantId, {
      role: newRole,
      isObserver
    });
    if (!updated) return;

    // Update live connection reference too
    const targetConn = this.userClients.get(targetParticipantId);
    if (targetConn && targetConn.participant) {
      targetConn.participant.role = newRole;
      targetConn.participant.isObserver = isObserver;
    }

    // Broadcast updated role and full appropriate list to everyone in the room
    for (const client of this.clients.values()) {
      if (client.roomId === conn.roomId && client.ws.readyState === WebSocket.OPEN) {
        const canSeeAll = client.participant?.role === 'director' || client.participant?.isObserver;
        const allParticipants = roomManager.getParticipants(conn.roomId, true);
        this.send(client.ws, {
          type: 'role-changed',
          roomId: conn.roomId,
          senderId: conn.userId,
          data: {
            targetParticipantId,
            newRole,
            isObserver,
            participants: canSeeAll ? allParticipants : allParticipants.filter(p => !p.isObserver)
          }
        });
      }
    }
  }

  private handlePinParticipant(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.participant) return;
    if (conn.participant.role !== 'director') {
      this.send(conn.ws, { type: 'error', data: { message: 'Unauthorized: Only Director can globally pin' } });
      return;
    }
    const { targetParticipantId } = msg.data || {};
    this.broadcastToRoom(conn.roomId, {
      type: 'pin-participant',
      roomId: conn.roomId,
      senderId: conn.userId,
      data: { targetParticipantId: targetParticipantId || null }
    });
  }

  private handleVisibilityChanged(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.participant) return;
    if (conn.participant.role !== 'director') return;
    const { isObserver } = msg.data || {};
    conn.participant.isObserver = Boolean(isObserver);
    roomManager.updateParticipantState(conn.roomId, conn.userId, {
      isObserver: Boolean(isObserver)
    });

    for (const client of this.clients.values()) {
      if (client.roomId === conn.roomId && client.ws.readyState === WebSocket.OPEN) {
        const canSeeAll = client.participant?.role === 'director' || client.participant?.isObserver;
        const allParticipants = roomManager.getParticipants(conn.roomId, true);
        this.send(client.ws, {
          type: 'visibility-changed',
          roomId: conn.roomId,
          senderId: conn.userId,
          data: {
            targetParticipantId: conn.userId,
            isObserver: Boolean(isObserver),
            participants: canSeeAll ? allParticipants : allParticipants.filter(p => !p.isObserver)
          }
        });
      }
    }
  }

  private handleRemoteMicControl(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.participant) return;
    if (conn.participant.role !== 'director') {
      this.send(conn.ws, { type: 'error', data: { message: 'Unauthorized: Only Director can control participant mics' } });
      return;
    }
    const { targetParticipantId, muted } = msg.data || {};
    if (!targetParticipantId || typeof muted !== 'boolean') return;

    roomManager.updateParticipantState(conn.roomId, targetParticipantId, {
      isAudioMuted: muted
    });

    this.broadcastToRoom(conn.roomId, {
      type: 'remote-mic-control',
      roomId: conn.roomId,
      senderId: conn.userId,
      data: { targetParticipantId, muted }
    });
  }

  private handleVideoFilterUpdate(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.participant) return;
    if (conn.participant.role !== 'director') {
      this.send(conn.ws, { type: 'error', data: { message: 'Unauthorized: Only Director can apply movie filters' } });
      return;
    }
    const { targetParticipantId, filter } = msg.data || {};
    if (!targetParticipantId || !filter) return;

    this.broadcastToRoom(conn.roomId, {
      type: 'video-filter-update',
      roomId: conn.roomId,
      senderId: conn.userId,
      data: { targetParticipantId, filter }
    });
  }

  private handleSessionTerminated(conn: ClientConnection) {
    if (!conn.roomId || !conn.participant) return;
    if (conn.participant.role !== 'director') {
      this.send(conn.ws, { type: 'error', data: { message: 'Unauthorized: Only Director can terminate the session' } });
      return;
    }

    const roomId = conn.roomId;
    const directorName = conn.participant.name;

    // Broadcast to EVERY participant in the room (including Director)
    for (const client of this.clients.values()) {
      if (client.roomId === roomId && client.ws.readyState === WebSocket.OPEN) {
        this.send(client.ws, {
          type: 'session-terminated',
          roomId,
          senderId: conn.userId,
          data: { terminatedBy: directorName, timestamp: Date.now() }
        });
      }
    }
  }

  private handleSyncClap(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.participant || conn.participant.role !== 'director') return;
    const label = msg.data?.label || 'SYNC MARKER';
    this.broadcastToRoom(conn.roomId, {
      type: 'sync-clap',
      roomId: conn.roomId,
      senderId: conn.userId,
      data: { label, serverTime: Date.now() }
    });
    // Also echo back to Director so Director hears/sees the sync clap too
    this.send(conn.ws, {
      type: 'sync-clap',
      roomId: conn.roomId,
      senderId: conn.userId,
      data: { label, serverTime: Date.now() }
    });
  }

  private handleRenameParticipant(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.participant || conn.participant.role !== 'director') return;
    const { targetParticipantId, newName } = msg.data || {};
    const cleanName = String(newName || '').trim();
    if (!targetParticipantId || !cleanName) return;

    roomManager.updateParticipantState(conn.roomId, targetParticipantId, { name: cleanName });
    const targetConn = this.userClients.get(targetParticipantId);
    if (targetConn && targetConn.participant) {
      targetConn.participant.name = cleanName;
    }

    for (const client of this.clients.values()) {
      if (client.roomId === conn.roomId && client.ws.readyState === WebSocket.OPEN) {
        this.send(client.ws, {
          type: 'rename-participant',
          roomId: conn.roomId,
          senderId: conn.userId,
          data: { targetParticipantId, newName: cleanName }
        });
      }
    }
  }

  private handleActorCue(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.participant || conn.participant.role !== 'director') return;
    const { targetParticipantId, text } = msg.data || {};
    if (targetParticipantId) {
      const targetClient = this.userClients.get(targetParticipantId);
      if (targetClient && targetClient.ws.readyState === WebSocket.OPEN) {
        this.send(targetClient.ws, {
          type: 'actor-cue',
          roomId: conn.roomId,
          senderId: conn.userId,
          data: { targetParticipantId, text: String(text || '') }
        });
      }
    } else {
      // Broadcast cue to all actors in the room
      this.broadcastToRoom(conn.roomId, {
        type: 'actor-cue',
        roomId: conn.roomId,
        senderId: conn.userId,
        data: { targetParticipantId: null, text: String(text || '') }
      }, conn.userId);
    }
  }

  private handleFreezeParticipant(conn: ClientConnection, msg: SignalingMessage) {
    if (!conn.roomId || !conn.participant || conn.participant.role !== 'director') return;
    const { targetParticipantId, frozen } = msg.data || {};
    if (!targetParticipantId) return;

    for (const client of this.clients.values()) {
      if (client.roomId === conn.roomId && client.ws.readyState === WebSocket.OPEN) {
        this.send(client.ws, {
          type: 'freeze-participant',
          roomId: conn.roomId,
          senderId: conn.userId,
          data: { targetParticipantId, frozen: Boolean(frozen) }
        });
      }
    }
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

  private broadcastToRoom(roomId: string, message: SignalingMessage, excludeUserId?: string, onlyPrivilegedObservers: boolean = false) {
    for (const client of this.clients.values()) {
      if (client.roomId === roomId && client.userId !== excludeUserId) {
        if (onlyPrivilegedObservers && client.participant?.role !== 'director' && !client.participant?.isObserver) {
          continue;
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
