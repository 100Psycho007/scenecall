import { Participant, SignalingMessage, SlateMetadata, NetworkEffectConfig, RecordingSession, UserRole, VideoFilterPreset } from '../../shared/types.js';
import { getWsUrl, normalizeServerUrl } from '../config.js';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected';

export interface PeerStatsSummary {
  fps: number;
  rttMs: number;
  bitrateKbps: number;
  connectionType: 'P2P' | 'Relay' | 'Connecting';
  peerCount: number;
}

export interface WebRTCEvents {
  onParticipantsUpdated: (participants: Participant[]) => void;
  onParticipantJoined?: (participant: Participant) => void;
  onParticipantLeft?: (participantId: string) => void;
  onParticipantStateChanged?: (participantId: string, updates: Partial<Participant>) => void;
  onRoleChanged?: (data: {
    targetParticipantId: string;
    newRole: UserRole;
    isObserver: boolean;
    participants: Participant[];
  }) => void;
  onPinnedParticipantChanged?: (targetParticipantId: string | null) => void;
  onVideoFilterChanged?: (targetParticipantId: string, filter: VideoFilterPreset) => void;
  onSessionTerminated?: (terminatedBy: string) => void;
  onSyncClap?: (label: string, serverTime: number) => void;
  onParticipantRenamed?: (targetParticipantId: string, newName: string) => void;
  onActorCueReceived?: (text: string) => void;
  onParticipantFrozenChanged?: (targetParticipantId: string, frozen: boolean) => void;
  onConnectionStateChanged?: (state: ConnectionState) => void;
  onRemoteStream: (participantId: string, stream: MediaStream) => void;
  onRemoteStreamRemoved: (participantId: string) => void;
  onActiveSpeakerChanged: (speakerId: string | null) => void;
  onTakeStateChanged: (session: RecordingSession, action: 'started' | 'stopped') => void;
  onNetworkEffectChanged: (config: NetworkEffectConfig) => void;
  onChatMessage: (message: any) => void;
  onError: (error: string) => void;
}

export class WebRTCManager {
  private localStream: MediaStream | null = null;
  private peerConnections: Map<string, RTCPeerConnection> = new Map();
  private pendingIceCandidates: Map<string, RTCIceCandidateInit[]> = new Map();
  private remoteStreams: Map<string, MediaStream> = new Map();
  private ws: WebSocket | null = null;
  private serverUrl: string = '';
  private isCleanedUp: boolean = false;
  private reconnectTimer: any = null;
  private lastToken?: string;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private audioLevelCheckInterval: number | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private currentTakeStartTime: number = 0;
  private currentTakeId: string | null = null;

  // Active speaker hold logic
  private currentDominantSpeaker: string | null = null;
  private speakerHoldTimeout: any = null;
  private readonly HOLD_TIME_MS = 1200; // 1.2s hold to prevent flicker
  private readonly VOLUME_THRESHOLD = 25; // 0-100 threshold

  public currentParticipant: Participant;
  public currentRoomId: string = '';
  public activeNetworkConfig: NetworkEffectConfig | null = null;
  public isUsingFallbackMedia: boolean = false;

  private events: WebRTCEvents;
  private lastStatsBytes: number = 0;
  private lastStatsTimestamp: number = 0;

  constructor(participant: Participant, events: WebRTCEvents) {
    this.currentParticipant = participant;
    this.events = events;
  }

  async initializeLocalMedia(video: boolean = true, audio: boolean = true): Promise<MediaStream> {
    // Progressive iOS/Android-safe constraints (no rigid max height that breaks portrait iPhones)
    const attempts: MediaStreamConstraints[] = [];
    if (video && audio) {
      attempts.push(
        {
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 24 },
            facingMode: 'user'
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        },
        { video: { facingMode: 'user' }, audio: true },
        { video: true, audio: true },
        { video: true, audio: false },
        { video: false, audio: true }
      );
    } else {
      attempts.push({ video, audio });
    }

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      for (const constraints of attempts) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia(constraints);
          this.localStream = stream;
          this.isUsingFallbackMedia = false;
          this.setupAudioAnalyser(stream);
          return stream;
        } catch (err) {
          console.warn('[Media] Constraint attempt failed:', constraints, err);
        }
      }
    }

    // Final fallback so the UI still loads cleanly without crashing
    this.isUsingFallbackMedia = true;
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#111b21';
      ctx.fillRect(0, 0, 480, 360);
      ctx.font = '20px sans-serif';
      ctx.fillStyle = '#00a884';
      ctx.textAlign = 'center';
      ctx.fillText(this.currentParticipant.name, 240, 180);
    }
    const stream = (canvas as any).captureStream ? (canvas as any).captureStream(5) : new MediaStream();
    this.localStream = stream;
    return stream;
  }

  /**
   * Called directly from a user tap (e.g. on iOS Safari) to acquire real camera & mic
   * and immediately attach/replace tracks on all active peer connections.
   */
  async enableCameraAndMic(): Promise<MediaStream> {
    if (this.localStream) {
      for (const t of this.localStream.getTracks()) {
        t.stop();
      }
    }
    const stream = await this.initializeLocalMedia(true, true);

    for (const [peerId, pc] of this.peerConnections.entries()) {
      for (const track of stream.getTracks()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === track.kind);
        if (sender) {
          await sender.replaceTrack(track).catch(() => {});
        } else if (!this.currentParticipant.isObserver) {
          pc.addTrack(track, stream);
        }
      }
      // Renegotiate if on-camera
      if (!this.currentParticipant.isObserver && pc.signalingState === 'stable') {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          this.sendSignaling({
            type: 'offer',
            targetId: peerId,
            data: { sdp: offer }
          });
        } catch (err) {
          console.warn('[Media] Renegotiation error:', err);
        }
      }
    }
    return stream;
  }

  /**
   * Collect live WebRTC performance stats (FPS, RTT, Bitrate, P2P vs TURN Relay)
   */
  async getLiveStats(): Promise<PeerStatsSummary> {
    let totalFps = 0;
    let fpsCount = 0;
    let maxRttMs = 0;
    let totalBytes = 0;
    let connType: 'P2P' | 'Relay' | 'Connecting' = 'Connecting';

    for (const pc of this.peerConnections.values()) {
      try {
        const report = await pc.getStats();
        let activePairId: string | null = null;
        const localCandidates = new Map<string, any>();

        report.forEach((stat: any) => {
          if (stat.type === 'local-candidate') {
            localCandidates.set(stat.id, stat);
          }
          if (stat.type === 'inbound-rtp' && stat.kind === 'video') {
            if (typeof stat.framesPerSecond === 'number') {
              totalFps += stat.framesPerSecond;
              fpsCount++;
            }
            if (typeof stat.bytesReceived === 'number') {
              totalBytes += stat.bytesReceived;
            }
          }
          if (stat.type === 'outbound-rtp' && stat.kind === 'video') {
            if (fpsCount === 0 && typeof stat.framesPerSecond === 'number') {
              totalFps += stat.framesPerSecond;
              fpsCount++;
            }
            if (typeof stat.bytesSent === 'number') {
              totalBytes += stat.bytesSent;
            }
          }
          if (stat.type === 'candidate-pair' && stat.state === 'succeeded' && stat.nominated) {
            activePairId = stat.localCandidateId;
            if (typeof stat.currentRoundTripTime === 'number') {
              maxRttMs = Math.max(maxRttMs, Math.round(stat.currentRoundTripTime * 1000));
            }
          }
        });

        if (activePairId) {
          const cand = localCandidates.get(activePairId);
          connType = cand?.candidateType === 'relay' ? 'Relay' : 'P2P';
        }
      } catch {
        // Ignore transient getStats errors
      }
    }

    const now = Date.now();
    let bitrateKbps = 0;
    if (this.lastStatsTimestamp > 0 && now > this.lastStatsTimestamp && totalBytes >= this.lastStatsBytes) {
      const deltaBytes = totalBytes - this.lastStatsBytes;
      const deltaSec = (now - this.lastStatsTimestamp) / 1000;
      bitrateKbps = Math.round((deltaBytes * 8) / deltaSec / 1000);
    }
    this.lastStatsBytes = totalBytes;
    this.lastStatsTimestamp = now;

    return {
      fps: fpsCount > 0 ? Math.round(totalFps / fpsCount) : 0,
      rttMs: maxRttMs,
      bitrateKbps,
      connectionType: this.peerConnections.size === 0 ? 'Connecting' : connType,
      peerCount: this.peerConnections.size
    };
  }

  private setupAudioAnalyser(stream: MediaStream) {
    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) return;

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      this.audioContext = new AudioCtx();
      const source = this.audioContext.createMediaStreamSource(stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);

      const dataArray = new Uint8Array(this.analyser.frequencyBinCount);

      this.audioLevelCheckInterval = window.setInterval(() => {
        if (!this.analyser || this.currentParticipant.isAudioMuted) {
          if (this.currentParticipant.isSpeaking) {
            this.currentParticipant.isSpeaking = false;
            this.currentParticipant.audioLevel = 0;
            this.broadcastSpeakerState(false, 0);
          }
          return;
        }

        this.analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(100, Math.round((avg / 128) * 100));

        const isSpeaking = normalized > this.VOLUME_THRESHOLD;

        if (isSpeaking !== this.currentParticipant.isSpeaking) {
          this.currentParticipant.isSpeaking = isSpeaking;
          this.currentParticipant.audioLevel = normalized;
          this.broadcastSpeakerState(isSpeaking, normalized);

          if (isSpeaking) {
            this.handleSpeakerDominance(this.currentParticipant.id);
          }
        }
      }, 400);
    } catch (e) {
      console.warn('AudioAnalyser initialization skipped:', e);
    }
  }

  private handleSpeakerDominance(speakerId: string) {
    if (this.currentDominantSpeaker !== speakerId) {
      this.currentDominantSpeaker = speakerId;
      this.events.onActiveSpeakerChanged(speakerId);
    }

    if (this.speakerHoldTimeout) {
      clearTimeout(this.speakerHoldTimeout);
    }

    this.speakerHoldTimeout = setTimeout(() => {
      // Hold expired, keep until another speaks or reset
    }, this.HOLD_TIME_MS);
  }

  connectSignaling(roomId: string, token?: string, serverUrl?: string) {
    this.currentRoomId = roomId;
    this.lastToken = token;
    this.isCleanedUp = false;
    if (serverUrl) {
      this.serverUrl = normalizeServerUrl(serverUrl);
    }

    const wsUrl = this.serverUrl
      ? getWsUrl(this.serverUrl)
      : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`;

    this.events.onConnectionStateChanged?.('connecting');

    try {
      this.ws = new WebSocket(wsUrl);
    } catch (err) {
      this.events.onConnectionStateChanged?.('disconnected');
      this.events.onError(`Failed to open WebSocket to ${wsUrl}`);
      return;
    }

    this.ws.onopen = () => {
      this.events.onConnectionStateChanged?.('connected');
      this.sendSignaling({
        type: 'join-room',
        roomId,
        data: {
          token,
          participant: this.currentParticipant
        }
      });
    };

    this.ws.onmessage = (event) => {
      try {
        const msg: SignalingMessage = JSON.parse(event.data);
        this.handleSignalingMessage(msg);
      } catch (err) {
        console.error('Signaling parse error:', err);
      }
    };

    this.ws.onclose = () => {
      this.events.onConnectionStateChanged?.('disconnected');
      if (!this.isCleanedUp) {
        this.reconnectTimer = setTimeout(() => {
          if (!this.isCleanedUp) {
            this.connectSignaling(this.currentRoomId, this.lastToken, this.serverUrl);
          }
        }, 3000);
      }
    };

    this.ws.onerror = (err) => {
      console.error('Signaling WebSocket error:', err);
      this.events.onError('Signaling connection error');
    };
  }

  private async handleSignalingMessage(msg: SignalingMessage) {
    switch (msg.type) {
      case 'participants-list': {
        const participants: Participant[] = msg.data.participants;
        this.events.onParticipantsUpdated(participants);
        // Connect deterministically to every on-camera participant (zero glare)
        for (const p of participants) {
          await this.ensureConnectionWith(p);
        }
        break;
      }

      case 'participant-joined': {
        const newParticipant: Participant = msg.data.participant;
        if (newParticipant.id !== this.currentParticipant.id) {
          this.events.onParticipantJoined?.(newParticipant);
          await this.ensureConnectionWith(newParticipant);
        }
        break;
      }

      case 'visibility-changed': {
        const { targetParticipantId, isObserver, participants } = msg.data || {};
        if (targetParticipantId === this.currentParticipant.id) {
          this.currentParticipant.isObserver = Boolean(isObserver);
          // Reset all peer connections cleanly for new sendrecv/recvonly direction
          for (const peerId of Array.from(this.peerConnections.keys())) {
            this.closePeerConnection(peerId);
          }
          for (const p of (participants || []) as Participant[]) {
            await this.ensureConnectionWith(p);
          }
        } else {
          // Reset connection with the Director whose visibility changed
          this.closePeerConnection(targetParticipantId);
          const target = ((participants || []) as Participant[]).find(p => p.id === targetParticipantId);
          if (target && !target.isObserver) {
            await this.ensureConnectionWith(target);
          }
        }
        if (participants) {
          this.events.onParticipantsUpdated(participants);
        }
        break;
      }

      case 'participant-left': {
        const participantId = msg.data.participantId;
        this.closePeerConnection(participantId);
        this.events.onParticipantLeft?.(participantId);
        break;
      }

      case 'role-changed': {
        const { targetParticipantId, newRole, isObserver, participants } = msg.data || {};
        if (targetParticipantId === this.currentParticipant.id) {
          const wasObserver = this.currentParticipant.isObserver;
          this.currentParticipant.role = newRole;
          this.currentParticipant.isObserver = Boolean(isObserver);
          if (wasObserver !== this.currentParticipant.isObserver) {
            for (const peerId of Array.from(this.peerConnections.keys())) {
              this.closePeerConnection(peerId);
            }
            for (const p of (participants || []) as Participant[]) {
              await this.ensureConnectionWith(p);
            }
          }
        } else {
          // Reset and reconnect deterministically if visibility changed
          this.closePeerConnection(targetParticipantId);
          const target = ((participants || []) as Participant[]).find(p => p.id === targetParticipantId);
          if (target && !target.isObserver) {
            await this.ensureConnectionWith(target);
          }
        }
        this.events.onRoleChanged?.({ targetParticipantId, newRole, isObserver, participants: participants || [] });
        break;
      }

      case 'pin-participant': {
        this.events.onPinnedParticipantChanged?.(msg.data?.targetParticipantId || null);
        break;
      }

      case 'remote-mic-control': {
        const { targetParticipantId, muted } = msg.data || {};
        if (targetParticipantId === this.currentParticipant.id) {
          this.setAudioMuted(Boolean(muted));
        }
        if (targetParticipantId) {
          this.events.onParticipantStateChanged?.(targetParticipantId, {
            isAudioMuted: Boolean(muted)
          });
        }
        break;
      }

      case 'video-filter-update': {
        const { targetParticipantId, filter } = msg.data || {};
        if (targetParticipantId && filter) {
          this.events.onVideoFilterChanged?.(targetParticipantId, filter as VideoFilterPreset);
        }
        break;
      }

      case 'session-terminated': {
        const terminatedBy = msg.data?.terminatedBy || 'Director';
        for (const peerId of Array.from(this.peerConnections.keys())) {
          this.closePeerConnection(peerId);
        }
        this.events.onSessionTerminated?.(terminatedBy);
        break;
      }

      case 'sync-clap': {
        this.events.onSyncClap?.(msg.data?.label || 'SYNC', msg.data?.serverTime || Date.now());
        break;
      }

      case 'rename-participant': {
        const { targetParticipantId, newName } = msg.data || {};
        if (targetParticipantId === this.currentParticipant.id && newName) {
          this.currentParticipant.name = newName;
        }
        if (targetParticipantId && newName) {
          this.events.onParticipantRenamed?.(targetParticipantId, newName);
        }
        break;
      }

      case 'actor-cue': {
        this.events.onActorCueReceived?.(String(msg.data?.text || ''));
        break;
      }

      case 'freeze-participant': {
        const { targetParticipantId, frozen } = msg.data || {};
        if (targetParticipantId) {
          this.events.onParticipantFrozenChanged?.(targetParticipantId, Boolean(frozen));
        }
        break;
      }

      case 'mute-state-changed': {
        if (msg.senderId && msg.data) {
          this.events.onParticipantStateChanged?.(msg.senderId, {
            isAudioMuted: msg.data.isAudioMuted,
            isVideoMuted: msg.data.isVideoMuted
          });
        }
        break;
      }

      case 'offer': {
        const { sdp } = msg.data;
        const senderId = msg.senderId!;
        const pc = await this.getOrCreatePeerConnection(senderId, false, this.currentParticipant.isObserver);
        try {
          if (pc.signalingState !== 'stable') {
            await pc.setLocalDescription({ type: 'rollback' });
          }
          await pc.setRemoteDescription(new RTCSessionDescription(sdp));
          await this.flushIceCandidates(senderId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.sendSignaling({
            type: 'answer',
            targetId: senderId,
            data: { sdp: answer }
          });
        } catch (err) {
          console.error('[WebRTC] Offer handling error:', err);
        }
        break;
      }

      case 'answer': {
        const { sdp } = msg.data;
        const senderId = msg.senderId!;
        const pc = this.peerConnections.get(senderId);
        if (pc && pc.signalingState === 'have-local-offer') {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            await this.flushIceCandidates(senderId, pc);
          } catch (err) {
            console.error('[WebRTC] Answer handling error:', err);
          }
        }
        break;
      }

      case 'ice-candidate': {
        const { candidate } = msg.data;
        const senderId = msg.senderId!;
        const pc = this.peerConnections.get(senderId);
        if (candidate) {
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } else {
            const list = this.pendingIceCandidates.get(senderId) || [];
            list.push(candidate);
            this.pendingIceCandidates.set(senderId, list);
          }
        }
        break;
      }

      case 'speaker-state-changed': {
        const { isSpeaking, audioLevel } = msg.data;
        if (msg.senderId && isSpeaking) {
          this.handleSpeakerDominance(msg.senderId);
        }
        break;
      }

      case 'take-state-update': {
        const { action, session } = msg.data;
        this.events.onTakeStateChanged(session, action);
        if (action === 'started') {
          this.handleTakeStarted(session);
        } else if (action === 'stopped') {
          this.handleTakeStopped(session);
        }
        break;
      }

      case 'network-effect-update': {
        const { config } = msg.data;
        this.activeNetworkConfig = config;
        this.events.onNetworkEffectChanged(config);
        if (config && config.targetParticipantId === this.currentParticipant.id) {
          await this.applySenderNetworkDegradation(config);
        }
        break;
      }

      case 'chat-message': {
        this.events.onChatMessage(msg.data);
        break;
      }
    }
  }

  /**
   * Deterministic glare-free mesh connection rule:
   * - Never connect to self or to an invisible observer.
   * - If I am an invisible observer: I initiate a recvonly offer.
   * - If both peers are on-camera: ONLY the peer with the lexicographically greater ID initiates.
   */
  private async ensureConnectionWith(peer: Participant) {
    if (!peer || peer.id === this.currentParticipant.id || peer.isObserver) {
      return;
    }
    const existing = this.peerConnections.get(peer.id);
    if (existing && existing.connectionState !== 'failed' && existing.connectionState !== 'closed') {
      return;
    }

    if (this.currentParticipant.isObserver) {
      await this.createPeerConnection(peer.id, true, true);
    } else {
      const iAmInitiator = this.currentParticipant.id > peer.id;
      if (iAmInitiator) {
        await this.createPeerConnection(peer.id, true, false);
      }
      // If !iAmInitiator, wait for the initiator's offer (handled cleanly in case 'offer')
    }
  }

  private async createPeerConnection(
    remoteUserId: string,
    isInitiator: boolean,
    receiveOnly: boolean = false
  ): Promise<RTCPeerConnection> {
    const existing = this.peerConnections.get(remoteUserId);
    if (existing) {
      existing.close();
      this.peerConnections.delete(remoteUserId);
    }

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        {
          urls: 'turn:openrelay.metered.ca:80',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        },
        {
          urls: 'turn:openrelay.metered.ca:443',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        },
        {
          urls: 'turn:openrelay.metered.ca:443?transport=tcp',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        }
      ],
      iceCandidatePoolSize: 4
    });

    this.peerConnections.set(remoteUserId, pc);

    if (receiveOnly) {
      // Invisible Director/Observer receives video & audio without sending their own camera/mic
      pc.addTransceiver('video', { direction: 'recvonly' });
      pc.addTransceiver('audio', { direction: 'recvonly' });
    } else if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        const sender = pc.addTrack(track, this.localStream);
        if (track.kind === 'video') {
          try {
            const params = sender.getParameters();
            if (!params.encodings || params.encodings.length === 0) {
              params.encodings = [{}];
            }
            params.degradationPreference = 'maintain-framerate';
            params.encodings[0].maxBitrate = 800_000;
            params.encodings[0].maxFramerate = 24;
            sender.setParameters(params).catch(() => {});
          } catch {
            // Browser may not support all sender params
          }
        }
      }
    }

    // Handle remote media tracks (filter ended tracks + create a fresh MediaStream so React always re-renders)
    pc.ontrack = (event) => {
      const prevStream = this.remoteStreams.get(remoteUserId);
      const tracksMap = new Map<string, MediaStreamTrack>();
      if (prevStream) {
        for (const t of prevStream.getTracks()) {
          if (t.readyState !== 'ended') {
            tracksMap.set(t.id, t);
          }
        }
      }
      if (event.streams && event.streams[0]) {
        for (const t of event.streams[0].getTracks()) {
          if (t.readyState !== 'ended') {
            tracksMap.set(t.id, t);
          }
        }
      }
      if (event.track.readyState !== 'ended') {
        tracksMap.set(event.track.id, event.track);
      }

      const mergedStream = new MediaStream(Array.from(tracksMap.values()));
      this.remoteStreams.set(remoteUserId, mergedStream);
      this.events.onRemoteStream(remoteUserId, mergedStream);
    };

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.sendSignaling({
          type: 'ice-candidate',
          targetId: remoteUserId,
          data: { candidate: event.candidate }
        });
      }
    };

    // Auto-recover ICE on transient network drop
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed' && isInitiator) {
        pc.restartIce();
      }
    };

    if (isInitiator) {
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true
      });
      await pc.setLocalDescription(offer);
      this.sendSignaling({
        type: 'offer',
        targetId: remoteUserId,
        data: { sdp: offer }
      });
    }

    return pc;
  }

  private async getOrCreatePeerConnection(
    remoteUserId: string,
    isInitiator: boolean,
    receiveOnly: boolean = false
  ): Promise<RTCPeerConnection> {
    const existing = this.peerConnections.get(remoteUserId);
    if (existing) return existing;
    return this.createPeerConnection(remoteUserId, isInitiator, receiveOnly);
  }

  private async flushIceCandidates(remoteUserId: string, pc: RTCPeerConnection) {
    const queued = this.pendingIceCandidates.get(remoteUserId);
    if (!queued || queued.length === 0) return;
    this.pendingIceCandidates.delete(remoteUserId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (e) {
        console.warn('Queued ICE candidate error:', e);
      }
    }
  }

  private closePeerConnection(remoteUserId: string) {
    const pc = this.peerConnections.get(remoteUserId);
    if (pc) {
      pc.close();
      this.peerConnections.delete(remoteUserId);
    }
    this.pendingIceCandidates.delete(remoteUserId);
    this.remoteStreams.delete(remoteUserId);
    this.events.onRemoteStreamRemoved(remoteUserId);
  }

  // Media Controls
  setAudioMuted(muted: boolean): boolean {
    if (!this.localStream) return muted;
    const audioTrack = this.localStream.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !muted;
    }
    this.currentParticipant.isAudioMuted = muted;
    this.sendSignaling({
      type: 'mute-state-changed',
      data: {
        isAudioMuted: this.currentParticipant.isAudioMuted,
        isVideoMuted: this.currentParticipant.isVideoMuted
      }
    });
    return this.currentParticipant.isAudioMuted;
  }

  toggleAudioMute(): boolean {
    if (!this.localStream) return false;
    const audioTrack = this.localStream.getAudioTracks()[0];
    if (audioTrack) {
      return this.setAudioMuted(audioTrack.enabled);
    }
    return false;
  }

  toggleVideoMute(): boolean {
    if (!this.localStream) return false;
    const videoTrack = this.localStream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      this.currentParticipant.isVideoMuted = !videoTrack.enabled;
      this.sendSignaling({
        type: 'mute-state-changed',
        data: {
          isAudioMuted: this.currentParticipant.isAudioMuted,
          isVideoMuted: this.currentParticipant.isVideoMuted
        }
      });
      return this.currentParticipant.isVideoMuted;
    }
    return false;
  }

  async switchCamera(): Promise<boolean> {
    if (!this.localStream) return false;
    const currentVideoTrack = this.localStream.getVideoTracks()[0];
    if (!currentVideoTrack) return false;

    try {
      const currentFacing = currentVideoTrack.getSettings().facingMode;
      const newFacing = currentFacing === 'user' ? 'environment' : 'user';

      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { exact: newFacing } }
      });

      const newVideoTrack = newStream.getVideoTracks()[0];

      // Replace track on peer connections
      for (const pc of this.peerConnections.values()) {
        const sender = pc.getSenders().find(s => s.track?.kind === 'video');
        if (sender) {
          sender.replaceTrack(newVideoTrack);
        }
      }

      this.localStream.removeTrack(currentVideoTrack);
      currentVideoTrack.stop();
      this.localStream.addTrack(newVideoTrack);

      return true;
    } catch (e) {
      console.warn('Camera switch not supported or only single camera present:', e);
      return false;
    }
  }

  // Multi-participant synchronized recording
  setRecordingConsent(consented: boolean) {
    this.currentParticipant.isRecordingConsented = consented;
    this.sendSignaling({
      type: 'recording-consent',
      data: { consented }
    });
  }

  private handleTakeStarted(session: RecordingSession) {
    if (!this.currentParticipant.isRecordingConsented || !this.localStream) return;

    this.currentTakeId = session.takeId;
    this.currentTakeStartTime = Date.now();
    this.recordedChunks = [];

    try {
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';

      this.mediaRecorder = new MediaRecorder(this.localStream, {
        mimeType,
        videoBitsPerSecond: 2500000 // 2.5 Mbps crisp take capture
      });

      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          this.recordedChunks.push(e.data);
        }
      };

      this.mediaRecorder.start(1000); // 1-second chunks for reliability
      this.currentParticipant.isRecordingActive = true;
    } catch (err) {
      console.error('MediaRecorder start error:', err);
    }
  }

  private handleTakeStopped(_session: RecordingSession) {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.onstop = async () => {
        const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
        this.currentParticipant.isRecordingActive = false;

        // Automatically upload track to server with monotonic take offset
        if (this.currentTakeId) {
          await this.uploadTakeTrack(this.currentTakeId, blob);
        }
      };
      this.mediaRecorder.stop();
    }
  }

  private async uploadTakeTrack(takeId: string, blob: Blob) {
    const formData = new FormData();
    formData.append('media', blob, `${this.currentParticipant.id}-take.webm`);
    formData.append('participantId', this.currentParticipant.id);
    formData.append('offsetMs', '0');

    try {
      const base = this.serverUrl || '';
      await fetch(`${base}/api/recordings/${takeId}/upload`, {
        method: 'POST',
        body: formData
      });
      console.log(`[Recording] Successfully uploaded take track for ${this.currentParticipant.name}`);
    } catch (err) {
      console.error('Failed to upload take track:', err);
    }
  }

  // Apply real WebRTC outgoing video bitrate/FPS/resolution throttling on the targeted participant
  private async applySenderNetworkDegradation(config: NetworkEffectConfig) {
    const profile = config.enabled ? config.profileName : 'off';
    const maxBitrate =
      profile === 'severe' ? 75_000 :
      profile === 'moderate' ? 180_000 :
      profile === 'mild' ? 450_000 :
      2_500_000;
    const scaleDown =
      profile === 'severe' ? 4 :
      profile === 'moderate' ? 2.5 :
      profile === 'mild' ? 1.5 :
      1;
    const maxFramerate =
      profile === 'severe' ? 4 :
      profile === 'moderate' ? 10 :
      profile === 'mild' ? 18 :
      30;

    for (const pc of this.peerConnections.values()) {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === 'video') {
          try {
            const params = sender.getParameters();
            if (!params.encodings || params.encodings.length === 0) {
              params.encodings = [{}];
            }
            params.encodings[0].maxBitrate = maxBitrate;
            params.encodings[0].scaleResolutionDownBy = scaleDown;
            params.encodings[0].maxFramerate = maxFramerate;
            await sender.setParameters(params);
          } catch (err) {
            console.warn('[NetworkEffect] setParameters skipped:', err);
          }
        }
      }
    }
  }

  async setLowLightCameraBoost(enabled: boolean) {
    if (!this.localStream) return;
    const videoTrack = this.localStream.getVideoTracks()[0];
    if (!videoTrack || !videoTrack.applyConstraints) return;
    try {
      const caps = (videoTrack.getCapabilities ? videoTrack.getCapabilities() : {}) as any;
      const advanced: any = {};
      if (caps.exposureCompensation) {
        advanced.exposureCompensation = enabled
          ? Math.min(caps.exposureCompensation.max ?? 2, 1.5)
          : 0;
      }
      if (caps.brightness) {
        advanced.brightness = enabled
          ? Math.min(caps.brightness.max ?? 128, (caps.brightness.max ?? 128) * 0.75)
          : caps.brightness.min ?? 0;
      }
      if (Object.keys(advanced).length > 0) {
        await videoTrack.applyConstraints({ advanced: [advanced] } as any);
      }
    } catch {
      // Hardware exposure boost not supported on this device; CSS shadow-lift + screen fill-light still apply
    }
  }

  // Director Controls
  startTake(slate: SlateMetadata) {
    this.sendSignaling({
      type: 'start-take',
      data: { slate }
    });
  }

  stopTake(takeId: string) {
    this.sendSignaling({
      type: 'stop-take',
      data: { takeId }
    });
  }

  applyNetworkEffectPreset(targetParticipantId: string, preset: 'mild' | 'moderate' | 'severe' | 'off') {
    this.sendSignaling({
      type: 'network-effect-update',
      data: { targetParticipantId, preset }
    });
  }

  changeParticipantRole(targetParticipantId: string, newRole: UserRole) {
    this.sendSignaling({
      type: 'role-changed',
      data: { targetParticipantId, newRole }
    });
  }

  pinParticipant(targetParticipantId: string | null) {
    this.sendSignaling({
      type: 'pin-participant',
      data: { targetParticipantId }
    });
  }

  setObserverVisibility(isObserver: boolean) {
    this.currentParticipant.isObserver = isObserver;
    this.sendSignaling({
      type: 'visibility-changed',
      data: { isObserver }
    });
  }

  setRemoteParticipantMicMuted(targetParticipantId: string, muted: boolean) {
    this.sendSignaling({
      type: 'remote-mic-control',
      data: { targetParticipantId, muted }
    });
  }

  setParticipantVideoFilter(targetParticipantId: string, filter: VideoFilterPreset) {
    this.sendSignaling({
      type: 'video-filter-update',
      data: { targetParticipantId, filter }
    });
  }

  terminateSession() {
    this.sendSignaling({
      type: 'session-terminated',
      data: {}
    });
  }

  triggerSyncClap(label: string = 'SYNC MARKER') {
    this.sendSignaling({
      type: 'sync-clap',
      data: { label }
    });
  }

  renameParticipant(targetParticipantId: string, newName: string) {
    this.sendSignaling({
      type: 'rename-participant',
      data: { targetParticipantId, newName }
    });
  }

  sendActorCue(targetParticipantId: string | null, text: string) {
    this.sendSignaling({
      type: 'actor-cue',
      data: { targetParticipantId, text }
    });
  }

  setParticipantFrozen(targetParticipantId: string, frozen: boolean) {
    this.sendSignaling({
      type: 'freeze-participant',
      data: { targetParticipantId, frozen }
    });
  }

  sendChatMessage(text: string, replyTo?: any) {
    const message = {
      id: `msg-${Date.now()}`,
      senderId: this.currentParticipant.id,
      senderName: this.currentParticipant.name,
      text,
      timestamp: Date.now(),
      status: 'sent',
      isOutgoing: true,
      replyTo
    };
    this.sendSignaling({
      type: 'chat-message',
      data: message
    });
    return message;
  }

  private broadcastSpeakerState(isSpeaking: boolean, audioLevel: number) {
    this.sendSignaling({
      type: 'speaker-state-changed',
      data: { isSpeaking, audioLevel }
    });
  }

  private sendSignaling(msg: SignalingMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        ...msg,
        roomId: this.currentRoomId,
        senderId: this.currentParticipant.id
      }));
    }
  }

  cleanup() {
    this.isCleanedUp = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.audioLevelCheckInterval) {
      clearInterval(this.audioLevelCheckInterval);
    }
    if (this.audioContext) {
      this.audioContext.close();
    }
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
    }
    for (const pc of this.peerConnections.values()) {
      pc.close();
    }
    this.peerConnections.clear();
    this.pendingIceCandidates.clear();
    if (this.ws) {
      this.ws.close();
    }
  }
}
