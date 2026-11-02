import React, { useState, useEffect, useRef } from 'react';
import { 
  Mic, 
  MicOff, 
  Video as VideoIcon, 
  VideoOff, 
  PhoneOff, 
  SwitchCamera, 
  Volume2, 
  Lock, 
  Radio, 
  Wifi, 
  Minimize2,
  Clapperboard,
  Disc,
  Download
} from 'lucide-react';
import { Participant, SlateMetadata } from '../../../shared/types.js';
import { MultiTrackAudioRecorder } from '../../webrtc/MultiTrackAudioRecorder.js';

interface OneToOneCallModalProps {
  remoteParticipant: Participant;
  localParticipant: Participant;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  activeTakeSlate: SlateMetadata | null;
  isRecordingActive: boolean;
  onToggleAudio: () => boolean;
  onToggleVideo: () => boolean;
  onSwitchCamera: () => Promise<boolean>;
  onEndCall: () => void;
}

export const OneToOneCallModal: React.FC<OneToOneCallModalProps> = ({
  remoteParticipant,
  localParticipant,
  localStream,
  remoteStream,
  activeTakeSlate,
  isRecordingActive,
  onToggleAudio,
  onToggleVideo,
  onSwitchCamera,
  onEndCall
}) => {
  const [duration, setDuration] = useState(0);
  const [isAudioMuted, setIsAudioMuted] = useState(localParticipant.isAudioMuted);
  const [isVideoMuted, setIsVideoMuted] = useState(localParticipant.isVideoMuted);
  const [pipPosition, setPipPosition] = useState<'top-right' | 'bottom-right' | 'top-left' | 'bottom-left'>('top-right');
  const [isCallerRecording, setIsCallerRecording] = useState(false);
  const [callerRecordingDownloadUrl, setCallerRecordingDownloadUrl] = useState<string | null>(null);

  const audioRecorderRef = useRef<MultiTrackAudioRecorder | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  // Call duration counter
  useEffect(() => {
    const timer = setInterval(() => {
      setDuration(d => d + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Bind local stream
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, isVideoMuted]);

  // Bind remote stream
  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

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

  const handleToggleAudioRecording = async () => {
    if (isCallerRecording) {
      if (audioRecorderRef.current) {
        const { url } = await audioRecorderRef.current.stopRecording();
        setCallerRecordingDownloadUrl(url);
        setIsCallerRecording(false);
      }
    } else {
      if (localStream) {
        const recorder = new MultiTrackAudioRecorder({
          sampleRate: 48000,
          audioBitsPerSecond: 192000
        });

        const remoteMap = new Map<string, MediaStream>();
        if (remoteStream) {
          remoteMap.set(remoteParticipant.id, remoteStream);
        }

        recorder.initializeMixer(localStream, remoteMap);
        const started = recorder.startRecording();
        if (started) {
          audioRecorderRef.current = recorder;
          setIsCallerRecording(true);
          setCallerRecordingDownloadUrl(null);
        }
      }
    }
  };

  const cyclePipPosition = () => {
    const positions: Array<'top-right' | 'bottom-right' | 'bottom-left' | 'top-left'> = [
      'top-right',
      'bottom-right',
      'bottom-left',
      'top-left'
    ];
    const nextIdx = (positions.indexOf(pipPosition) + 1) % positions.length;
    setPipPosition(positions[nextIdx]);
  };

  const getPipClass = () => {
    switch (pipPosition) {
      case 'top-right': return 'top-6 right-6';
      case 'bottom-right': return 'bottom-24 right-6';
      case 'bottom-left': return 'bottom-24 left-6';
      case 'top-left': return 'top-6 left-6';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0b141a] flex flex-col justify-between overflow-hidden select-none">
      {/* Remote Video Background / Main Viewport */}
      <div className="absolute inset-0 flex items-center justify-center bg-black">
        {remoteStream && !remoteParticipant.isVideoMuted ? (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover md:object-contain"
          />
        ) : (
          <div className="flex flex-col items-center justify-center space-y-4">
            <img
              src={remoteParticipant.avatar}
              alt={remoteParticipant.name}
              className="w-32 h-32 rounded-full object-cover ring-4 ring-wa-surface-dark shadow-2xl"
            />
            <span className="text-xl font-medium text-wa-text-primary-dark">
              {remoteParticipant.name}
            </span>
            <span className="text-sm text-wa-text-secondary-dark">
              {remoteStream ? 'Camera paused' : 'Connecting to SceneCall room...'}
            </span>
          </div>
        )}
      </div>

      {/* Top Floating App Bar */}
      <div className="relative z-20 px-6 pt-6 pb-4 flex justify-between items-start bg-gradient-to-b from-black/80 via-black/40 to-transparent">
        <div className="flex items-center space-x-3">
          <img
            src={remoteParticipant.avatar}
            alt={remoteParticipant.name}
            className="w-10 h-10 rounded-full object-cover ring-2 ring-white/20"
          />
          <div>
            <h2 className="text-white font-medium text-base leading-tight drop-shadow">
              {remoteParticipant.name}
            </h2>
            <div className="flex items-center space-x-1.5 text-xs text-white/80 drop-shadow">
              <span className="font-mono">{formatDuration(duration)}</span>
              <span>•</span>
              <span className="flex items-center text-emerald-400">
                <Lock className="w-3 h-3 mr-0.5 inline" /> End-to-end encrypted
              </span>
            </div>
          </div>
        </div>

        {/* Recording Take Slate Banner */}
        {isRecordingActive && activeTakeSlate && (
          <div className="bg-red-600/90 text-white px-3 py-1.5 rounded-lg flex items-center space-x-2 shadow-lg backdrop-blur animate-pulse border border-red-400/50">
            <Radio className="w-4 h-4 text-white" />
            <div className="text-xs font-bold tracking-wider uppercase font-mono">
              REC • {activeTakeSlate.scene} | T{activeTakeSlate.take}
            </div>
          </div>
        )}
      </div>

      {/* Local Self-View (Picture-in-Picture) */}
      <div 
        onClick={cyclePipPosition}
        title="Click to reposition self-view"
        className={`absolute z-30 w-32 h-44 sm:w-40 sm:h-56 rounded-2xl overflow-hidden shadow-2xl border-2 border-white/20 bg-[#1f2c34] cursor-pointer transition-all duration-300 hover:scale-105 ${getPipClass()}`}
      >
        {!isVideoMuted && localStream ? (
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover transform -scale-x-100"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-[#111b21]">
            <img
              src={localParticipant.avatar}
              alt="You"
              className="w-12 h-12 rounded-full object-cover mb-2"
            />
            <span className="text-[11px] text-wa-text-secondary-dark">Camera off</span>
          </div>
        )}

        {/* Small label inside PIP */}
        <div className="absolute bottom-1.5 left-2 bg-black/60 backdrop-blur px-1.5 py-0.5 rounded text-[10px] text-white font-medium flex items-center space-x-1">
          <span>You</span>
          {isAudioMuted && <MicOff className="w-2.5 h-2.5 text-red-400" />}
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

          {/* High-Fidelity Call Audio Recorder (Both Me & Remote) */}
          <button
            onClick={handleToggleAudioRecording}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-95 ${
              isCallerRecording 
                ? 'bg-red-600 text-white animate-pulse shadow-lg ring-2 ring-red-400' 
                : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
            title={isCallerRecording ? "Stop Recording Call Audio" : "Record Both Sides of Call Audio (High Quality)"}
          >
            <Disc className="w-5 h-5" />
          </button>

          {/* Download Recorded Audio File if Available */}
          {callerRecordingDownloadUrl && (
            <a
              href={callerRecordingDownloadUrl}
              download={`scenecall-audio-${Date.now()}.webm`}
              className="w-12 h-12 rounded-full bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white flex items-center justify-center shadow-lg transition-all"
              title="Save Recorded Audio (High Quality Opus)"
            >
              <Download className="w-5 h-5" />
            </a>
          )}

          {/* Speaker Toggle */}
          <button
            className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-white flex items-center justify-center transition-all"
            title="Toggle Speakerphone"
          >
            <Volume2 className="w-5 h-5" />
          </button>

          {/* End Call (WhatsApp Red Button) */}
          <button
            onClick={onEndCall}
            className="w-12 h-12 rounded-full bg-wa-call-red hover:bg-red-700 active:scale-95 text-white flex items-center justify-center shadow-lg transition-all"
            title="End Call"
          >
            <PhoneOff className="w-5 h-5 transform -rotate-[135deg]" />
          </button>
        </div>
      </div>
    </div>
  );
};
