export type UserRole = 'director' | 'actor' | 'observer' | 'host';

export interface Participant {
  id: string;
  name: string;
  avatar: string;
  role: UserRole;
  isAudioMuted: boolean;
  isVideoMuted: boolean;
  isSpeaking: boolean;
  audioLevel: number; // 0 - 100
  isRecordingConsented: boolean;
  isRecordingActive: boolean;
  isObserver: boolean; // Private monitoring: not shown in on-camera video grid
  networkQuality: 'excellent' | 'good' | 'poor' | 'degraded';
}

export interface SlateMetadata {
  scene: string;
  take: number;
  roll?: string;
  director: string;
  production: string;
  notes?: string;
  timestamp: number; // Server epoch ms
}

export interface RecordingSession {
  takeId: string;
  slate: SlateMetadata;
  startTime: number;
  endTime?: number;
  isActive: boolean;
  tracks: {
    participantId: string;
    participantName: string;
    role: UserRole;
    startOffsetMs: number;
    durationMs?: number;
    url?: string;
    fileSize?: number;
    mimeType?: string;
  }[];
}

export interface NetworkEffectConfig {
  targetParticipantId: string;
  enabled: boolean;
  latencyMs: number;
  jitterMs: number;
  packetLossPercent: number;
  bandwidthLimitKbps: number;
  profileName: 'custom' | 'mild' | 'moderate' | 'severe' | 'off';
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  text: string;
  timestamp: number;
  status: 'sent' | 'delivered' | 'read';
  isOutgoing: boolean;
  replyTo?: {
    id: string;
    senderName: string;
    text: string;
  };
}

export interface Conversation {
  id: string;
  name: string;
  avatar: string;
  isGroup: boolean;
  unreadCount: number;
  lastMessage: {
    text: string;
    timestamp: number;
    status?: 'sent' | 'delivered' | 'read';
    isOutgoing?: boolean;
  };
  online?: boolean;
  participants?: string[]; // IDs
}

export type VideoFilterPreset =
  | 'none'
  | 'lowlight'
  | 'cinematic'
  | 'noir'
  | 'warm'
  | 'cold'
  | 'vintage'
  | 'dramatic';

export type CallType = 'one-to-one' | 'group';
export type CallState = 'idle' | 'calling' | 'ringing' | 'connecting' | 'connected' | 'reconnecting' | 'ended';

export interface SignalingMessage {
  type: 
    | 'join-room'
    | 'participant-joined'
    | 'participant-left'
    | 'participants-list'
    | 'offer'
    | 'answer'
    | 'ice-candidate'
    | 'mute-state-changed'
    | 'speaker-state-changed'
    | 'recording-consent'
    | 'start-take'
    | 'stop-take'
    | 'take-state-update'
    | 'network-effect-update'
    | 'chat-message'
    | 'role-changed'
    | 'pin-participant'
    | 'visibility-changed'
    | 'remote-mic-control'
    | 'video-filter-update'
    | 'session-terminated'
    | 'sync-clap'
    | 'rename-participant'
    | 'actor-cue'
    | 'freeze-participant'
    | 'ping'
    | 'pong'
    | 'error';
  senderId?: string;
  targetId?: string;
  roomId?: string;
  data?: any;
}
