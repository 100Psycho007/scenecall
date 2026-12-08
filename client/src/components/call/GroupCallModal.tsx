import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  PhoneOff,
  SwitchCamera,
  Pin,
  PinOff,
  Radio,
  Lock,
  Share2,
  Check,
  Users,
  Clapperboard,
  Eye,
  EyeOff,
  X,
  MessageSquare,
  UserPlus
} from 'lucide-react';
import { Participant, SlateMetadata, UserRole } from '../../../shared/types.js';

export interface CallToast {
  id: string;
  text: string;
  type: 'join' | 'leave' | 'info';
}

interface GroupCallModalProps {
  roomName: string;
  roomCode?: string;
  inviteLink?: string;
  participants: Participant[];
  currentUser: Participant;
  localStream: MediaStream | null;
  remoteStreams: Map<string, MediaStream>;
  activeSpeakerId: string | null;
  globalPinnedId: string | null;
  activeTakeSlate: SlateMetadata | null;
  isRecordingActive: boolean;
  callDuration: number;
  toasts: CallToast[];
  onToggleAudio: () => boolean;
  onToggleVideo: () => boolean;
  onSwitchCamera: () => Promise<boolean>;
  onChangeParticipantRole: (targetId: string, newRole: UserRole) => void;
  onPinParticipant: (targetId: string | null) => void;
  onToggleObserverMode: () => void;
  onOpenDirectorConsole: () => void;
  onMinimizeToChat: () => void;
  onEndCall: () => void;
}

const VideoElement: React.FC<{
  stream: MediaStream;
  muted: boolean;
  mirror: boolean;
}> = ({ stream, muted, mirror }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const trackSignature = stream
    .getTracks()
    .map((t) => `${t.id}:${t.readyState}:${t.enabled}`)
    .join('|');

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    const tryPlay = () => {
      el.play().catch(() => {});
    };
    tryPlay();
    el.addEventListener('loadedmetadata', tryPlay);
    return () => {
      el.removeEventListener('loadedmetadata', tryPlay);
    };
  }, [stream, trackSignature]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={`w-full h-full object-cover ${mirror ? 'transform -scale-x-100' : ''}`}
    />
  );
};

export const GroupCallModal: React.FC<GroupCallModalProps> = ({
  roomName,
  roomCode,
  inviteLink,
  participants,
  currentUser,
  localStream,
  remoteStreams,
  activeSpeakerId,
  globalPinnedId,
  activeTakeSlate,
  isRecordingActive,
  callDuration,
  toasts,
  onToggleAudio,
  onToggleVideo,
  onSwitchCamera,
  onChangeParticipantRole,
  onPinParticipant,
  onToggleObserverMode,
  onOpenDirectorConsole,
  onMinimizeToChat,
  onEndCall
}) => {
  const [localPinnedId, setLocalPinnedId] = useState<string | null>(null);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [showParticipantsDrawer, setShowParticipantsDrawer] = useState(false);

  const isDirector = currentUser.role === 'director';
  const effectivePinnedId = globalPinnedId || localPinnedId;
  const onCameraParticipants = participants.filter((p) => !p.isObserver);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase() || 'SC';
  };

  const handleShareInvite = async () => {
    if (!inviteLink || !isDirector) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join ${roomName} on SceneCall`,
          text: `Join my call! Room Code: ${roomCode || ''}`,
          url: inviteLink
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      window.prompt('Copy invite link:', inviteLink);
    }
  };

  const handlePinClick = (participantId: string) => {
    const nextPin = effectivePinnedId === participantId ? null : participantId;
    if (isDirector) {
      onPinParticipant(nextPin);
      setLocalPinnedId(null);
    } else {
      setLocalPinnedId(nextPin);
    }
  };

  const handleAudioToggle = () => {
    const muted = onToggleAudio();
    setIsAudioMuted(muted);
  };

  const handleVideoToggle = () => {
    const muted = onToggleVideo();
    setIsVideoMuted(muted);
  };

  const getGridClass = (count: number) => {
    if (count <= 1) return 'grid-cols-1';
    if (count === 2) return 'grid-cols-1 sm:grid-cols-2';
    if (count <= 4) return 'grid-cols-2';
    return 'grid-cols-2 md:grid-cols-3';
  };

  const pinnedParticipant = effectivePinnedId
    ? onCameraParticipants.find((p) => p.id === effectivePinnedId) || null
    : null;
  const otherParticipants = pinnedParticipant
    ? onCameraParticipants.filter((p) => p.id !== pinnedParticipant.id)
    : onCameraParticipants;

  const renderTile = (participant: Participant, isCompact: boolean = false) => {
    const isMe = participant.id === currentUser.id;
    const isSpeaking = activeSpeakerId === participant.id || participant.isSpeaking;
    const isPinned = effectivePinnedId === participant.id;
    const stream = isMe ? localStream : remoteStreams.get(participant.id) || null;
    const hasVideoTrack = Boolean(
      stream && stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
    );
    const mutedVideo = isMe ? isVideoMuted : participant.isVideoMuted;

    return (
      <div
        key={participant.id}
        className={`relative rounded-2xl overflow-hidden bg-[#152028] ring-1 ring-white/10 shadow-xl flex items-center justify-center transition-all duration-200 ${
          isSpeaking ? 'speaker-active-glow' : ''
        } ${isPinned ? 'ring-2 ring-amber-400/90' : ''} ${
          isCompact
            ? 'h-full aspect-video flex-shrink-0 min-w-[128px] sm:min-w-[168px]'
            : 'w-full h-full'
        }`}
      >
        {stream && hasVideoTrack && !mutedVideo ? (
          <VideoElement stream={stream} muted={isMe} mirror={isMe} />
        ) : (
          <div className="flex flex-col items-center justify-center space-y-2 p-3">
            <div
              className={`${
                isCompact ? 'w-11 h-11 text-sm' : 'w-20 h-20 text-2xl'
              } rounded-full bg-[#00a884]/15 ring-1 ring-[#00a884]/40 flex items-center justify-center font-bold text-[#00a884]`}
            >
              {getInitials(participant.name)}
            </div>
            <span className="text-xs sm:text-sm font-medium text-[#e9edef] truncate max-w-[130px]">
              {participant.name}
            </span>
          </div>
        )}

        {/* Hidden audio playback when remote camera is off */}
        {!isMe && stream && (!hasVideoTrack || mutedVideo) && (
          <audio
            ref={(el) => {
              if (el && el.srcObject !== stream) {
                el.srcObject = stream;
                el.play().catch(() => {});
              }
            }}
            autoPlay
          />
        )}

        {/* Subtle bottom scrim for legibility */}
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/70 via-black/25 to-transparent pointer-events-none" />

        {/* Pin Button */}
        <button
          type="button"
          onClick={() => handlePinClick(participant.id)}
          className={`absolute top-2.5 right-2.5 p-1.5 rounded-full backdrop-blur-md transition-all ${
            isPinned
              ? 'bg-amber-400 text-[#111b21] shadow'
              : 'bg-black/45 text-white/85 hover:bg-black/70 hover:text-white'
          }`}
          title={isPinned ? 'Unpin' : isDirector ? 'Pin for Everyone' : 'Pin on My Screen'}
        >
          {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
        </button>

        {/* Name & Mute Pill */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
          <div className="bg-black/55 backdrop-blur-md border border-white/10 px-2.5 py-1 rounded-full flex items-center space-x-1.5 max-w-full">
            <span className="text-xs font-medium text-white truncate">
              {participant.name}
              {isMe ? ' (You)' : ''}
            </span>
            {participant.role === 'director' && (
              <span className="text-[10px] bg-amber-500/25 text-amber-300 px-1.5 rounded font-semibold uppercase">
                Dir
              </span>
            )}
            {(isMe ? isAudioMuted : participant.isAudioMuted) && (
              <MicOff className="w-3 h-3 text-red-400 flex-shrink-0" />
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#091016] flex flex-col overflow-hidden select-none safe-area-shell">
      {/* Top Bar */}
      <div className="px-3 sm:px-5 py-2.5 bg-[#111b21]/90 backdrop-blur-md border-b border-white/5 flex items-center justify-between gap-2 flex-shrink-0 z-20">
        <div className="flex items-center space-x-2.5 min-w-0">
          <button
            type="button"
            onClick={onMinimizeToChat}
            className="p-2 rounded-full bg-white/5 hover:bg-white/15 text-[#e9edef] transition-colors flex-shrink-0"
            title="Open Chat (Stay in Call)"
          >
            <MessageSquare className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <h2 className="text-[#e9edef] font-semibold text-sm sm:text-base leading-tight truncate">
                {roomName}
              </h2>
              {currentUser.isObserver && (
                <span className="text-[10px] bg-purple-500/25 border border-purple-400/30 text-purple-200 px-2 py-0.5 rounded-full font-medium flex items-center space-x-1 flex-shrink-0">
                  <EyeOff className="w-3 h-3" />
                  <span className="hidden xs:inline">{isDirector ? 'Invisible' : 'Observer'}</span>
                </span>
              )}
            </div>
            <div className="flex items-center space-x-1.5 text-[11px] text-[#8696a0]">
              <span className="font-mono text-[#00a884]">{formatDuration(callDuration)}</span>
              <span>•</span>
              <span>{onCameraParticipants.length} on screen</span>
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline-flex items-center text-emerald-400/90">
                <Lock className="w-3 h-3 mr-0.5" /> Encrypted
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2 flex-shrink-0">
          {/* Director-only Invite Button */}
          {isDirector && inviteLink && (
            <button
              type="button"
              onClick={handleShareInvite}
              className="bg-[#00a884] hover:bg-[#06cf9c] text-[#111b21] px-3 py-1.5 rounded-full flex items-center space-x-1.5 text-xs font-semibold shadow transition-colors"
              title="Share Invite Link (Director Only)"
            >
              {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copiedInvite ? 'Copied!' : roomCode ? roomCode : 'Invite'}</span>
            </button>
          )}

          {/* Recording Badge */}
          {isRecordingActive && activeTakeSlate && (
            <div className="bg-red-600/90 text-white px-2.5 py-1 rounded-full flex items-center space-x-1.5 shadow animate-pulse">
              <Radio className="w-3.5 h-3.5" />
              <span className="text-[11px] font-bold font-mono uppercase">
                REC T{activeTakeSlate.take}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Live Join / Leave Toast Popups */}
      {toasts.length > 0 && (
        <div className="pointer-events-none fixed top-16 inset-x-0 z-40 flex flex-col items-center space-y-1.5 px-4">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="bg-[#202c33]/95 backdrop-blur-md border border-white/10 text-[#e9edef] text-xs font-medium px-3.5 py-2 rounded-full shadow-xl flex items-center space-x-2"
            >
              <UserPlus
                className={`w-3.5 h-3.5 flex-shrink-0 ${
                  t.type === 'join'
                    ? 'text-[#00a884]'
                    : t.type === 'leave'
                    ? 'text-amber-400'
                    : 'text-sky-400'
                }`}
              />
              <span>{t.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Main Video Stage */}
      <div className="flex-1 p-2.5 sm:p-4 flex flex-col gap-2.5 overflow-hidden min-h-0">
        {onCameraParticipants.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6 space-y-3">
            <div className="w-16 h-16 rounded-full bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-300">
              <EyeOff className="w-7 h-7" />
            </div>
            <div className="text-[#e9edef] font-medium text-base">
              Waiting for participants to join...
            </div>
            <p className="text-xs text-[#8696a0] max-w-sm">
              {isDirector
                ? 'You are monitoring invisibly. Share the room code above so people can join, or step on-camera from the Roles menu.'
                : 'On-camera participants will appear here as soon as they join.'}
            </p>
          </div>
        ) : pinnedParticipant ? (
          <>
            <div className="flex-1 min-h-0 w-full max-w-6xl mx-auto">
              {renderTile(pinnedParticipant, false)}
            </div>
            {otherParticipants.length > 0 && (
              <div className="h-24 sm:h-32 flex items-center gap-2 overflow-x-auto pb-0.5 px-1 justify-start sm:justify-center flex-shrink-0">
                {otherParticipants.map((p) => renderTile(p, true))}
              </div>
            )}
          </>
        ) : (
          <div
            className={`w-full h-full max-w-6xl mx-auto grid gap-2.5 ${getGridClass(
              onCameraParticipants.length
            )}`}
          >
            {onCameraParticipants.map((p) => renderTile(p, false))}
          </div>
        )}
      </div>

      {/* Bottom Floating Control Bar */}
      <div className="px-3 pb-4 pt-2 flex items-center justify-center flex-shrink-0 z-20">
        <div className="wa-call-pill rounded-full px-3 sm:px-4 py-2 flex items-center space-x-2 sm:space-x-2.5 shadow-2xl">
          {!currentUser.isObserver && (
            <>
              <button
                type="button"
                onClick={handleAudioToggle}
                className={`p-3 rounded-full transition-colors ${
                  isAudioMuted
                    ? 'bg-white text-[#111b21]'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
                title={isAudioMuted ? 'Unmute Mic' : 'Mute Mic'}
              >
                {isAudioMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={handleVideoToggle}
                className={`p-3 rounded-full transition-colors ${
                  isVideoMuted
                    ? 'bg-white text-[#111b21]'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
                title={isVideoMuted ? 'Turn Camera On' : 'Turn Camera Off'}
              >
                {isVideoMuted ? <VideoOff className="w-5 h-5" /> : <VideoIcon className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={() => onSwitchCamera()}
                className="p-3 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
                title="Switch Camera"
              >
                <SwitchCamera className="w-5 h-5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onMinimizeToChat}
            className="p-3 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
            title="Open Chat (Keep Call Running)"
          >
            <MessageSquare className="w-5 h-5" />
          </button>

          {isDirector && (
            <>
              <button
                type="button"
                onClick={() => setShowParticipantsDrawer((s) => !s)}
                className={`p-3 rounded-full transition-colors relative ${
                  showParticipantsDrawer
                    ? 'bg-[#00a884] text-[#111b21]'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
                title="Manage Roles & Pinning"
              >
                <Users className="w-5 h-5" />
                <span className="absolute -top-0.5 -right-0.5 bg-[#00a884] text-[#111b21] text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                  {participants.length}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenDirectorConsole}
                className="p-3 rounded-full bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 transition-colors"
                title="Director Production Console"
              >
                <Clapperboard className="w-5 h-5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onEndCall}
            className="p-3 px-5 rounded-full bg-red-600 hover:bg-red-500 text-white transition-colors shadow-lg"
            title="End Call"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Director Live Role & Pinning Drawer */}
      {isDirector && showParticipantsDrawer && (
        <div className="fixed inset-y-0 right-0 z-50 w-full max-w-sm bg-[#111b21] border-l border-[#2a3942] shadow-2xl flex flex-col safe-area-shell">
          <div className="px-4 py-3.5 bg-[#202c33] border-b border-[#2a3942] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#e9edef]">
                Director Controls ({participants.length})
              </h3>
              <p className="text-[11px] text-[#8696a0]">
                Change anyone&apos;s role or pin to screen live
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowParticipantsDrawer(false)}
              className="p-1.5 rounded-full text-[#8696a0] hover:text-white hover:bg-[#2a3942]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 border-b border-[#2a3942] bg-[#182229] flex items-center justify-between">
            <div className="flex items-center space-x-2">
              {currentUser.isObserver ? (
                <EyeOff className="w-4 h-4 text-purple-400" />
              ) : (
                <Eye className="w-4 h-4 text-emerald-400" />
              )}
              <div>
                <div className="text-xs font-medium text-[#e9edef]">
                  {currentUser.isObserver ? 'Invisible Mode (Active)' : 'On-Camera Mode'}
                </div>
                <div className="text-[10px] text-[#8696a0]">
                  {currentUser.isObserver
                    ? 'Hidden from actors; full monitoring active'
                    : 'Visible to everyone in the video grid'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleObserverMode}
              className="text-xs px-2.5 py-1 rounded-lg bg-[#202c33] border border-[#2a3942] text-[#e9edef] hover:border-[#00a884]"
            >
              {currentUser.isObserver ? 'Go On-Cam' : 'Go Invisible'}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {participants.map((p) => {
              const isMe = p.id === currentUser.id;
              const isPinned = effectivePinnedId === p.id;
              return (
                <div
                  key={p.id}
                  className="bg-[#202c33] border border-[#2a3942] rounded-xl p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#e9edef] truncate">
                        {p.name} {isMe ? '(You)' : ''}
                      </div>
                      <div className="text-[11px] text-[#8696a0] flex items-center space-x-1.5">
                        <span className="capitalize">{p.role}</span>
                        <span>•</span>
                        <span>{p.isObserver ? 'Invisible' : 'On-Camera'}</span>
                      </div>
                    </div>

                    {!p.isObserver && (
                      <button
                        type="button"
                        onClick={() => handlePinClick(p.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center space-x-1 transition-colors ${
                          isPinned
                            ? 'bg-amber-400 text-[#111b21]'
                            : 'bg-[#111b21] text-[#e9edef] border border-[#2a3942] hover:border-amber-400'
                        }`}
                      >
                        {isPinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                        <span>{isPinned ? 'Unpin' : 'Pin'}</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-[#2a3942]/70">
                    <span className="text-[11px] text-[#8696a0]">Role</span>
                    <div className="flex items-center space-x-1">
                      {(['actor', 'director', 'observer'] as UserRole[]).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => onChangeParticipantRole(p.id, r)}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium capitalize transition-colors ${
                            p.role === r
                              ? 'bg-[#00a884] text-[#111b21]'
                              : 'bg-[#111b21] text-[#8696a0] hover:text-white'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
