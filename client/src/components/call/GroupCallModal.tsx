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
  Volume2,
  Share2,
  Check
} from 'lucide-react';
import { Participant, SlateMetadata } from '../../../shared/types.js';

interface GroupCallModalProps {
  roomName: string;
  roomCode?: string;
  inviteLink?: string;
  participants: Participant[];
  currentUserId: string;
  localStream: MediaStream | null;
  remoteStreams: Map<string, MediaStream>;
  activeSpeakerId: string | null;
  activeTakeSlate: SlateMetadata | null;
  isRecordingActive: boolean;
  onToggleAudio: () => boolean;
  onToggleVideo: () => boolean;
  onSwitchCamera: () => Promise<boolean>;
  onEndCall: () => void;
}

export const GroupCallModal: React.FC<GroupCallModalProps> = ({
  roomName,
  roomCode,
  inviteLink,
  participants,
  currentUserId,
  localStream,
  remoteStreams,
  activeSpeakerId,
  activeTakeSlate,
  isRecordingActive,
  onToggleAudio,
  onToggleVideo,
  onSwitchCamera,
  onEndCall
}) => {
  const [duration, setDuration] = useState(0);
  const [pinnedParticipantId, setPinnedParticipantId] = useState<string | null>(null);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const handleShareInvite = async () => {
    if (!inviteLink) return;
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

  // Filter out private observers for on-camera realism
  const onCameraParticipants = participants.filter(p => !p.isObserver);

  useEffect(() => {
    const timer = setInterval(() => setDuration(d => d + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleAudioToggle = () => {
    const muted = onToggleAudio();
    setIsAudioMuted(muted);
  };

  const handleVideoToggle = () => {
    const muted = onToggleVideo();
    setIsVideoMuted(muted);
  };

  // Determine grid template based on participant count
  const getGridClass = (count: number) => {
    if (pinnedParticipantId) return 'grid-cols-1';
    if (count <= 1) return 'grid-cols-1';
    if (count === 2) return 'grid-cols-1 md:grid-cols-2';
    if (count <= 4) return 'grid-cols-2';
    return 'grid-cols-2 md:grid-cols-3';
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0b141a] flex flex-col justify-between overflow-hidden select-none">
      {/* Top Header */}
      <div className="relative z-20 px-6 pt-5 pb-3 flex justify-between items-center bg-gradient-to-b from-black/80 to-transparent">
        <div>
          <h2 className="text-white font-medium text-base leading-tight drop-shadow">
            {roomName}
          </h2>
          <div className="flex items-center space-x-2 text-xs text-white/80 drop-shadow">
            <span className="font-mono">{formatDuration(duration)}</span>
            <span>•</span>
            <span>{onCameraParticipants.length} on-camera</span>
            <span>•</span>
            <span className="flex items-center text-emerald-400">
              <Lock className="w-3 h-3 mr-0.5 inline" /> Encrypted
            </span>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {inviteLink && (
            <button
              type="button"
              onClick={handleShareInvite}
              className="bg-[#00a884]/90 hover:bg-[#06cf9c] text-[#111b21] px-3 py-1.5 rounded-full flex items-center space-x-1.5 text-xs font-semibold shadow-lg transition-colors"
              title="Share Invite Link"
            >
              {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copiedInvite ? 'Copied!' : roomCode ? `Invite • ${roomCode}` : 'Invite'}</span>
            </button>
          )}

          {/* Take Recording Indicator */}
          {isRecordingActive && activeTakeSlate && (
            <div className="bg-red-600/90 text-white px-3.5 py-1.5 rounded-lg flex items-center space-x-2 shadow-lg backdrop-blur animate-pulse border border-red-400/50">
              <Radio className="w-4 h-4 text-white" />
              <div className="text-xs font-bold tracking-wider uppercase font-mono">
                REC • {activeTakeSlate.scene} | T{activeTakeSlate.take}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Grid View */}
      <div className="flex-1 p-3 md:p-6 flex items-center justify-center overflow-hidden">
        <div className={`w-full h-full max-w-6xl grid gap-3 md:gap-4 ${getGridClass(onCameraParticipants.length)}`}>
          {onCameraParticipants.map((participant) => {
            const isMe = participant.id === currentUserId;
            const isSpeaking = (activeSpeakerId === participant.id) || participant.isSpeaking;
            const isPinned = pinnedParticipantId === participant.id;
            const stream = isMe ? localStream : remoteStreams.get(participant.id);

            return (
              <div
                key={participant.id}
                className={`relative rounded-2xl overflow-hidden bg-[#182229] border border-white/10 shadow-lg flex items-center justify-center transition-all duration-200 ${
                  isSpeaking ? 'speaker-active-glow' : ''
                } ${isPinned ? 'ring-2 ring-amber-400' : ''}`}
              >
                {/* Video Track */}
                {stream && !participant.isVideoMuted ? (
                  <video
                    ref={(el) => {
                      if (el && el.srcObject !== stream) {
                        el.srcObject = stream;
                      }
                    }}
                    autoPlay
                    playsInline
                    muted={isMe}
                    className={`w-full h-full object-cover ${isMe ? 'transform -scale-x-100' : ''}`}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center space-y-3">
                    <img
                      src={participant.avatar}
                      alt={participant.name}
                      className="w-20 h-20 rounded-full object-cover ring-2 ring-white/10 shadow"
                    />
                    <span className="text-sm font-medium text-wa-text-primary-dark">
                      {participant.name} {isMe && '(You)'}
                    </span>
                  </div>
                )}

                {/* Top Tile Controls (Pin button) */}
                <div className="absolute top-3 right-3 flex items-center space-x-1.5 z-10">
                  <button
                    onClick={() => setPinnedParticipantId(isPinned ? null : participant.id)}
                    className="p-1.5 bg-black/50 hover:bg-black/70 rounded-full text-white/90 backdrop-blur transition-colors"
                    title={isPinned ? "Unpin participant" : "Pin participant"}
                  >
                    {isPinned ? <PinOff className="w-4 h-4 text-amber-400" /> : <Pin className="w-4 h-4" />}
                  </button>
                </div>

                {/* Bottom Tile Info (Name & Mute state) */}
                <div className="absolute bottom-3 left-3 right-3 flex justify-between items-center z-10">
                  <div className="bg-black/60 backdrop-blur px-2.5 py-1 rounded-md text-xs text-white font-medium flex items-center space-x-2 max-w-[80%] truncate">
                    <span className="truncate">{participant.name} {isMe && '(You)'}</span>
                    {isSpeaking && (
                      <span className="flex space-x-0.5 items-end h-3">
                        <span className="w-0.5 h-1.5 bg-emerald-400 animate-pulse" />
                        <span className="w-0.5 h-3 bg-emerald-400 animate-pulse" />
                        <span className="w-0.5 h-2 bg-emerald-400 animate-pulse" />
                      </span>
                    )}
                  </div>

                  <div className="flex items-center space-x-1">
                    {participant.isAudioMuted && (
                      <div className="bg-red-600/80 p-1.5 rounded-full text-white">
                        <MicOff className="w-3 h-3" />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Floating Control Bar (WhatsApp Pill Layout) */}
      <div className="relative z-20 pb-8 px-4 flex justify-center">
        <div className="wa-call-pill rounded-full px-6 py-3.5 flex items-center space-x-4 sm:space-x-6 shadow-2xl">
          {/* Flip / Switch Camera */}
          <button
            onClick={() => onSwitchCamera()}
            className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-white flex items-center justify-center transition-all"
            title="Switch Camera (Front/Rear)"
          >
            <SwitchCamera className="w-5 h-5" />
          </button>

          {/* Toggle Video */}
          <button
            onClick={handleVideoToggle}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-95 ${
              isVideoMuted 
                ? 'bg-red-500/80 text-white hover:bg-red-600' 
                : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
            title={isVideoMuted ? "Turn Video On" : "Turn Video Off"}
          >
            {isVideoMuted ? <VideoOff className="w-5 h-5" /> : <VideoIcon className="w-5 h-5" />}
          </button>

          {/* Toggle Audio */}
          <button
            onClick={handleAudioToggle}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-95 ${
              isAudioMuted 
                ? 'bg-red-500/80 text-white hover:bg-red-600' 
                : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
            title={isAudioMuted ? "Unmute Mic" : "Mute Mic"}
          >
            {isAudioMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* End Call (WhatsApp Red Button) */}
          <button
            onClick={onEndCall}
            className="w-12 h-12 rounded-full bg-wa-call-red hover:bg-red-700 active:scale-95 text-white flex items-center justify-center shadow-lg transition-all"
            title="Leave Call"
          >
            <PhoneOff className="w-5 h-5 transform -rotate-[135deg]" />
          </button>
        </div>
      </div>
    </div>
  );
};
