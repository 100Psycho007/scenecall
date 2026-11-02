import { Conversation, ChatMessage, Participant } from '../../shared/types.js';

export const INITIAL_PARTICIPANTS: Participant[] = [
  {
    id: 'user-director',
    name: 'Director Nolan',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    role: 'director',
    isAudioMuted: false,
    isVideoMuted: false,
    isSpeaking: false,
    audioLevel: 0,
    isRecordingConsented: true,
    isRecordingActive: false,
    isObserver: false,
    networkQuality: 'excellent'
  },
  {
    id: 'user-emma',
    name: 'Emma (Det. Vance)',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
    role: 'actor',
    isAudioMuted: false,
    isVideoMuted: false,
    isSpeaking: false,
    audioLevel: 0,
    isRecordingConsented: true,
    isRecordingActive: false,
    isObserver: false,
    networkQuality: 'excellent'
  },
  {
    id: 'user-marcus',
    name: 'Marcus (Officer Miller)',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    role: 'actor',
    isAudioMuted: false,
    isVideoMuted: false,
    isSpeaking: false,
    audioLevel: 0,
    isRecordingConsented: true,
    isRecordingActive: false,
    isObserver: false,
    networkQuality: 'good'
  },
  {
    id: 'user-sarah',
    name: 'Sarah (Script Supervisor)',
    avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&auto=format&fit=crop&q=80',
    role: 'observer',
    isAudioMuted: true,
    isVideoMuted: true,
    isSpeaking: false,
    audioLevel: 0,
    isRecordingConsented: true,
    isRecordingActive: false,
    isObserver: true,
    networkQuality: 'excellent'
  }
];

export const INITIAL_CONVERSATIONS: Conversation[] = [
  {
    id: 'conv-group-scene4',
    name: 'Scene 4 — Rooftop Shoot',
    avatar: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?w=150&auto=format&fit=crop&q=80',
    isGroup: true,
    unreadCount: 2,
    online: true,
    lastMessage: {
      text: 'Emma: Sound levels look solid. Ready for Take 2 when Director is.',
      timestamp: Date.now() - 1000 * 60 * 2,
      status: 'delivered',
      isOutgoing: false
    },
    participants: ['user-director', 'user-emma', 'user-marcus', 'user-sarah']
  },
  {
    id: 'conv-emma',
    name: 'Emma (Det. Vance)',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
    isGroup: false,
    unreadCount: 0,
    online: true,
    lastMessage: {
      text: 'Do we want more hesitation on the phone handover in this take?',
      timestamp: Date.now() - 1000 * 60 * 15,
      status: 'read',
      isOutgoing: false
    }
  },
  {
    id: 'conv-marcus',
    name: 'Marcus (Officer Miller)',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    isGroup: false,
    unreadCount: 0,
    online: true,
    lastMessage: {
      text: 'Got the cue. I will simulate the bad reception line at 01:20.',
      timestamp: Date.now() - 1000 * 60 * 45,
      status: 'read',
      isOutgoing: true
    }
  },
  {
    id: 'conv-sarah',
    name: 'Sarah (Script Supervisor)',
    avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&auto=format&fit=crop&q=80',
    isGroup: false,
    unreadCount: 0,
    online: false,
    lastMessage: {
      text: 'Take 1 logs and sync markers saved.',
      timestamp: Date.now() - 1000 * 60 * 120,
      status: 'read',
      isOutgoing: false
    }
  }
];

export const INITIAL_MESSAGES: Record<string, ChatMessage[]> = {
  'conv-group-scene4': [
    {
      id: 'm1',
      senderId: 'user-director',
      senderName: 'Director Nolan',
      text: 'Welcome cast and crew to SceneCall production room for Scene 4.',
      timestamp: Date.now() - 1000 * 60 * 20,
      status: 'read',
      isOutgoing: true
    },
    {
      id: 'm2',
      senderId: 'user-emma',
      senderName: 'Emma (Det. Vance)',
      text: 'Hey director, camera framing and lavalier mic are calibrated.',
      timestamp: Date.now() - 1000 * 60 * 15,
      status: 'read',
      isOutgoing: false
    },
    {
      id: 'm3',
      senderId: 'user-marcus',
      senderName: 'Marcus (Officer Miller)',
      text: 'Lighting on my end matches the nighttime rooftop key.',
      timestamp: Date.now() - 1000 * 60 * 10,
      status: 'read',
      isOutgoing: false
    },
    {
      id: 'm4',
      senderId: 'user-director',
      senderName: 'Director Nolan',
      text: 'Great. We will do a full rehearsal run on video call. Emma and Marcus please join call.',
      timestamp: Date.now() - 1000 * 60 * 5,
      status: 'read',
      isOutgoing: true
    },
    {
      id: 'm5',
      senderId: 'user-emma',
      senderName: 'Emma (Det. Vance)',
      text: 'Sound levels look solid. Ready for Take 2 when Director is.',
      timestamp: Date.now() - 1000 * 60 * 2,
      status: 'delivered',
      isOutgoing: false
    }
  ],
  'conv-emma': [
    {
      id: 'm-e1',
      senderId: 'user-emma',
      senderName: 'Emma (Det. Vance)',
      text: 'Do we want more hesitation on the phone handover in this take?',
      timestamp: Date.now() - 1000 * 60 * 15,
      status: 'read',
      isOutgoing: false
    }
  ],
  'conv-marcus': [
    {
      id: 'm-m1',
      senderId: 'user-director',
      senderName: 'Director Nolan',
      text: 'Marcus, during the tunnel section we will test the moderate network lag preset.',
      timestamp: Date.now() - 1000 * 60 * 50,
      status: 'read',
      isOutgoing: true
    },
    {
      id: 'm-m2',
      senderId: 'user-marcus',
      senderName: 'Marcus (Officer Miller)',
      text: 'Got the cue. I will simulate the bad reception line at 01:20.',
      timestamp: Date.now() - 1000 * 60 * 45,
      status: 'read',
      isOutgoing: false
    }
  ]
};
