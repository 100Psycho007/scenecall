import React from 'react';
import { Phone, PhoneOff, Video, ShieldCheck } from 'lucide-react';
import { Participant } from '../../../shared/types.js';

interface IncomingCallModalProps {
  caller: Participant;
  isVideo: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

export const IncomingCallModal: React.FC<IncomingCallModalProps> = ({
  caller,
  isVideo,
  onAccept,
  onDecline
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex flex-col justify-between items-center py-16 px-6 select-none animate-fadeIn">
      {/* Top Details & Encryption */}
      <div className="flex flex-col items-center space-y-2 mt-4">
        <div className="flex items-center space-x-1.5 text-xs text-wa-teal-dark font-medium">
          <ShieldCheck className="w-4 h-4" />
          <span>WhatsApp Video Call • End-to-end encrypted</span>
        </div>
        <span className="text-sm text-wa-text-secondary-dark tracking-wide animate-pulse">
          Incoming call...
        </span>
      </div>

      {/* Center Caller Info */}
      <div className="flex flex-col items-center space-y-4 my-auto">
        <div className="relative">
          <div className="absolute inset-0 rounded-full bg-wa-teal-dark/30 animate-ping" />
          <img
            src={caller.avatar || 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200'}
            alt={caller.name}
            className="w-32 h-32 md:w-36 md:h-36 rounded-full object-cover ring-4 ring-wa-teal-dark/50 shadow-2xl relative z-10"
          />
          <div className="absolute -bottom-1 -right-1 bg-wa-surface-dark p-2 rounded-full ring-2 ring-wa-bg-dark z-20 text-wa-teal-dark">
            <Video className="w-5 h-5" />
          </div>
        </div>

        <div className="text-center">
          <h2 className="text-2xl md:text-3xl font-semibold text-white tracking-tight">
            {caller.name}
          </h2>
          <p className="text-sm text-wa-text-secondary-dark mt-1">
            SceneCall Film Production
          </p>
        </div>
      </div>

      {/* Bottom Action Controls (WhatsApp Decline / Accept Buttons) */}
      <div className="w-full max-w-sm flex justify-around items-center mb-8">
        {/* Decline Button (Red) */}
        <div className="flex flex-col items-center space-y-2">
          <button
            onClick={onDecline}
            className="w-16 h-16 rounded-full bg-wa-call-red hover:bg-red-700 active:scale-95 text-white flex items-center justify-center shadow-2xl transition-all"
            title="Decline"
          >
            <PhoneOff className="w-7 h-7 transform -rotate-[135deg]" />
          </button>
          <span className="text-xs text-wa-text-secondary-dark font-medium">Decline</span>
        </div>

        {/* Accept Button (Green with pulsing glow) */}
        <div className="flex flex-col items-center space-y-2">
          <button
            onClick={onAccept}
            className="w-16 h-16 rounded-full bg-wa-call-green hover:bg-emerald-600 active:scale-95 text-white flex items-center justify-center shadow-2xl transition-all relative"
            title="Accept"
          >
            <span className="absolute inset-0 rounded-full bg-emerald-400/40 animate-ping" />
            <Phone className="w-7 h-7 relative z-10" />
          </button>
          <span className="text-xs text-emerald-400 font-medium">Accept</span>
        </div>
      </div>
    </div>
  );
};
