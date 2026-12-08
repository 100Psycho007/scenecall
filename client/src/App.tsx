import React, { useState, useEffect, useRef } from 'react';
import { Sidebar } from './components/messenger/Sidebar.js';
import { ChatArea } from './components/chat/ChatArea.js';
import { OneToOneCallModal } from './components/call/OneToOneCallModal.js';
import { GroupCallModal, CallToast } from './components/call/GroupCallModal.js';
import { IncomingCallModal } from './components/call/IncomingCallModal.js';
import { DirectorConsole } from './components/director/DirectorConsole.js';
import { JoinLobby } from './components/lobby/JoinLobby.js';
import { WebRTCManager, ConnectionState, PeerStatsSummary } from './webrtc/WebRTCManager.js';
import {
  getServerUrl,
  setServerUrl as saveServerUrl,
  getInviteLink
} from './config.js';
import {
  Participant,
  Conversation,
  ChatMessage,
  UserRole,
  SlateMetadata,
  RecordingSession,
  NetworkEffectConfig,
  VideoFilterPreset
} from '../shared/types.js';

const STORAGE_USER_ID = 'scenecall_user_id';
const STORAGE_USER_NAME = 'scenecall_user_name';
const STORAGE_USER_ROLE = 'scenecall_user_role';
const STORAGE_ROOMS = 'scenecall_rooms';

function getOrCreateUserId(): string {
  let id = localStorage.getItem(STORAGE_USER_ID);
  if (!id) {
    id = `user-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
    localStorage.setItem(STORAGE_USER_ID, id);
  }
  return id;
}

function loadSavedRooms(): Conversation[] {
  try {
    const raw = localStorage.getItem(STORAGE_ROOMS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore invalid storage
  }
  return [];
}

function getInitialRoomFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') || '').trim().toUpperCase();
}

function buildParticipant(id: string, name: string, role: UserRole): Participant {
  return {
    id,
    name,
    avatar: '',
    role,
    isAudioMuted: false,
    isVideoMuted: false,
    isSpeaking: false,
    audioLevel: 0,
    isRecordingConsented: true,
    isRecordingActive: false,
    // Director and Observer join invisibly (private monitoring) by default
    isObserver: role === 'director' || role === 'observer',
    networkQuality: 'excellent'
  };
}

export const App: React.FC = () => {
  const urlRoomCode = useRef(getInitialRoomFromUrl());

  const [serverUrl, setServerUrlState] = useState<string>(() => getServerUrl());
  const [currentUser, setCurrentUser] = useState<Participant>(() => {
    const id = getOrCreateUserId();
    const savedName = localStorage.getItem(STORAGE_USER_NAME) || '';
    const savedRole = (localStorage.getItem(STORAGE_USER_ROLE) as UserRole) || 'actor';
    return buildParticipant(id, savedName || 'Guest', savedRole);
  });

  const [conversations, setConversations] = useState<Conversation[]>(() => loadSavedRooms());
  const [activeConversationId, setActiveConversationId] = useState<string>(() => {
    const saved = loadSavedRooms();
    return saved[0]?.id || '';
  });

  const [showLobby, setShowLobby] = useState<boolean>(() => {
    const savedName = localStorage.getItem(STORAGE_USER_NAME);
    const savedRooms = loadSavedRooms();
    return !savedName || savedRooms.length === 0 || Boolean(urlRoomCode.current);
  });

  // Mobile navigation: show list or chat on small screens
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('chat');

  // Live room state
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<Record<string, ChatMessage[]>>({});
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');

  // Calling states
  const [activeCallType, setActiveCallType] = useState<'none' | 'one-to-one' | 'group'>('none');
  const [isCallMinimized, setIsCallMinimized] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [toasts, setToasts] = useState<CallToast[]>([]);
  const [incomingCaller, setIncomingCaller] = useState<Participant | null>(null);
  const [activeSpeakerId, setActiveSpeakerId] = useState<string | null>(null);
  const [globalPinnedId, setGlobalPinnedId] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [isUsingFallbackMedia, setIsUsingFallbackMedia] = useState(false);
  const [liveStats, setLiveStats] = useState<PeerStatsSummary | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Map<string, MediaStream>>(new Map());

  const participantsRef = useRef<Participant[]>([]);
  const currentUserRef = useRef<Participant>(currentUser);
  useEffect(() => {
    participantsRef.current = participants;
  }, [participants]);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const pushToast = (text: string, type: 'join' | 'leave' | 'info' = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  // Continuous call timer (persists even when minimized to chat)
  useEffect(() => {
    if (activeCallType === 'none') {
      setCallDuration(0);
      return;
    }
    const timer = setInterval(() => setCallDuration((d) => d + 1), 1000);
    return () => clearInterval(timer);
  }, [activeCallType]);

  // Director & Recording states
  const [isDirectorConsoleOpen, setIsDirectorConsoleOpen] = useState(false);
  const [activeTakeSlate, setActiveTakeSlate] = useState<SlateMetadata | null>(null);
  const [isRecordingActive, setIsRecordingActive] = useState(false);
  const [recordingSessions, setRecordingSessions] = useState<RecordingSession[]>([]);
  const [networkEffects, setNetworkEffects] = useState<Record<string, NetworkEffectConfig>>({});
  const [videoFilters, setVideoFilters] = useState<Record<string, VideoFilterPreset>>({});
  const [frozenParticipants, setFrozenParticipants] = useState<Record<string, boolean>>({});
  const [actorCueText, setActorCueText] = useState<string>('');
  const [syncFlashLabel, setSyncFlashLabel] = useState<string | null>(null);

  const playSyncBeep = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1000; // Standard 1 kHz film sync tone
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.13);
      setTimeout(() => ctx.close().catch(() => {}), 250);
    } catch {
      // Ignore audio context restriction
    }
  };

  const webrtcManagerRef = useRef<WebRTCManager | null>(null);

  // Persist rooms list
  useEffect(() => {
    localStorage.setItem(STORAGE_ROOMS, JSON.stringify(conversations));
  }, [conversations]);

  // Connect to signaling & WebRTC whenever active room, user, or serverUrl changes
  useEffect(() => {
    if (!activeConversationId || showLobby) {
      return;
    }

    let cancelled = false;

    const initializeManager = async () => {
      setParticipants([currentUser]);
      setRemoteStreams(new Map());
      setConnectionState('connecting');

      let token: string | undefined;
      try {
        const res = await fetch(`${serverUrl}/api/auth/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.id,
            name: currentUser.name,
            role: currentUser.role,
            roomId: activeConversationId,
            isObserver: currentUser.isObserver
          })
        });
        if (res.ok) {
          const data = await res.json();
          token = data.token;
        }
      } catch (err) {
        console.warn('Token fetch failed, attempting direct WebSocket signaling:', err);
      }

      if (cancelled) return;

      const manager = new WebRTCManager(currentUser, {
        onConnectionStateChanged: (state) => {
          if (!cancelled) setConnectionState(state);
        },
        onParticipantsUpdated: (updatedList) => {
          if (cancelled) return;
          setParticipants(() => {
            const map = new Map<string, Participant>();
            map.set(currentUser.id, currentUser);
            for (const p of updatedList) {
              map.set(p.id, p);
            }
            return Array.from(map.values());
          });
        },
        onParticipantJoined: (newParticipant) => {
          if (cancelled) return;
          setParticipants((prev) => {
            const exists = prev.some((p) => p.id === newParticipant.id);
            if (exists) {
              return prev.map((p) => (p.id === newParticipant.id ? newParticipant : p));
            }
            return [...prev, newParticipant];
          });
          // Show join popup (respect invisible Director/Observer privacy for actors)
          const viewerIsDirector = currentUserRef.current.role === 'director';
          if (!newParticipant.isObserver || viewerIsDirector) {
            const suffix = newParticipant.isObserver ? ` (${newParticipant.role})` : '';
            pushToast(`${newParticipant.name}${suffix} joined the call`, 'join');
          }
        },
        onParticipantLeft: (participantId) => {
          if (cancelled) return;
          const leaving = participantsRef.current.find((p) => p.id === participantId);
          setParticipants((prev) => prev.filter((p) => p.id !== participantId));
          if (leaving) {
            const viewerIsDirector = currentUserRef.current.role === 'director';
            if (!leaving.isObserver || viewerIsDirector) {
              pushToast(`${leaving.name} left the call`, 'leave');
            }
          }
        },
        onParticipantStateChanged: (participantId, updates) => {
          if (cancelled) return;
          setParticipants((prev) =>
            prev.map((p) => (p.id === participantId ? { ...p, ...updates } : p))
          );
        },
        onRoleChanged: ({ targetParticipantId, newRole, isObserver, participants: updatedList }) => {
          if (cancelled) return;
          if (targetParticipantId === currentUser.id) {
            localStorage.setItem(STORAGE_USER_ROLE, newRole);
            setCurrentUser((prev) => ({ ...prev, role: newRole, isObserver }));
          }
          setParticipants(() => {
            const map = new Map<string, Participant>();
            for (const p of updatedList) {
              map.set(p.id, p);
            }
            return Array.from(map.values());
          });
        },
        onPinnedParticipantChanged: (targetId) => {
          if (!cancelled) setGlobalPinnedId(targetId);
        },
        onVideoFilterChanged: (targetParticipantId, filter) => {
          if (cancelled) return;
          setVideoFilters((prev) => ({
            ...prev,
            [targetParticipantId]: filter
          }));
          if (targetParticipantId === currentUserRef.current.id) {
            webrtcManagerRef.current?.setLowLightCameraBoost(filter === 'lowlight');
          }
        },
        onSessionTerminated: (terminatedBy) => {
          if (cancelled) return;
          setActiveCallType('none');
          setIsCallMinimized(false);
          setGlobalPinnedId(null);
          setIsRecordingActive(false);
          pushToast(`Session ended by ${terminatedBy}`, 'leave');
        },
        onSyncClap: (label) => {
          if (cancelled) return;
          playSyncBeep();
          setSyncFlashLabel(label);
          setTimeout(() => setSyncFlashLabel(null), 350);
        },
        onParticipantRenamed: (targetParticipantId, newName) => {
          if (cancelled) return;
          if (targetParticipantId === currentUserRef.current.id) {
            setCurrentUser((prev) => ({ ...prev, name: newName }));
          }
          setParticipants((prev) =>
            prev.map((p) => (p.id === targetParticipantId ? { ...p, name: newName } : p))
          );
        },
        onActorCueReceived: (text) => {
          if (cancelled) return;
          setActorCueText(text);
        },
        onParticipantFrozenChanged: (targetParticipantId, frozen) => {
          if (cancelled) return;
          setFrozenParticipants((prev) => ({ ...prev, [targetParticipantId]: frozen }));
        },
        onRemoteStream: (participantId, stream) => {
          if (cancelled) return;
          setRemoteStreams((prev) => new Map(prev).set(participantId, stream));
        },
        onRemoteStreamRemoved: (participantId) => {
          if (cancelled) return;
          setRemoteStreams((prev) => {
            const copy = new Map(prev);
            copy.delete(participantId);
            return copy;
          });
        },
        onActiveSpeakerChanged: (speakerId) => {
          if (!cancelled) setActiveSpeakerId(speakerId);
        },
        onTakeStateChanged: (session, action) => {
          if (cancelled) return;
          if (action === 'started') {
            setActiveTakeSlate(session.slate);
            setIsRecordingActive(true);
          } else {
            setIsRecordingActive(false);
            setRecordingSessions((prev) => [session, ...prev]);
          }
        },
        onNetworkEffectChanged: (config) => {
          if (cancelled || !config) return;
          setNetworkEffects((prev) => ({
            ...prev,
            [config.targetParticipantId]: config
          }));
        },
        onChatMessage: (incomingMsg: ChatMessage) => {
          if (cancelled) return;
          if (incomingMsg.senderId === currentUser.id) return;
          const normalized: ChatMessage = {
            ...incomingMsg,
            isOutgoing: false
          };
          setMessages((prev) => ({
            ...prev,
            [activeConversationId]: [...(prev[activeConversationId] || []), normalized]
          }));
          setConversations((prev) =>
            prev.map((c) =>
              c.id === activeConversationId
                ? {
                    ...c,
                    lastMessage: {
                      text: `${incomingMsg.senderName}: ${incomingMsg.text}`,
                      timestamp: incomingMsg.timestamp || Date.now(),
                      isOutgoing: false
                    }
                  }
                : c
            )
          );
        },
        onError: (err) => {
          console.error('[WebRTC Error]:', err);
        }
      });

      const stream = await manager.initializeLocalMedia(true, true);
      if (cancelled) {
        manager.cleanup();
        return;
      }

      setLocalStream(stream);
      setIsUsingFallbackMedia(manager.isUsingFallbackMedia);
      manager.connectSignaling(activeConversationId, token, serverUrl);
      webrtcManagerRef.current = manager;
    };

    initializeManager();

    return () => {
      cancelled = true;
      webrtcManagerRef.current?.cleanup();
      webrtcManagerRef.current = null;
      setLocalStream(null);
      setRemoteStreams(new Map());
    };
  }, [activeConversationId, currentUser.id, currentUser.name, serverUrl, showLobby]);

  // Enter / Create Room from Lobby
  const handleEnterRoom = ({
    userName,
    role,
    roomCode,
    roomName,
    serverUrl: chosenServerUrl,
    startCallImmediately
  }: {
    userName: string;
    role: UserRole;
    roomCode: string;
    roomName: string;
    serverUrl: string;
    startCallImmediately: boolean;
  }) => {
    localStorage.setItem(STORAGE_USER_NAME, userName);
    localStorage.setItem(STORAGE_USER_ROLE, role);
    saveServerUrl(chosenServerUrl);
    setServerUrlState(chosenServerUrl);

    const updatedUser = buildParticipant(currentUser.id, userName, role);
    setCurrentUser(updatedUser);

    setConversations((prev) => {
      const existing = prev.find((c) => c.id === roomCode);
      if (existing) return prev;
      const newRoom: Conversation = {
        id: roomCode,
        name: roomName,
        avatar: '',
        isGroup: true,
        unreadCount: 0,
        lastMessage: {
          text: `Joined room ${roomCode}`,
          timestamp: Date.now()
        },
        online: true
      };
      return [newRoom, ...prev];
    });

    setActiveConversationId(roomCode);
    setMobileView('chat');
    setShowLobby(false);
    urlRoomCode.current = '';

    // Clear ?room= from URL after joining
    if (typeof window !== 'undefined' && window.location.search.includes('room=')) {
      const cleanUrl = window.location.origin + window.location.pathname;
      window.history.replaceState({}, '', cleanUrl);
    }

    if (startCallImmediately) {
      setActiveCallType('group');
    }
  };

  // Send chat message
  const handleSendMessage = (text: string) => {
    if (!activeConversationId) return;
    const newMsg: ChatMessage = {
      id: `m-${Date.now()}`,
      senderId: currentUser.id,
      senderName: currentUser.name,
      text,
      timestamp: Date.now(),
      status: 'sent',
      isOutgoing: true
    };

    setMessages((prev) => ({
      ...prev,
      [activeConversationId]: [...(prev[activeConversationId] || []), newMsg]
    }));

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversationId
          ? {
              ...c,
              lastMessage: {
                text,
                timestamp: Date.now(),
                status: 'sent',
                isOutgoing: true
              }
            }
          : c
      )
    );

    webrtcManagerRef.current?.sendChatMessage(text);
  };

  const handleStartCall = (isGroup: boolean) => {
    if (!activeConversationId) return;
    setIsCallMinimized(false);
    setActiveCallType(isGroup ? 'group' : 'one-to-one');
    // If local camera tracks ended while out of call, re-acquire cleanly
    const hasLiveVideo =
      localStream && localStream.getVideoTracks().some((t) => t.readyState === 'live');
    if (!hasLiveVideo && webrtcManagerRef.current) {
      handleEnableCameraAndMic().catch(() => {});
    }
  };

  const handleEndCall = () => {
    setActiveCallType('none');
    setIsCallMinimized(false);
  };

  // Poll live WebRTC performance stats every 2s while in a call
  useEffect(() => {
    if (activeCallType === 'none') {
      setLiveStats(null);
      return;
    }
    const interval = setInterval(async () => {
      if (webrtcManagerRef.current) {
        const s = await webrtcManagerRef.current.getLiveStats();
        setLiveStats(s);
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [activeCallType]);

  const handleEnableCameraAndMic = async () => {
    if (!webrtcManagerRef.current) return;
    const stream = await webrtcManagerRef.current.enableCameraAndMic();
    setLocalStream(stream);
    setIsUsingFallbackMedia(webrtcManagerRef.current.isUsingFallbackMedia);
  };

  const handleToggleAudio = () => {
    return webrtcManagerRef.current ? webrtcManagerRef.current.toggleAudioMute() : false;
  };

  const handleToggleVideo = () => {
    return webrtcManagerRef.current ? webrtcManagerRef.current.toggleVideoMute() : false;
  };

  const handleSwitchCamera = async () => {
    return webrtcManagerRef.current ? webrtcManagerRef.current.switchCamera() : false;
  };

  const handleStartTake = (slate: SlateMetadata) => {
    webrtcManagerRef.current?.startTake(slate);
    webrtcManagerRef.current?.triggerSyncClap(`${slate.scene} • T${slate.take}`);
    setActiveTakeSlate(slate);
    setIsRecordingActive(true);
  };

  const handleStopTake = () => {
    if (activeTakeSlate) {
      const takeId = `take-${Date.now()}-${activeTakeSlate.scene}-T${activeTakeSlate.take}`;
      webrtcManagerRef.current?.stopTake(takeId);
    }
    setIsRecordingActive(false);
  };

  const handleApplyNetworkPreset = (targetId: string, preset: 'mild' | 'moderate' | 'severe' | 'off') => {
    webrtcManagerRef.current?.applyNetworkEffectPreset(targetId, preset);
  };

  const handleResetNetworkEffects = () => {
    for (const p of participants) {
      webrtcManagerRef.current?.applyNetworkEffectPreset(p.id, 'off');
    }
  };

  const handleChangeParticipantRole = (targetId: string, newRole: UserRole) => {
    webrtcManagerRef.current?.changeParticipantRole(targetId, newRole);
  };

  const handlePinParticipant = (targetId: string | null) => {
    setGlobalPinnedId(targetId);
    webrtcManagerRef.current?.pinParticipant(targetId);
  };

  const handleToggleObserverMode = () => {
    const updated = !currentUser.isObserver;
    const newParticipant = { ...currentUser, isObserver: updated };
    setCurrentUser(newParticipant);
    setParticipants((prev) =>
      prev.map((p) => (p.id === currentUser.id ? { ...p, isObserver: updated } : p))
    );
    webrtcManagerRef.current?.setObserverVisibility(updated);
  };

  const handleRemoteMicControl = (targetId: string, muted: boolean) => {
    webrtcManagerRef.current?.setRemoteParticipantMicMuted(targetId, muted);
  };

  const handleSetVideoFilter = (targetId: string, filter: VideoFilterPreset) => {
    setVideoFilters((prev) => ({ ...prev, [targetId]: filter }));
    webrtcManagerRef.current?.setParticipantVideoFilter(targetId, filter);
  };

  const handleTerminateSession = () => {
    webrtcManagerRef.current?.terminateSession();
    setActiveCallType('none');
    setIsCallMinimized(false);
  };

  const handleTriggerSyncClap = () => {
    const label = activeTakeSlate
      ? `${activeTakeSlate.scene} • T${activeTakeSlate.take}`
      : 'SYNC CLAP';
    webrtcManagerRef.current?.triggerSyncClap(label);
  };

  const handleRenameParticipant = (targetId: string, newName: string) => {
    webrtcManagerRef.current?.renameParticipant(targetId, newName);
  };

  const handleSendActorCue = (targetId: string | null, text: string) => {
    webrtcManagerRef.current?.sendActorCue(targetId, text);
  };

  const handleSetParticipantFrozen = (targetId: string, frozen: boolean) => {
    setFrozenParticipants((prev) => ({ ...prev, [targetId]: frozen }));
    webrtcManagerRef.current?.setParticipantFrozen(targetId, frozen);
  };

  const activeConversation = conversations.find((c) => c.id === activeConversationId) || null;
  const activeChatMessages = activeConversationId ? messages[activeConversationId] || [] : [];
  const inviteLink = activeConversationId ? getInviteLink(activeConversationId, serverUrl) : '';
  const remoteOneToOneParticipant =
    participants.find((p) => p.id !== currentUser.id && !p.isObserver) || currentUser;

  return (
    <div className="flex h-full w-full overflow-hidden bg-wa-bg-dark font-sans select-none safe-area-shell">
      {/* Rooms Sidebar (hidden on mobile when viewing a chat) */}
      <Sidebar
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={(id) => {
          setActiveConversationId(id);
          setMobileView('chat');
        }}
        currentUser={currentUser}
        connectionState={connectionState}
        onlineCount={participants.length}
        onOpenLobby={() => setShowLobby(true)}
        onOpenDirectorConsole={() => setIsDirectorConsoleOpen(true)}
        onStartCall={handleStartCall}
        className={mobileView === 'chat' && activeConversation ? 'hidden md:flex' : 'flex'}
      />

      {/* Active Room Chat Area */}
      {activeConversation ? (
        <ChatArea
          conversation={activeConversation}
          messages={activeChatMessages}
          currentUser={currentUser}
          participants={participants}
          connectionState={connectionState}
          inviteLink={inviteLink}
          isCallActive={activeCallType !== 'none'}
          callDuration={callDuration}
          toasts={toasts}
          onSendMessage={handleSendMessage}
          onStartCall={handleStartCall}
          onReturnToCall={() => setIsCallMinimized(false)}
          onEndCall={handleEndCall}
          onOpenDirectorConsole={() => setIsDirectorConsoleOpen(true)}
          onBack={() => setMobileView('list')}
          className={mobileView === 'list' ? 'hidden md:flex' : 'flex'}
        />
      ) : (
        <div className="hidden md:flex flex-1 flex-col items-center justify-center bg-[#0b141a] text-center p-8">
          <h2 className="text-xl font-semibold text-wa-text-primary-dark mb-2">
            Welcome to SceneCall
          </h2>
          <p className="text-sm text-wa-text-secondary-dark max-w-sm mb-4">
            Create a call room or join with a code so anyone can jump into your live video call and chat.
          </p>
          <button
            type="button"
            onClick={() => setShowLobby(true)}
            className="px-5 py-2.5 rounded-full bg-[#00a884] text-[#111b21] font-semibold text-sm hover:bg-[#06cf9c] transition-colors"
          >
            Create or Join Call Room
          </button>
        </div>
      )}

      {/* Create / Join Room Lobby Modal */}
      {showLobby && (
        <JoinLobby
          initialName={localStorage.getItem(STORAGE_USER_NAME) || ''}
          initialRole={currentUser.role}
          initialRoomCode={urlRoomCode.current}
          serverUrl={serverUrl}
          canClose={conversations.length > 0}
          onClose={() => setShowLobby(false)}
          onEnterRoom={handleEnterRoom}
        />
      )}

      {/* Incoming Call Modal */}
      {incomingCaller && (
        <IncomingCallModal
          caller={incomingCaller}
          isVideo={true}
          onAccept={() => {
            setIncomingCaller(null);
            setActiveCallType('one-to-one');
          }}
          onDecline={() => setIncomingCaller(null)}
        />
      )}

      {/* 1-to-1 Video Call */}
      {activeCallType === 'one-to-one' && activeConversation && (
        <OneToOneCallModal
          remoteParticipant={remoteOneToOneParticipant}
          localParticipant={currentUser}
          localStream={localStream}
          remoteStream={
            remoteOneToOneParticipant.id !== currentUser.id
              ? remoteStreams.get(remoteOneToOneParticipant.id) || null
              : null
          }
          activeTakeSlate={activeTakeSlate}
          isRecordingActive={isRecordingActive}
          onToggleAudio={handleToggleAudio}
          onToggleVideo={handleToggleVideo}
          onSwitchCamera={handleSwitchCamera}
          onEndCall={handleEndCall}
        />
      )}

      {/* Group Video Call */}
      {activeCallType === 'group' && !isCallMinimized && activeConversation && (
        <GroupCallModal
          roomName={activeConversation.name}
          roomCode={activeConversation.id}
          inviteLink={inviteLink}
          serverUrl={serverUrl}
          participants={participants}
          currentUser={currentUser}
          localStream={localStream}
          remoteStreams={remoteStreams}
          activeSpeakerId={activeSpeakerId}
          globalPinnedId={globalPinnedId}
          activeTakeSlate={activeTakeSlate}
          isRecordingActive={isRecordingActive}
          callDuration={callDuration}
          toasts={toasts}
          networkEffects={networkEffects}
          videoFilters={videoFilters}
          frozenParticipants={frozenParticipants}
          actorCueText={actorCueText}
          syncFlashLabel={syncFlashLabel}
          isUsingFallbackMedia={isUsingFallbackMedia}
          liveStats={liveStats}
          onEnableCameraAndMic={handleEnableCameraAndMic}
          onToggleAudio={handleToggleAudio}
          onToggleVideo={handleToggleVideo}
          onSwitchCamera={handleSwitchCamera}
          onChangeParticipantRole={handleChangeParticipantRole}
          onPinParticipant={handlePinParticipant}
          onApplyNetworkPreset={handleApplyNetworkPreset}
          onRemoteMicControl={handleRemoteMicControl}
          onSetVideoFilter={handleSetVideoFilter}
          onTriggerSyncClap={handleTriggerSyncClap}
          onRenameParticipant={handleRenameParticipant}
          onSendActorCue={handleSendActorCue}
          onDismissActorCue={() => setActorCueText('')}
          onSetParticipantFrozen={handleSetParticipantFrozen}
          onTerminateSession={handleTerminateSession}
          onNotify={(msg) => pushToast(msg, 'info')}
          onToggleObserverMode={handleToggleObserverMode}
          onOpenDirectorConsole={() => setIsDirectorConsoleOpen(true)}
          onMinimizeToChat={() => setIsCallMinimized(true)}
          onEndCall={handleEndCall}
        />
      )}

      {/* Optional Director Production Console */}
      {isDirectorConsoleOpen && (
        <DirectorConsole
          participants={participants}
          currentUserId={currentUser.id}
          isDirector={currentUser.role === 'director'}
          isObserver={currentUser.isObserver}
          isRecordingActive={isRecordingActive}
          activeTakeSlate={activeTakeSlate}
          recordingSessions={recordingSessions}
          onStartTake={handleStartTake}
          onStopTake={handleStopTake}
          onApplyNetworkPreset={handleApplyNetworkPreset}
          onResetNetworkEffects={handleResetNetworkEffects}
          onToggleObserverMode={handleToggleObserverMode}
          onClose={() => setIsDirectorConsoleOpen(false)}
        />
      )}
    </div>
  );
};
