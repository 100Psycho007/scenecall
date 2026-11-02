import React, { useState, useEffect, useRef } from 'react';
import { Sidebar } from './components/messenger/Sidebar.js';
import { ChatArea } from './components/chat/ChatArea.js';
import { OneToOneCallModal } from './components/call/OneToOneCallModal.js';
import { GroupCallModal } from './components/call/GroupCallModal.js';
import { IncomingCallModal } from './components/call/IncomingCallModal.js';
import { DirectorConsole } from './components/director/DirectorConsole.js';
import { WebRTCManager } from './webrtc/WebRTCManager.js';
import { 
  INITIAL_CONVERSATIONS, 
  INITIAL_MESSAGES, 
  INITIAL_PARTICIPANTS 
} from './data/mockData.js';
import { 
  Participant, 
  Conversation, 
  ChatMessage, 
  UserRole, 
  SlateMetadata, 
  RecordingSession,
  NetworkEffectConfig
} from '../shared/types.js';

export const App: React.FC = () => {
  // Current user state
  const [currentUser, setCurrentUser] = useState<Participant>(INITIAL_PARTICIPANTS[0]); // Starts as Director
  const [participants, setParticipants] = useState<Participant[]>(INITIAL_PARTICIPANTS);
  const [conversations, setConversations] = useState<Conversation[]>(INITIAL_CONVERSATIONS);
  const [activeConversationId, setActiveConversationId] = useState<string>(INITIAL_CONVERSATIONS[0].id);
  const [messages, setMessages] = useState<Record<string, ChatMessage[]>>(INITIAL_MESSAGES);

  // Calling states
  const [activeCallType, setActiveCallType] = useState<'none' | 'one-to-one' | 'group'>('none');
  const [incomingCaller, setIncomingCaller] = useState<Participant | null>(null);
  const [activeSpeakerId, setActiveSpeakerId] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Map<string, MediaStream>>(new Map());

  // Director & Recording states
  const [isDirectorConsoleOpen, setIsDirectorConsoleOpen] = useState(false);
  const [activeTakeSlate, setActiveTakeSlate] = useState<SlateMetadata | null>(null);
  const [isRecordingActive, setIsRecordingActive] = useState(false);
  const [recordingSessions, setRecordingSessions] = useState<RecordingSession[]>([]);

  // WebRTC Manager reference
  const webrtcManagerRef = useRef<WebRTCManager | null>(null);

  // Initialize WebRTC and Signaling
  useEffect(() => {
    const initializeManager = async () => {
      // Fetch session token from backend
      try {
        const res = await fetch('/api/auth/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.id,
            name: currentUser.name,
            role: currentUser.role,
            roomId: 'scene-4-production',
            isObserver: currentUser.isObserver
          })
        });
        const { token } = await res.json();

        // Instantiate manager
        const manager = new WebRTCManager(currentUser, {
          onParticipantsUpdated: (updatedList) => {
            setParticipants(prev => {
              const map = new Map(prev.map(p => [p.id, p]));
              for (const p of updatedList) {
                map.set(p.id, p);
              }
              return Array.from(map.values());
            });
          },
          onRemoteStream: (participantId, stream) => {
            setRemoteStreams(prev => new Map(prev).set(participantId, stream));
          },
          onRemoteStreamRemoved: (participantId) => {
            setRemoteStreams(prev => {
              const copy = new Map(prev);
              copy.delete(participantId);
              return copy;
            });
          },
          onActiveSpeakerChanged: (speakerId) => {
            setActiveSpeakerId(speakerId);
          },
          onTakeStateChanged: (session, action) => {
            if (action === 'started') {
              setActiveTakeSlate(session.slate);
              setIsRecordingActive(true);
            } else {
              setIsRecordingActive(false);
              setRecordingSessions(prev => [session, ...prev]);
            }
          },
          onNetworkEffectChanged: (config) => {
            console.log('[NetworkEffect] Applied:', config);
          },
          onChatMessage: (incomingMsg) => {
            setMessages(prev => ({
              ...prev,
              [activeConversationId]: [...(prev[activeConversationId] || []), incomingMsg]
            }));
          },
          onError: (err) => {
            console.error('[WebRTC Error]:', err);
          }
        });

        const stream = await manager.initializeLocalMedia(true, true);
        setLocalStream(stream);

        manager.connectSignaling('scene-4-production', token);
        webrtcManagerRef.current = manager;
      } catch (err) {
        console.warn('Backend connect failed or running in standalone mode:', err);
      }
    };

    initializeManager();

    return () => {
      webrtcManagerRef.current?.cleanup();
    };
  }, [currentUser]);

  // Handle switching perspective / role
  const handleChangeUserRole = (role: UserRole) => {
    const found = INITIAL_PARTICIPANTS.find(p => p.role === role) || INITIAL_PARTICIPANTS[0];
    webrtcManagerRef.current?.cleanup();
    setCurrentUser(found);
  };

  // Handle sending chat message
  const handleSendMessage = (text: string) => {
    const newMsg: ChatMessage = {
      id: `m-${Date.now()}`,
      senderId: currentUser.id,
      senderName: currentUser.name,
      text,
      timestamp: Date.now(),
      status: 'sent',
      isOutgoing: true
    };

    setMessages(prev => ({
      ...prev,
      [activeConversationId]: [...(prev[activeConversationId] || []), newMsg]
    }));

    // Update conversation last message preview
    setConversations(prev => prev.map(c => {
      if (c.id === activeConversationId) {
        return {
          ...c,
          lastMessage: {
            text,
            timestamp: Date.now(),
            status: 'sent',
            isOutgoing: true
          }
        };
      }
      return c;
    }));

    // Send via signaling
    webrtcManagerRef.current?.sendChatMessage(text);
  };

  // Start Call Handler
  const handleStartCall = (isGroup: boolean) => {
    setActiveCallType(isGroup ? 'group' : 'one-to-one');
  };

  const handleEndCall = () => {
    setActiveCallType('none');
  };

  // Toggle Mutes
  const handleToggleAudio = () => {
    if (webrtcManagerRef.current) {
      return webrtcManagerRef.current.toggleAudioMute();
    }
    return false;
  };

  const handleToggleVideo = () => {
    if (webrtcManagerRef.current) {
      return webrtcManagerRef.current.toggleVideoMute();
    }
    return false;
  };

  const handleSwitchCamera = async () => {
    if (webrtcManagerRef.current) {
      return webrtcManagerRef.current.switchCamera();
    }
    return false;
  };

  // Director actions
  const handleStartTake = (slate: SlateMetadata) => {
    webrtcManagerRef.current?.startTake(slate);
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

  const handleToggleObserverMode = () => {
    const updated = !currentUser.isObserver;
    const newParticipant = { ...currentUser, isObserver: updated };
    setCurrentUser(newParticipant);
    if (webrtcManagerRef.current) {
      webrtcManagerRef.current.currentParticipant.isObserver = updated;
    }
  };

  const activeConversation = conversations.find(c => c.id === activeConversationId) || conversations[0];
  const activeChatMessages = messages[activeConversationId] || [];
  const remoteOneToOneParticipant = participants.find(p => p.id !== currentUser.id && !p.isObserver) || participants[1];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-wa-bg-dark font-sans select-none">
      {/* Sidebar with WhatsApp Conversation List */}
      <Sidebar
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={setActiveConversationId}
        currentUser={currentUser}
        onChangeUser={handleChangeUserRole}
        onOpenDirectorConsole={() => setIsDirectorConsoleOpen(true)}
        onStartCall={handleStartCall}
      />

      {/* Main Chat Canvas */}
      <ChatArea
        conversation={activeConversation}
        messages={activeChatMessages}
        currentUser={currentUser}
        onSendMessage={handleSendMessage}
        onStartCall={handleStartCall}
      />

      {/* Incoming Call Screen (WhatsApp Ringing Interface) */}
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

      {/* 1-to-1 Video Call Screen (WhatsApp Calling Experience) */}
      {activeCallType === 'one-to-one' && (
        <OneToOneCallModal
          remoteParticipant={remoteOneToOneParticipant}
          localParticipant={currentUser}
          localStream={localStream}
          remoteStream={remoteStreams.get(remoteOneToOneParticipant.id) || null}
          activeTakeSlate={activeTakeSlate}
          isRecordingActive={isRecordingActive}
          onToggleAudio={handleToggleAudio}
          onToggleVideo={handleToggleVideo}
          onSwitchCamera={handleSwitchCamera}
          onEndCall={handleEndCall}
        />
      )}

      {/* Group Video Call Screen with Active Speaker Spotlight */}
      {activeCallType === 'group' && (
        <GroupCallModal
          roomName={activeConversation.name}
          participants={participants}
          currentUserId={currentUser.id}
          localStream={localStream}
          remoteStreams={remoteStreams}
          activeSpeakerId={activeSpeakerId}
          activeTakeSlate={activeTakeSlate}
          isRecordingActive={isRecordingActive}
          onToggleAudio={handleToggleAudio}
          onToggleVideo={handleToggleVideo}
          onSwitchCamera={handleSwitchCamera}
          onEndCall={handleEndCall}
        />
      )}

      {/* Director Production Console Modal */}
      {isDirectorConsoleOpen && (
        <DirectorConsole
          participants={participants}
          currentUserId={currentUser.id}
          isDirector={currentUser.role === 'director'}
          activeTakeSlate={activeTakeSlate}
          isRecordingActive={isRecordingActive}
          recordingSessions={recordingSessions}
          onStartTake={handleStartTake}
          onStopTake={handleStopTake}
          onApplyNetworkPreset={handleApplyNetworkPreset}
          onResetNetworkEffects={handleResetNetworkEffects}
          onToggleObserverMode={handleToggleObserverMode}
          isObserver={currentUser.isObserver}
          onClose={() => setIsDirectorConsoleOpen(false)}
        />
      )}
    </div>
  );
};
