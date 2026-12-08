import React, { useState, useRef, useEffect } from 'react';
import {
  Video,
  Phone,
  PhoneOff,
  Send,
  Check,
  CheckCheck,
  Lock,
  ArrowLeft,
  Share2,
  Copy,
  Clapperboard,
  UserPlus
} from 'lucide-react';
import { Conversation, ChatMessage, Participant } from '../../../shared/types.js';
import { ConnectionState } from '../../webrtc/WebRTCManager.js';
import { CallToast } from '../call/GroupCallModal.js';

interface ChatAreaProps {
  conversation: Conversation;
  messages: ChatMessage[];
  currentUser: Participant;
  participants: Participant[];
  connectionState: ConnectionState;
  inviteLink: string;
  isCallActive: boolean;
  callDuration: number;
  toasts: CallToast[];
  onSendMessage: (text: string) => void;
  onStartCall: (isGroup: boolean) => void;
  onReturnToCall: () => void;
  onEndCall: () => void;
  onOpenDirectorConsole?: () => void;
  onBack?: () => void;
  className?: string;
}

export const ChatArea: React.FC<ChatAreaProps> = ({
  conversation,
  messages,
  currentUser,
  participants,
  connectionState,
  inviteLink,
  isCallActive,
  callDuration,
  toasts,
  onSendMessage,
  onStartCall,
  onReturnToCall,
  onEndCall,
  onOpenDirectorConsole,
  onBack,
  className = ''
}) => {
  const [inputText, setInputText] = useState('');
  const [copied, setCopied] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    onSendMessage(inputText.trim());
    setInputText('');
  };

  const handleShareInvite = async () => {
    const shareText = `Join my SceneCall video call!\nRoom Code: ${conversation.id}\nLink: ${inviteLink}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join ${conversation.name} on SceneCall`,
          text: shareText,
          url: inviteLink
        });
        return;
      } catch {
        // User cancelled or share unsupported, fall back to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy invite link:', inviteLink);
    }
  };

  const formatMessageTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatCallDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase() || 'SC';
  };

  const isDirector = currentUser.role === 'director';
  const visibleParticipants = isDirector
    ? participants
    : participants.filter((p) => !p.isObserver);
  const participantNames = visibleParticipants.map(p => p.name).join(', ');
  const subtitle =
    connectionState !== 'connected'
      ? 'Connecting...'
      : visibleParticipants.length > 1
      ? `${visibleParticipants.length} online: ${participantNames}`
      : isDirector
      ? `Room ${conversation.id} • Tap Invite to add people`
      : 'Connected • Encrypted';

  return (
    <div className={`flex-1 flex flex-col h-full bg-[#0b141a] relative select-none min-w-0 ${className}`}>
      {/* Top Chat Header */}
      <div className="h-16 px-3 md:px-4 bg-wa-surface-dark flex items-center justify-between border-b border-wa-border-dark z-10 flex-shrink-0">
        <div className="flex items-center space-x-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="md:hidden p-1.5 text-wa-text-secondary-dark hover:text-wa-text-primary-dark rounded-full"
              title="Back to Rooms"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="w-10 h-10 rounded-full bg-[#00a884]/15 border border-[#00a884]/40 flex items-center justify-center text-sm font-bold text-[#00a884] flex-shrink-0">
            {getInitials(conversation.name)}
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-semibold text-wa-text-primary-dark text-sm truncate">
              {conversation.name}
            </span>
            <span className="text-xs text-wa-text-secondary-dark truncate">
              {subtitle}
            </span>
          </div>
        </div>

        {/* Call & Invite Actions */}
        <div className="flex items-center space-x-1 md:space-x-2 text-wa-text-secondary-dark flex-shrink-0">
          {isDirector && (
            <button
              type="button"
              onClick={handleShareInvite}
              className="flex items-center space-x-1 px-2.5 py-1.5 rounded-full bg-[#00a884]/15 text-[#00a884] hover:bg-[#00a884]/25 text-xs font-medium transition-colors"
              title="Share Invite Link & Room Code (Director Only)"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? 'Copied!' : 'Invite'}</span>
            </button>
          )}

          {isCallActive ? (
            <>
              <button
                type="button"
                onClick={onReturnToCall}
                className="px-2.5 py-1.5 rounded-full bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 text-xs font-semibold flex items-center space-x-1 transition-colors"
                title="Return to Active Call"
              >
                <Video className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Return</span>
              </button>
              <button
                type="button"
                onClick={onEndCall}
                className="px-2.5 py-1.5 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center space-x-1 transition-colors shadow"
                title="End Call"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>End Call</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onStartCall(true)}
                className="p-2 hover:bg-wa-surface-dark-active text-[#00a884] rounded-full transition-colors"
                title="Start Video Call"
              >
                <Video className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => onStartCall(false)}
                className="p-2 hover:bg-wa-surface-dark-active hover:text-wa-teal-dark rounded-full transition-colors"
                title="Start 1-to-1 Call"
              >
                <Phone className="w-4 h-4" />
              </button>
            </>
          )}

          {currentUser.role === 'director' && onOpenDirectorConsole && (
            <button
              type="button"
              onClick={onOpenDirectorConsole}
              className="p-2 text-amber-400 hover:bg-wa-surface-dark-active rounded-full transition-colors"
              title="Director Console"
            >
              <Clapperboard className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Active Call Banner in Chat with End Call button */}
      {isCallActive && (
        <div className="bg-[#00a884]/15 border-b border-[#00a884]/30 px-3 sm:px-4 py-2 flex items-center justify-between gap-2 text-xs z-10">
          <button
            type="button"
            onClick={onReturnToCall}
            className="flex items-center space-x-2 text-emerald-300 hover:text-emerald-200 font-medium truncate"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
            <span className="truncate">
              Call in progress ({formatCallDuration(callDuration)}) • Tap to return
            </span>
          </button>
          <button
            type="button"
            onClick={onEndCall}
            className="px-2.5 py-1 rounded-full bg-red-600 hover:bg-red-500 text-white text-[11px] font-semibold flex items-center space-x-1 flex-shrink-0 transition-colors"
          >
            <PhoneOff className="w-3 h-3" />
            <span>End Call</span>
          </button>
        </div>
      )}

      {/* Live Join / Leave Toast Popups in Chat */}
      {toasts.length > 0 && (
        <div className="pointer-events-none absolute top-20 inset-x-0 z-30 flex flex-col items-center space-y-1.5 px-4">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="bg-[#202c33]/95 backdrop-blur-md border border-white/10 text-[#e9edef] text-xs font-medium px-3.5 py-1.5 rounded-full shadow-xl flex items-center space-x-2"
            >
              <UserPlus
                className={`w-3.5 h-3.5 flex-shrink-0 ${
                  t.type === 'join' ? 'text-[#00a884]' : 'text-amber-400'
                }`}
              />
              <span>{t.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Invite Banner (Director Only) */}
      {isDirector && participants.length <= 1 && (
        <div className="bg-[#182229] border-b border-wa-border-dark px-4 py-2 flex items-center justify-between gap-2 text-xs">
          <div className="text-wa-text-secondary-dark truncate">
            Share code <span className="font-mono font-bold text-[#00a884]">{conversation.id}</span> so others can join this call
          </div>
          <button
            type="button"
            onClick={handleShareInvite}
            className="flex items-center space-x-1 text-[#00a884] hover:underline font-medium flex-shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copied ? 'Copied!' : 'Copy Link'}</span>
          </button>
        </div>
      )}

      {/* Messages Canvas */}
      <div className="flex-1 overflow-y-auto px-3 md:px-10 py-4 space-y-2 wa-chat-bg">
        <div className="flex justify-center my-2">
          <div className="bg-[#182229] border border-wa-border-dark text-[#ffd279] text-[11px] px-3 py-1.5 rounded-lg flex items-center space-x-1.5 shadow-sm max-w-md text-center">
            <Lock className="w-3.5 h-3.5 flex-shrink-0" />
            <span>
              {isDirector
                ? `Room ${conversation.id} is live. Tap the video icon above to monitor or start calling.`
                : 'Messages and calls are encrypted. Tap the video icon above to join the call.'}
            </span>
          </div>
        </div>

        {messages.map((msg) => {
          const isMe = msg.senderId === currentUser.id;
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] md:max-w-[65%] rounded-lg px-3 py-1.5 shadow-sm text-sm relative ${
                  isMe
                    ? 'bg-wa-bubble-out text-wa-text-primary-dark rounded-tr-none'
                    : 'bg-wa-bubble-in text-wa-text-primary-dark rounded-tl-none'
                }`}
              >
                {!isMe && (
                  <div className="text-[12px] font-medium text-emerald-400 mb-0.5">
                    {msg.senderName}
                  </div>
                )}

                <p className="leading-relaxed break-words whitespace-pre-wrap pr-14 text-[13.5px]">
                  {msg.text}
                </p>

                <div className="absolute bottom-1 right-2 flex items-center space-x-1 text-[10px] text-wa-text-secondary-dark/80">
                  <span>{formatMessageTime(msg.timestamp)}</span>
                  {isMe && (
                    <span className="inline-flex">
                      {msg.status === 'read' ? (
                        <CheckCheck className="w-3.5 h-3.5 text-wa-blue-tick" />
                      ) : (
                        <Check className="w-3.5 h-3.5 text-wa-text-secondary-dark" />
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="px-3 py-2.5 bg-wa-surface-dark border-t border-wa-border-dark flex items-center space-x-2 flex-shrink-0"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Type a message"
          className="flex-1 bg-[#2a3942] rounded-full px-4 py-2 text-sm text-wa-text-primary-dark placeholder-wa-text-secondary-dark outline-none"
        />
        <button
          type="submit"
          disabled={!inputText.trim()}
          className="p-2.5 rounded-full bg-[#00a884] hover:bg-[#06cf9c] disabled:opacity-40 text-[#111b21] transition-colors flex-shrink-0"
          title="Send Message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
