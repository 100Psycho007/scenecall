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
  UserPlus,
  Disc,
  Download,
  Square,
  WifiOff,
  ChevronDown,
  Activity,
  Camera,
  Volume2,
  VolumeX,
  FolderOpen,
  Sparkles,
  Power,
  Sun,
  MoreHorizontal,
  Snowflake,
  Zap,
  Send as SendIcon
} from 'lucide-react';
import { Participant, SlateMetadata, UserRole, NetworkEffectConfig, VideoFilterPreset } from '../../../shared/types.js';
import { CallVideoRecorder, VideoQualityPreset } from '../../webrtc/CallVideoRecorder.js';
import { MultiTrackAudioRecorder } from '../../webrtc/MultiTrackAudioRecorder.js';
import { PeerStatsSummary } from '../../webrtc/WebRTCManager.js';

export interface CallToast {
  id: string;
  text: string;
  type: 'join' | 'leave' | 'info';
}

interface GroupCallModalProps {
  roomName: string;
  roomCode?: string;
  inviteLink?: string;
  serverUrl?: string;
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
  networkEffects: Record<string, NetworkEffectConfig>;
  videoFilters?: Record<string, VideoFilterPreset>;
  frozenParticipants?: Record<string, boolean>;
  actorCueText?: string;
  syncFlashLabel?: string | null;
  isUsingFallbackMedia?: boolean;
  liveStats?: PeerStatsSummary | null;
  onEnableCameraAndMic?: () => Promise<void>;
  onToggleAudio: () => boolean;
  onToggleVideo: () => boolean;
  onSwitchCamera: () => Promise<boolean>;
  onChangeParticipantRole: (targetId: string, newRole: UserRole) => void;
  onPinParticipant: (targetId: string | null) => void;
  onApplyNetworkPreset: (targetId: string, preset: 'mild' | 'moderate' | 'severe' | 'off') => void;
  onRemoteMicControl?: (targetId: string, muted: boolean) => void;
  onSetVideoFilter?: (targetId: string, filter: VideoFilterPreset) => void;
  onTriggerSyncClap?: () => void;
  onRenameParticipant?: (targetId: string, newName: string) => void;
  onSendActorCue?: (targetId: string | null, text: string) => void;
  onDismissActorCue?: () => void;
  onSetParticipantFrozen?: (targetId: string, frozen: boolean) => void;
  onTerminateSession?: () => void;
  onNotify?: (message: string) => void;
  onToggleObserverMode: () => void;
  onOpenDirectorConsole: () => void;
  onMinimizeToChat: () => void;
  onEndCall: () => void;
}

const MOVIE_FILTER_STYLES: Record<VideoFilterPreset, { label: string; cssFilter: string; tint?: string }> = {
  none: { label: 'None', cssFilter: 'none' },
  lowlight: { label: 'Low Light', cssFilter: 'brightness(1.42) contrast(1.08) saturate(1.08)' },
  cinematic: { label: 'Cinema', cssFilter: 'contrast(1.12) saturate(1.15) brightness(0.97) sepia(0.08)' },
  noir: { label: 'Noir', cssFilter: 'grayscale(1) contrast(1.35) brightness(0.92)' },
  warm: { label: 'Warm', cssFilter: 'sepia(0.26) saturate(1.28) brightness(1.03) contrast(1.05)' },
  cold: { label: 'Cold', cssFilter: 'saturate(0.68) contrast(1.15) brightness(0.95)', tint: 'rgba(20, 70, 130, 0.16)' },
  vintage: { label: 'Vintage', cssFilter: 'sepia(0.36) contrast(1.08) saturate(0.85) brightness(0.96)', tint: 'rgba(120, 80, 30, 0.10)' },
  dramatic: { label: 'Drama', cssFilter: 'contrast(1.32) saturate(0.82) brightness(0.88)' }
};

const VideoElement: React.FC<{
  stream: MediaStream;
  muted: boolean;
  mirror: boolean;
  volume?: number;
  lagProfile?: 'off' | 'mild' | 'moderate' | 'severe' | 'custom';
  movieFilter?: VideoFilterPreset;
  forceFreeze?: boolean;
}> = React.memo(({ stream, muted, mirror, volume = 1, lagProfile = 'off', movieFilter = 'none', forceFreeze = false }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isFrozen, setIsFrozen] = useState(false);
  const trackSignature = stream
    .getTracks()
    .map((t) => `${t.id}:${t.readyState}:${t.enabled}`)
    .join('|');

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.setAttribute('playsinline', 'true');
    el.setAttribute('webkit-playsinline', 'true');
    el.srcObject = stream;
    if (!muted) {
      el.volume = Math.max(0, Math.min(1, volume));
    }
    const tryPlay = () => {
      el.play().catch(() => {});
    };
    tryPlay();
    el.addEventListener('loadedmetadata', tryPlay);
    el.addEventListener('canplay', tryPlay);
    return () => {
      el.removeEventListener('loadedmetadata', tryPlay);
      el.removeEventListener('canplay', tryPlay);
    };
  }, [stream, trackSignature, muted]);

  useEffect(() => {
    const el = videoRef.current;
    if (el && !muted) {
      el.volume = Math.max(0, Math.min(1, volume));
    }
  }, [volume, muted]);

  // Hard Freeze Frame (Director 1-tap Signal Lost cut)
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (forceFreeze) {
      el.pause();
      if (!muted) el.volume = 0;
    } else {
      if (!muted) el.volume = Math.max(0, Math.min(1, volume));
      el.play().catch(() => {});
    }
  }, [forceFreeze, muted, volume]);

  // Calibrated visual freeze / audio chop simulation when Director enables lag on this person
  useEffect(() => {
    const el = videoRef.current;
    if (!el || forceFreeze || lagProfile === 'off') {
      setIsFrozen(false);
      if (el && !forceFreeze) {
        el.volume = Math.max(0, Math.min(1, volume));
        el.play().catch(() => {});
      }
      return;
    }

    const intervalMs = lagProfile === 'severe' ? 950 : lagProfile === 'moderate' ? 1600 : 2800;
    const freezeMs = lagProfile === 'severe' ? 650 : lagProfile === 'moderate' ? 420 : 220;

    let resumeTimer: any = null;
    const loop = setInterval(() => {
      if (!videoRef.current) return;
      setIsFrozen(true);
      videoRef.current.pause();
      if (!muted && (lagProfile === 'severe' || lagProfile === 'moderate')) {
        videoRef.current.volume = 0.15;
      }
      resumeTimer = setTimeout(() => {
        if (!videoRef.current) return;
        setIsFrozen(false);
        videoRef.current.volume = 1;
        videoRef.current.play().catch(() => {});
      }, freezeMs);
    }, intervalMs);

    return () => {
      clearInterval(loop);
      if (resumeTimer) clearTimeout(resumeTimer);
      setIsFrozen(false);
      if (videoRef.current) {
        videoRef.current.volume = 1;
        videoRef.current.play().catch(() => {});
      }
    };
  }, [lagProfile, muted]);

  const lagFilterCss =
    lagProfile === 'severe'
      ? isFrozen
        ? 'blur(2.5px) contrast(0.9) saturate(0.75)'
        : 'blur(1.2px)'
      : lagProfile === 'moderate'
      ? isFrozen
        ? 'blur(1.5px)'
        : 'blur(0.5px)'
      : lagProfile === 'mild' && isFrozen
      ? 'blur(0.8px)'
      : '';

  const baseMovieCss = MOVIE_FILTER_STYLES[movieFilter]?.cssFilter || 'none';
  const combinedFilter = [
    baseMovieCss !== 'none' ? baseMovieCss : '',
    lagFilterCss
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      style={{
        transform: mirror ? 'scaleX(-1) translateZ(0)' : 'translateZ(0)',
        filter: combinedFilter || undefined
      }}
      className="w-full h-full object-cover"
    />
  );
});

export const GroupCallModal: React.FC<GroupCallModalProps> = ({
  roomName,
  roomCode,
  inviteLink,
  serverUrl = '',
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
  networkEffects,
  videoFilters = {},
  frozenParticipants = {},
  actorCueText = '',
  syncFlashLabel = null,
  isUsingFallbackMedia = false,
  liveStats = null,
  onEnableCameraAndMic,
  onToggleAudio,
  onToggleVideo,
  onSwitchCamera,
  onChangeParticipantRole,
  onPinParticipant,
  onApplyNetworkPreset,
  onRemoteMicControl,
  onSetVideoFilter,
  onTriggerSyncClap,
  onRenameParticipant,
  onSendActorCue,
  onDismissActorCue,
  onSetParticipantFrozen,
  onTerminateSession,
  onNotify,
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
  const [showMoreSheet, setShowMoreSheet] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showStatsPill, setShowStatsPill] = useState(false);
  const [selfLowLight, setSelfLowLight] = useState(false);
  const [participantVolumes, setParticipantVolumes] = useState<Record<string, number>>({});
  const [renameDrafts, setRenameDrafts] = useState<Record<string, string>>({});
  const [cueDrafts, setCueDrafts] = useState<Record<string, string>>({});

  // Full-call recording state (Video+Audio or Audio-only)
  const [isCallRecording, setIsCallRecording] = useState(false);
  const [recordingMode, setRecordingMode] = useState<'video-audio' | 'audio'>('video-audio');
  const [recordingQuality, setRecordingQuality] = useState<VideoQualityPreset>('720p');
  const [showRecordMenu, setShowRecordMenu] = useState(false);
  const [savedRecordings, setSavedRecordings] = useState<
    { id: string; label: string; url: string; filename: string; savedLocalPath?: string }[]
  >([]);

  // Director-only per-person isolated (ISO) video+audio recording
  const [isoRecordingIds, setIsoRecordingIds] = useState<Set<string>>(new Set());
  const isoRecordersRef = useRef<Map<string, CallVideoRecorder>>(new Map());
  const callVideoRecorderRef = useRef<CallVideoRecorder | null>(null);
  const callAudioRecorderRef = useRef<MultiTrackAudioRecorder | null>(null);

  const isDirector = currentUser.role === 'director';
  const effectivePinnedId = globalPinnedId || localPinnedId;
  const onCameraParticipants = participants.filter((p) => !p.isObserver);

  const saveAndDownloadBlob = async (blob: Blob, filename: string, label: string) => {
    const electronAPI = (window as any).electronAPI;

    // 1. Windows Electron Desktop App: write directly to Downloads\SceneCall
    if (electronAPI?.saveRecording) {
      try {
        const ab = await blob.arrayBuffer();
        const res = await electronAPI.saveRecording(filename, ab);
        if (res?.ok) {
          setSavedRecordings((prev) => [
            { id: `rec-${Date.now()}`, label: `Saved: ${label}`, url: '', filename: res.filename, savedLocalPath: res.path },
            ...prev.slice(0, 4)
          ]);
          onNotify?.(`Saved to Downloads\\SceneCall\\${res.filename}`);
          return;
        }
      } catch (err) {
        console.warn('Electron saveRecording failed, falling back:', err);
      }
    }

    // 2. Upload to server so Android WebView / iOS Safari get a real HTTPS attachment download URL
    let downloadUrl = URL.createObjectURL(blob);
    if (serverUrl) {
      try {
        const formData = new FormData();
        formData.append('media', blob, filename);
        const res = await fetch(`${serverUrl}/api/recordings/quick`, {
          method: 'POST',
          body: formData
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.downloadPath) {
            downloadUrl = `${serverUrl}${data.downloadPath}`;
          }
        }
      } catch (err) {
        console.warn('Quick recording upload failed, using local blob URL:', err);
      }
    }

    setSavedRecordings((prev) => [
      { id: `rec-${Date.now()}`, label, url: downloadUrl, filename },
      ...prev.slice(0, 4)
    ]);

    // 3. On mobile browsers/WebViews, try native Share sheet first if available, else open download URL
    const isHttpsDownload = downloadUrl.startsWith('http://') || downloadUrl.startsWith('https://');
    if (isHttpsDownload) {
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onNotify?.(`Recording ready: ${filename}`);
    } else {
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onNotify?.(`Downloaded: ${filename}`);
    }
  };

  // Record full call: both Video + mixed Audio (or Audio-only)
  const handleToggleCallRecording = async () => {
    if (isCallRecording) {
      try {
        if (recordingMode === 'video-audio' && callVideoRecorderRef.current) {
          const { blob, filename } = await callVideoRecorderRef.current.stopRecording();
          callVideoRecorderRef.current = null;
          callAudioRecorderRef.current?.cleanup();
          callAudioRecorderRef.current = null;
          await saveAndDownloadBlob(blob, filename, `Video+Audio (${recordingQuality})`);
        } else if (callAudioRecorderRef.current) {
          const { blob } = await callAudioRecorderRef.current.stopRecording();
          const filename = `scenecall-audio-${Date.now()}.webm`;
          callAudioRecorderRef.current.cleanup();
          callAudioRecorderRef.current = null;
          await saveAndDownloadBlob(blob, filename, 'Multi-Track Audio');
        }
      } catch (err) {
        console.error('Stop recording failed:', err);
      } finally {
        setIsCallRecording(false);
      }
      return;
    }

    setShowRecordMenu(false);

    if (recordingMode === 'video-audio') {
      // Pick the primary video track (pinned participant, first remote stream, or local stream)
      const primaryStream =
        (effectivePinnedId && remoteStreams.get(effectivePinnedId)) ||
        Array.from(remoteStreams.values())[0] ||
        localStream;

      if (!primaryStream) return;

      // Mix local + all remote audio tracks so everyone's voice is captured alongside the video
      const combinedTracks: MediaStreamTrack[] = [...primaryStream.getVideoTracks()];
      try {
        const mixer = new MultiTrackAudioRecorder();
        const mixedAudioStream = mixer.initializeMixer(
          localStream || new MediaStream(),
          remoteStreams
        );
        for (const t of mixedAudioStream.getAudioTracks()) {
          combinedTracks.push(t);
        }
        callAudioRecorderRef.current = mixer;
      } catch {
        for (const t of primaryStream.getAudioTracks()) {
          combinedTracks.push(t);
        }
      }

      const combinedStream = new MediaStream(combinedTracks);
      const vRecorder = new CallVideoRecorder(recordingQuality);
      if (vRecorder.startRecording(combinedStream)) {
        callVideoRecorderRef.current = vRecorder;
        setIsCallRecording(true);
      }
    } else {
      const mixer = new MultiTrackAudioRecorder();
      mixer.initializeMixer(localStream || new MediaStream(), remoteStreams);
      if (mixer.startRecording()) {
        callAudioRecorderRef.current = mixer;
        setIsCallRecording(true);
      }
    }
  };

  // Director-only: Record an individual participant's isolated Video + Audio stream
  const handleToggleIsoRecording = async (participant: Participant) => {
    if (!isDirector) return;

    const existing = isoRecordersRef.current.get(participant.id);
    if (existing) {
      try {
        const { blob, filename } = await existing.stopRecording();
        const safeName = participant.name.replace(/[^a-z0-9_-]/gi, '_');
        const isoFilename = `ISO-${safeName}-${filename}`;
        await saveAndDownloadBlob(blob, isoFilename, `ISO: ${participant.name}`);
      } catch (err) {
        console.error('Stop ISO recording failed:', err);
      } finally {
        isoRecordersRef.current.delete(participant.id);
        setIsoRecordingIds((prev) => {
          const next = new Set(prev);
          next.delete(participant.id);
          return next;
        });
      }
      return;
    }

    const stream =
      participant.id === currentUser.id ? localStream : remoteStreams.get(participant.id);
    if (!stream) return;

    const recorder = new CallVideoRecorder(recordingQuality);
    if (recorder.startRecording(stream)) {
      isoRecordersRef.current.set(participant.id, recorder);
      setIsoRecordingIds((prev) => new Set(prev).add(participant.id));
    }
  };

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

  const renderTile = (
    participant: Participant,
    isCompact: boolean = false,
    isFullBleed: boolean = false
  ) => {
    const isMe = participant.id === currentUser.id;
    const isSpeaking = activeSpeakerId === participant.id || participant.isSpeaking;
    const isPinned = effectivePinnedId === participant.id;
    const stream = isMe ? localStream : remoteStreams.get(participant.id) || null;
    const hasVideoTrack = Boolean(
      stream && stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
    );
    const mutedVideo = isMe ? isVideoMuted : participant.isVideoMuted;
    const lagCfg = networkEffects[participant.id];
    const lagProfile = lagCfg?.enabled ? lagCfg.profileName : 'off';
    const isHardFrozen = Boolean(frozenParticipants[participant.id]);
    const participantVol = participantVolumes[participant.id] ?? 1;
    const movieFilter: VideoFilterPreset =
      videoFilters[participant.id] || (isMe && selfLowLight ? 'lowlight' : 'none');
    const filterTint = MOVIE_FILTER_STYLES[movieFilter]?.tint;

    return (
      <div
        key={participant.id}
        className={`relative overflow-hidden bg-[#152028] flex items-center justify-center transition-all duration-200 ${
          isFullBleed ? 'rounded-none w-full h-full' : 'rounded-2xl ring-1 ring-white/10 shadow-xl'
        } ${isSpeaking && !isFullBleed ? 'speaker-active-glow' : ''} ${
          isPinned && !isFullBleed ? 'ring-2 ring-amber-400/90' : ''
        } ${
          isCompact
            ? 'h-full aspect-video flex-shrink-0 min-w-[128px] sm:min-w-[168px]'
            : 'w-full h-full'
        }`}
      >
        {stream && hasVideoTrack && !mutedVideo ? (
          <VideoElement
            stream={stream}
            muted={isMe}
            mirror={isMe}
            volume={participantVol}
            lagProfile={lagProfile}
            movieFilter={movieFilter}
            forceFreeze={isHardFrozen}
          />
        ) : (
          <div className="flex flex-col items-center justify-center space-y-2 p-3">
            <div
              className={`${
                isCompact ? 'w-11 h-11 text-sm' : 'w-24 h-24 text-3xl'
              } rounded-full bg-[#00a884]/15 ring-1 ring-[#00a884]/40 flex items-center justify-center font-bold text-[#00a884]`}
            >
              {getInitials(participant.name)}
            </div>
            <span className="text-xs sm:text-sm font-medium text-[#e9edef] truncate max-w-[140px]">
              {participant.name}
            </span>
          </div>
        )}

        {/* Cinematic color-grade tint overlay (Cold / Vintage) */}
        {filterTint && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ backgroundColor: filterTint, mixBlendMode: 'multiply' }}
          />
        )}

        {/* WhatsApp-style Poor Connection / Reconnecting pill when lag or freeze is active */}
        {(lagProfile !== 'off' || isHardFrozen) && (
          <div className="absolute top-3 left-3 z-10 bg-black/75 border border-amber-500/30 text-amber-300 text-[11px] font-medium px-2.5 py-1 rounded-full flex items-center space-x-1.5">
            <WifiOff className="w-3 h-3 animate-pulse" />
            <span>{isHardFrozen || lagProfile === 'severe' ? 'Reconnecting...' : 'Poor connection'}</span>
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

        {/* Top-Right Tile Actions: Director ISO Record + Pin (auto-hide when chrome is hidden) */}
        {controlsVisible && (
          <div
            className="absolute top-2.5 right-2.5 flex items-center space-x-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            {isDirector && stream && (
              <button
                type="button"
                onClick={() => handleToggleIsoRecording(participant)}
                className={`px-2 py-1 rounded-full text-[10px] font-bold flex items-center space-x-1 transition-colors ${
                  isoRecordingIds.has(participant.id)
                    ? 'bg-red-600 text-white animate-pulse shadow-lg'
                    : 'bg-black/60 text-white/90 hover:bg-red-600/90 hover:text-white'
                }`}
                title={
                  isoRecordingIds.has(participant.id)
                    ? `Stop recording ${participant.name}`
                    : `Director Only: Record ${participant.name} (Video + Audio ISO)`
                }
              >
                {isoRecordingIds.has(participant.id) ? (
                  <Square className="w-2.5 h-2.5 fill-current" />
                ) : (
                  <Disc className="w-3 h-3 text-red-400" />
                )}
                <span>{isoRecordingIds.has(participant.id) ? 'STOP' : 'ISO'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handlePinClick(participant.id)}
              className={`p-1.5 rounded-full transition-colors ${
                isPinned
                  ? 'bg-amber-400 text-[#111b21] shadow'
                  : 'bg-black/55 text-white/90 hover:bg-black/80 hover:text-white'
              }`}
              title={isPinned ? 'Unpin' : isDirector ? 'Pin for Everyone' : 'Pin on My Screen'}
            >
              {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
            </button>
          </div>
        )}

        {/* Name & Mute Pill */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
          <div className="bg-black/65 border border-white/10 px-2.5 py-1 rounded-full flex items-center space-x-1.5 max-w-full">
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

  // Authentic WhatsApp 1-to-1 PiP layout when 2 on-camera people (me + 1 remote) and nobody is pinned
  const isWhatsAppOneToOneLayout =
    !pinnedParticipant &&
    !currentUser.isObserver &&
    onCameraParticipants.length === 2 &&
    onCameraParticipants.some((p) => p.id === currentUser.id);
  const whatsAppRemotePeer = isWhatsAppOneToOneLayout
    ? onCameraParticipants.find((p) => p.id !== currentUser.id) || null
    : null;

  const isLowLightFillActive = selfLowLight || videoFilters[currentUser.id] === 'lowlight';

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#0b141a] flex flex-col overflow-hidden select-none safe-area-shell transition-shadow duration-300 ${
        isLowLightFillActive
          ? 'ring-8 ring-inset ring-amber-50/45 shadow-[inset_0_0_90px_rgba(255,248,230,0.38)]'
          : ''
      }`}
    >
      {/* Authentic WhatsApp Translucent Top Header (fades cleanly on tap) */}
      <div
        className={`relative px-3 sm:px-5 pt-3 pb-2.5 bg-gradient-to-b from-black/75 via-black/35 to-transparent flex items-center justify-between gap-2 flex-shrink-0 z-20 transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={onMinimizeToChat}
          className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors flex-shrink-0"
          title="Minimize to Chat"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        {/* Centered WhatsApp Contact / Room Title + Encrypted + Timer */}
        <div className="flex flex-col items-center text-center min-w-0 flex-1">
          <div className="flex items-center space-x-1.5 max-w-full">
            <h2 className="text-white font-semibold text-base leading-tight truncate drop-shadow">
              {whatsAppRemotePeer ? whatsAppRemotePeer.name : roomName}
            </h2>
            {currentUser.isObserver && (
              <span className="text-[10px] bg-purple-500/30 border border-purple-400/40 text-purple-200 px-2 py-0.5 rounded-full font-medium flex items-center space-x-1 flex-shrink-0">
                <EyeOff className="w-3 h-3" />
                <span>{isDirector ? 'Invisible' : 'Observer'}</span>
              </span>
            )}
          </div>
          <div className="flex items-center space-x-1.5 text-[11px] text-white/80 drop-shadow mt-0.5">
            <Lock className="w-3 h-3 text-white/75" />
            <span>End-to-end encrypted</span>
            <span>•</span>
            <span className="font-mono text-white">{formatDuration(callDuration)}</span>
          </div>
        </div>

        <div className="flex items-center space-x-1.5 flex-shrink-0">
          {/* Director-only Invite Button */}
          {isDirector && inviteLink && (
            <button
              type="button"
              onClick={handleShareInvite}
              className="bg-[#00a884] hover:bg-[#06cf9c] text-[#111b21] px-2.5 py-1.5 rounded-full flex items-center space-x-1 text-xs font-semibold shadow transition-colors"
              title="Share Invite Link (Director Only)"
            >
              {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copiedInvite ? 'Copied!' : roomCode || 'Invite'}</span>
            </button>
          )}

          {/* Recording Badge */}
          {(isRecordingActive && activeTakeSlate) || isCallRecording ? (
            <div className="bg-red-600/90 text-white px-2.5 py-1 rounded-full flex items-center space-x-1 shadow animate-pulse">
              <Radio className="w-3 h-3" />
              <span className="text-[10px] font-bold font-mono uppercase">
                {isRecordingActive && activeTakeSlate ? `REC T${activeTakeSlate.take}` : 'REC'}
              </span>
            </div>
          ) : (
            !isDirector && <div className="w-9" />
          )}
        </div>
      </div>

      {/* Live WebRTC Stats Monitor (Director Toggle) */}
      {isDirector && showStatsPill && liveStats && (
        <div className="px-3 pb-1 flex justify-center z-30 flex-shrink-0">
          <div className="bg-black/75 border border-white/15 rounded-full px-3 py-1 text-[11px] font-mono text-white/90 flex items-center space-x-2.5">
            <span className={liveStats.fps >= 18 ? 'text-emerald-400' : 'text-amber-400'}>
              {liveStats.fps} FPS
            </span>
            <span>•</span>
            <span className={liveStats.rttMs <= 120 ? 'text-emerald-400' : 'text-amber-400'}>
              {liveStats.rttMs} ms
            </span>
            <span>•</span>
            <span>{liveStats.bitrateKbps} kbps</span>
            <span>•</span>
            <span className={liveStats.connectionType === 'P2P' ? 'text-emerald-400' : 'text-amber-300'}>
              {liveStats.connectionType}
            </span>
          </div>
        </div>
      )}

      {/* iOS Safari / Camera Permission Recovery Banner */}
      {isUsingFallbackMedia && onEnableCameraAndMic && (
        <div className="px-3 pb-1.5 flex justify-center z-30 flex-shrink-0">
          <button
            type="button"
            onClick={() => onEnableCameraAndMic()}
            className="bg-[#00a884] hover:bg-[#06cf9c] text-[#111b21] text-xs font-semibold px-3.5 py-1.5 rounded-full shadow-lg flex items-center space-x-1.5"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Tap to Enable Camera &amp; Mic</span>
          </button>
        </div>
      )}

      {/* Synchronized Clapperboard Visual Flash Marker */}
      {syncFlashLabel && (
        <div className="fixed inset-0 z-[70] bg-white/90 flex flex-col items-center justify-center pointer-events-none">
          <div className="bg-black text-white px-6 py-3 rounded-xl font-mono text-lg font-bold tracking-widest uppercase shadow-2xl">
            {syncFlashLabel}
          </div>
        </div>
      )}

      {/* Actor Teleprompter / Private Cue Card (positioned right below front camera for eye contact) */}
      {actorCueText && (
        <div className="fixed top-14 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto max-w-md w-full bg-black/75 border border-amber-400/40 rounded-2xl px-4 py-2.5 shadow-2xl flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 mb-0.5">
                Director Cue
              </div>
              <p className="text-sm font-medium text-white leading-snug whitespace-pre-wrap">
                {actorCueText}
              </p>
            </div>
            {onDismissActorCue && (
              <button
                type="button"
                onClick={onDismissActorCue}
                className="p-1 rounded-full text-white/60 hover:text-white hover:bg-white/10 flex-shrink-0"
                title="Dismiss Cue"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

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

      {/* Main Video Stage (tap empty video area to toggle clean full-screen chrome) */}
      <div
        onClick={() => {
          if (showMoreSheet || showRecordMenu) {
            setShowMoreSheet(false);
            setShowRecordMenu(false);
          } else {
            setControlsVisible((v) => !v);
          }
        }}
        className={`flex-1 flex flex-col overflow-hidden min-h-0 relative cursor-pointer ${
          isWhatsAppOneToOneLayout ? 'p-0' : 'p-2 sm:p-3 gap-2'
        }`}
      >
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
        ) : isWhatsAppOneToOneLayout && whatsAppRemotePeer ? (
          /* Authentic WhatsApp 1-to-1 Full-Bleed Video + Floating PiP Self-View */
          <div className="relative w-full h-full">
            {renderTile(whatsAppRemotePeer, false, true)}
            <div className="absolute bottom-3 right-3 z-20 w-28 h-40 sm:w-36 sm:h-52 rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/20">
              {renderTile(currentUser, true, false)}
            </div>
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
            className={`w-full h-full max-w-6xl mx-auto grid gap-2 ${getGridClass(
              onCameraParticipants.length
            )}`}
          >
            {onCameraParticipants.map((p) => renderTile(p, false))}
          </div>
        )}
      </div>

      {/* Clean Adaptive WhatsApp Bottom Dock + Expandable More Sheet */}
      <div
        className={`px-3 pb-4 pt-2 flex flex-col items-center space-y-2.5 flex-shrink-0 z-20 relative transition-all duration-200 ${
          controlsVisible || showMoreSheet || showRecordMenu
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        {/* Saved Recordings Quick Download Strip */}
        {savedRecordings.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap justify-center max-w-full px-2">
            {savedRecordings.slice(0, 3).map((rec) =>
              rec.savedLocalPath ? (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => (window as any).electronAPI?.openDownloadsFolder?.()}
                  className="bg-[#202c33]/95 border border-[#00a884]/40 text-[#00a884] hover:bg-[#2a3942] text-[11px] font-medium px-2.5 py-1 rounded-full flex items-center space-x-1 shadow"
                  title={rec.savedLocalPath}
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>{rec.label}</span>
                </button>
              ) : (
                <a
                  key={rec.id}
                  href={rec.url}
                  download={rec.filename}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#202c33]/95 border border-[#00a884]/40 text-[#00a884] hover:bg-[#2a3942] text-[11px] font-medium px-2.5 py-1 rounded-full flex items-center space-x-1 shadow"
                >
                  <Download className="w-3 h-3" />
                  <span>{rec.label}</span>
                </a>
              )
            )}
          </div>
        )}

        {/* Recording Settings Popover */}
        {showRecordMenu && (
          <div className="bg-[#182229] border border-[#2a3942] rounded-2xl p-3.5 shadow-2xl w-72 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#e9edef]">Recording Options</span>
              <button
                type="button"
                onClick={() => setShowRecordMenu(false)}
                className="text-[#8696a0] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setRecordingMode('video-audio')}
                className={`py-1.5 px-2 rounded-lg font-medium border transition-colors ${
                  recordingMode === 'video-audio'
                    ? 'bg-[#00a884]/20 border-[#00a884] text-[#00a884]'
                    : 'bg-[#111b21] border-[#2a3942] text-[#8696a0]'
                }`}
              >
                Video + Audio
              </button>
              <button
                type="button"
                onClick={() => setRecordingMode('audio')}
                className={`py-1.5 px-2 rounded-lg font-medium border transition-colors ${
                  recordingMode === 'audio'
                    ? 'bg-[#00a884]/20 border-[#00a884] text-[#00a884]'
                    : 'bg-[#111b21] border-[#2a3942] text-[#8696a0]'
                }`}
              >
                Audio Only
              </button>
            </div>
            {recordingMode === 'video-audio' && (
              <div className="grid grid-cols-4 gap-1">
                {(['1080p', '720p', '480p', 'auto'] as VideoQualityPreset[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setRecordingQuality(q)}
                    className={`py-1 rounded-md text-[11px] font-mono border ${
                      recordingQuality === q
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                        : 'bg-[#111b21] border-[#2a3942] text-[#8696a0]'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={handleToggleCallRecording}
              className="w-full py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold flex items-center justify-center space-x-1.5"
            >
              <Disc className="w-3.5 h-3.5" />
              <span>
                Start {recordingMode === 'video-audio' ? `Video + Audio (${recordingQuality})` : 'Audio'}
              </span>
            </button>
          </div>
        )}

        {/* Expandable More Actions Sheet (Clean, Spacious, Labeled) */}
        {showMoreSheet && (
          <div className="bg-[#1f2c34]/95 border border-white/10 rounded-2xl p-3 shadow-2xl w-full max-w-sm">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowMoreSheet(false);
                  onMinimizeToChat();
                }}
                className="flex flex-col items-center justify-center space-y-1.5 p-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-[#e9edef] transition-colors"
              >
                <MessageSquare className="w-5 h-5 text-[#00a884]" />
                <span className="text-[11px] font-medium">Chat</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !selfLowLight;
                  setSelfLowLight(next);
                  if (isDirector && onSetVideoFilter) {
                    onSetVideoFilter(currentUser.id, next ? 'lowlight' : 'none');
                  }
                }}
                className={`flex flex-col items-center justify-center space-y-1.5 p-2.5 rounded-xl transition-colors ${
                  isLowLightFillActive
                    ? 'bg-amber-400/20 border border-amber-300/40 text-amber-200'
                    : 'bg-white/5 hover:bg-white/10 text-[#e9edef]'
                }`}
              >
                <Sun className="w-5 h-5 text-amber-300" />
                <span className="text-[11px] font-medium">
                  {isLowLightFillActive ? 'Low Light On' : 'Low Light'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMoreSheet(false);
                  if (isCallRecording) {
                    handleToggleCallRecording();
                  } else {
                    setShowRecordMenu(true);
                  }
                }}
                className={`flex flex-col items-center justify-center space-y-1.5 p-2.5 rounded-xl transition-colors ${
                  isCallRecording
                    ? 'bg-red-600/30 border border-red-400/50 text-red-200 animate-pulse'
                    : 'bg-white/5 hover:bg-white/10 text-[#e9edef]'
                }`}
              >
                {isCallRecording ? (
                  <Square className="w-5 h-5 fill-current text-red-400" />
                ) : (
                  <Disc className="w-5 h-5 text-red-400" />
                )}
                <span className="text-[11px] font-medium">
                  {isCallRecording ? 'Stop Rec' : 'Record'}
                </span>
              </button>

              {isDirector && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreSheet(false);
                      setShowParticipantsDrawer(true);
                    }}
                    className="flex flex-col items-center justify-center space-y-1.5 p-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-[#e9edef] transition-colors relative"
                  >
                    <Users className="w-5 h-5 text-[#00a884]" />
                    <span className="text-[11px] font-medium">Cast ({participants.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreSheet(false);
                      onOpenDirectorConsole();
                    }}
                    className="flex flex-col items-center justify-center space-y-1.5 p-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 transition-colors"
                  >
                    <Clapperboard className="w-5 h-5" />
                    <span className="text-[11px] font-medium">Console</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowStatsPill((s) => !s);
                      setShowMoreSheet(false);
                    }}
                    className={`flex flex-col items-center justify-center space-y-1.5 p-2.5 rounded-xl transition-colors ${
                      showStatsPill
                        ? 'bg-[#00a884]/20 text-[#00a884]'
                        : 'bg-white/5 hover:bg-white/10 text-[#e9edef]'
                    }`}
                  >
                    <Activity className="w-5 h-5" />
                    <span className="text-[11px] font-medium">Stats</span>
                  </button>
                  {onTriggerSyncClap && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreSheet(false);
                        onTriggerSyncClap();
                      }}
                      className="flex flex-col items-center justify-center space-y-1.5 p-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-amber-200 transition-colors col-span-3"
                    >
                      <div className="flex items-center space-x-1.5">
                        <Zap className="w-4 h-4 text-amber-400" />
                        <span className="text-xs font-semibold">Trigger Sync Clapperboard (Beep + Flash)</span>
                      </div>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* Primary 5-Button WhatsApp Control Dock (Never Congested) */}
        <div className="bg-[#1f2c34]/95 border border-white/10 rounded-full px-4 py-2.5 flex items-center space-x-3.5 sm:space-x-4 shadow-2xl">
          <button
            type="button"
            onClick={() => {
              setShowRecordMenu(false);
              setShowMoreSheet((s) => !s);
            }}
            className={`p-3 rounded-full transition-colors relative ${
              showMoreSheet
                ? 'bg-white text-[#111b21]'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
            title="More Controls"
          >
            <MoreHorizontal className="w-5 h-5" />
            {(isCallRecording || isLowLightFillActive) && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500" />
            )}
          </button>

          {(!currentUser.isObserver || isDirector) && (
            <>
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
            </>
          )}

          <button
            type="button"
            onClick={onEndCall}
            className="p-3 px-4 rounded-full bg-red-600 hover:bg-red-500 text-white transition-colors shadow-lg"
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
                      <div className="flex items-center space-x-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleIsoRecording(p)}
                          className={`px-2 py-1 rounded-lg text-xs font-medium flex items-center space-x-1 transition-colors ${
                            isoRecordingIds.has(p.id)
                              ? 'bg-red-600 text-white animate-pulse'
                              : 'bg-[#111b21] text-red-400 border border-[#2a3942] hover:border-red-500'
                          }`}
                          title={`Record ${p.name} individually (Video + Audio)`}
                        >
                          {isoRecordingIds.has(p.id) ? (
                            <Square className="w-3 h-3 fill-current" />
                          ) : (
                            <Disc className="w-3 h-3" />
                          )}
                          <span>{isoRecordingIds.has(p.id) ? 'Stop' : 'Rec ISO'}</span>
                        </button>
                        {onSetParticipantFrozen && (
                          <button
                            type="button"
                            onClick={() =>
                              onSetParticipantFrozen(p.id, !frozenParticipants[p.id])
                            }
                            className={`px-2 py-1 rounded-lg text-xs font-medium flex items-center space-x-1 transition-colors ${
                              frozenParticipants[p.id]
                                ? 'bg-sky-400 text-[#111b21]'
                                : 'bg-[#111b21] text-sky-300 border border-[#2a3942] hover:border-sky-400'
                            }`}
                            title={
                              frozenParticipants[p.id]
                                ? `Unfreeze ${p.name}`
                                : `Freeze ${p.name}'s video on last frame`
                            }
                          >
                            <Snowflake className="w-3 h-3" />
                            <span>{frozenParticipants[p.id] ? 'Unfreeze' : 'Freeze'}</span>
                          </button>
                        )}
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
                      </div>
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

                  {/* Director Per-Person Mic & Volume Controls */}
                  {!isMe && (
                    <div className="space-y-1.5 pt-1 border-t border-[#2a3942]/70">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-[#8696a0] flex items-center space-x-1">
                          {(participantVolumes[p.id] ?? 1) === 0 ? (
                            <VolumeX className="w-3 h-3 text-red-400" />
                          ) : (
                            <Volume2 className="w-3 h-3 text-[#00a884]" />
                          )}
                          <span>Volume ({Math.round((participantVolumes[p.id] ?? 1) * 100)}%)</span>
                        </span>
                        {onRemoteMicControl && (
                          <button
                            type="button"
                            onClick={() => onRemoteMicControl(p.id, !p.isAudioMuted)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold flex items-center space-x-1 transition-colors ${
                              p.isAudioMuted
                                ? 'bg-red-600 text-white'
                                : 'bg-[#111b21] text-[#e9edef] border border-[#2a3942] hover:border-red-400'
                            }`}
                            title={p.isAudioMuted ? `Unmute ${p.name}'s mic` : `Mute ${p.name}'s mic`}
                          >
                            {p.isAudioMuted ? (
                              <MicOff className="w-3 h-3" />
                            ) : (
                              <Mic className="w-3 h-3" />
                            )}
                            <span>{p.isAudioMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round((participantVolumes[p.id] ?? 1) * 100)}
                        onChange={(e) =>
                          setParticipantVolumes((prev) => ({
                            ...prev,
                            [p.id]: Number(e.target.value) / 100
                          }))
                        }
                        className="w-full accent-[#00a884] h-1.5 bg-[#111b21] rounded-lg cursor-pointer"
                      />
                    </div>
                  )}

                  {/* Director Per-Person Cinematic Movie Filters */}
                  {!p.isObserver && onSetVideoFilter && (
                    <div className="space-y-1.5 pt-1 border-t border-[#2a3942]/70">
                      <span className="text-[11px] text-[#8696a0] flex items-center space-x-1">
                        <Sparkles className="w-3 h-3 text-sky-400" />
                        <span>Movie Filter</span>
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {(Object.keys(MOVIE_FILTER_STYLES) as VideoFilterPreset[]).map((fKey) => {
                          const active = (videoFilters[p.id] || 'none') === fKey;
                          return (
                            <button
                              key={fKey}
                              type="button"
                              onClick={() => onSetVideoFilter(p.id, fKey)}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors ${
                                active
                                  ? 'bg-sky-500 text-[#111b21]'
                                  : 'bg-[#111b21] text-[#8696a0] hover:text-white'
                              }`}
                            >
                              {MOVIE_FILTER_STYLES[fKey].label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Director Live Character Name Override */}
                  {onRenameParticipant && (
                    <div className="flex items-center space-x-1.5 pt-1 border-t border-[#2a3942]/70">
                      <input
                        type="text"
                        value={renameDrafts[p.id] ?? p.name}
                        onChange={(e) =>
                          setRenameDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        placeholder="Character name (e.g. Mom)"
                        className="flex-1 bg-[#111b21] border border-[#2a3942] focus:border-[#00a884] rounded-md px-2 py-1 text-[11px] text-[#e9edef] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const name = (renameDrafts[p.id] ?? p.name).trim();
                          if (name) onRenameParticipant(p.id, name);
                        }}
                        className="px-2 py-1 rounded-md bg-[#00a884]/20 text-[#00a884] hover:bg-[#00a884]/30 text-[10px] font-semibold"
                      >
                        Rename
                      </button>
                    </div>
                  )}

                  {/* Director Private Teleprompter Cue to This Actor */}
                  {!isMe && onSendActorCue && (
                    <div className="flex items-center space-x-1.5 pt-1 border-t border-[#2a3942]/70">
                      <input
                        type="text"
                        value={cueDrafts[p.id] || ''}
                        onChange={(e) =>
                          setCueDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        placeholder="Send private cue / line..."
                        className="flex-1 bg-[#111b21] border border-[#2a3942] focus:border-amber-400 rounded-md px-2 py-1 text-[11px] text-[#e9edef] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const txt = (cueDrafts[p.id] || '').trim();
                          if (txt) {
                            onSendActorCue(p.id, txt);
                            setCueDrafts((prev) => ({ ...prev, [p.id]: '' }));
                          }
                        }}
                        className="px-2 py-1 rounded-md bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 text-[10px] font-semibold flex items-center space-x-1"
                        title="Send private teleprompter cue"
                      >
                        <SendIcon className="w-2.5 h-2.5" />
                        <span>Cue</span>
                      </button>
                    </div>
                  )}

                  {/* Director Per-Person Network Lag Controls */}
                  {!p.isObserver && (
                    <div className="flex items-center justify-between pt-1 border-t border-[#2a3942]/70">
                      <span className="text-[11px] text-[#8696a0] flex items-center space-x-1">
                        <WifiOff className="w-3 h-3 text-amber-400" />
                        <span>Lag FX</span>
                      </span>
                      <div className="flex items-center space-x-1">
                        {(['off', 'mild', 'moderate', 'severe'] as const).map((preset) => {
                          const currentPreset = networkEffects[p.id]?.enabled
                            ? networkEffects[p.id]?.profileName
                            : 'off';
                          const active = currentPreset === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => onApplyNetworkPreset(p.id, preset)}
                              className={`px-2 py-1 rounded-md text-[10px] font-semibold uppercase transition-colors ${
                                active
                                  ? preset === 'off'
                                    ? 'bg-emerald-500 text-[#111b21]'
                                    : preset === 'severe'
                                    ? 'bg-red-600 text-white'
                                    : 'bg-amber-500 text-[#111b21]'
                                  : 'bg-[#111b21] text-[#8696a0] hover:text-white'
                              }`}
                            >
                              {preset === 'moderate' ? 'Mod' : preset}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Director Terminate Session for Everyone Footer */}
          {onTerminateSession && (
            <div className="p-3 border-t border-[#2a3942] bg-[#182229] flex-shrink-0">
              <button
                type="button"
                onClick={onTerminateSession}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-xs flex items-center justify-center space-x-2 shadow-lg transition-colors"
              >
                <Power className="w-4 h-4" />
                <span>End Session for Everyone</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
