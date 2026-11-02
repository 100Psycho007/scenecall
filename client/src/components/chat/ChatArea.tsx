import React, { useState, useRef, useEffect } from 'react';
import { 
  Video, 
  Phone, 
  Search, 
  MoreVertical, 
  Smile, 
  Paperclip, 
  Mic, 
  Send, 
  Check, 
  CheckCheck,
  Lock,
  ArrowLeft
} from 'lucide-react';
import { Conversation, ChatMessage, Participant } from '../../../shared/types.js';

interface ChatAreaProps {
  conversation: Conversation;
  messages: ChatMessage[];
  currentUser: Participant;
  onSendMessage: (text: string) => void;
  onStartCall: (isGroup: boolean) => void;
  onBack?: () => void;
}

export const ChatArea: React.FC<ChatAreaProps> = ({
  conversation,
  messages,
  currentUser,
  onSendMessage,
  onStartCall,
  onBack
}) => {
  const [inputText, setInputText] = useState('');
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

  const formatMessageTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#0b141a] relative select-none">
      {/* WhatsApp Top Chat Header */}
      <div className="h-16 px-4 bg-wa-surface-dark flex items-center justify-between border-b border-wa-border-dark z-10 flex-shrink-0">
        <div className="flex items-center space-x-3 cursor-pointer">
          {onBack && (
            <button onClick={onBack} className="md:hidden p-1 mr-1 text-wa-text-secondary-dark hover:text-wa-text-primary-dark">
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <img
            src={conversation.avatar}
            alt={conversation.name}
            className="w-10 h-10 rounded-full object-cover"
          />
          <div className="flex flex-col">
            <span className="font-semibold text-wa-text-primary-dark text-sm">
              {conversation.name}
            </span>
            <span className="text-xs text-wa-text-secondary-dark">
              {conversation.isGroup ? 'Emma, Marcus, Sarah, Director' : 'online • SceneCall Encrypted'}
            </span>
          </div>
        </div>

        {/* Call Shortcuts & Actions */}
        <div className="flex items-center space-x-3 text-wa-text-secondary-dark">
          <button
            onClick={() => onStartCall(conversation.isGroup)}
            className="p-2 hover:bg-wa-surface-dark-active hover:text-wa-teal-dark rounded-full transition-colors"
            title="Start Video Call"
          >
            <Video className="w-5 h-5" />
          </button>
          <button
            onClick={() => onStartCall(conversation.isGroup)}
            className="p-2 hover:bg-wa-surface-dark-active hover:text-wa-teal-dark rounded-full transition-colors"
            title="Start Audio Call"
          >
            <Phone className="w-4 h-4" />
          </button>
          <div className="w-[1px] h-5 bg-wa-border-dark hidden sm:block" />
          <button className="p-2 hover:bg-wa-surface-dark-active hover:text-wa-text-primary-dark rounded-full transition-colors hidden sm:block">
            <Search className="w-5 h-5" />
          </button>
          <button className="p-2 hover:bg-wa-surface-dark-active hover:text-wa-text-primary-dark rounded-full transition-colors">
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Messages Canvas with WhatsApp Doodle Background */}
      <div className="flex-1 overflow-y-auto px-4 md:px-12 py-4 space-y-2 wa-chat-bg">
        {/* End to end encryption pill */}
        <div className="flex justify-center my-2">
          <div className="bg-[#182229] border border-wa-border-dark text-[#ffd279] text-[11px] px-3 py-1.5 rounded-lg flex items-center space-x-1.5 shadow-sm max-w-md text-center">
            <Lock className="w-3.5 h-3.5 flex-shrink-0" />
            <span>Messages and calls are end-to-end encrypted. Sync enabled for authorized takes.</span>
          </div>
        </div>

        {/* Date Divider */}
        <div className="flex justify-center my-3">
          <span className="bg-[#182229] text-wa-text-secondary-dark text-[11px] font-medium px-2.5 py-1 rounded-md shadow-sm uppercase tracking-wide">
            Today
          </span>
        </div>

        {/* Message Bubbles */}
        {messages.map((msg) => {
          const isMe = msg.senderId === currentUser.id || msg.isOutgoing;
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] md:max-w-[65%] rounded-lg px-3 py-1.5 shadow-sm text-sm relative group ${
                  isMe
                    ? 'bg-wa-bubble-out text-wa-text-primary-dark rounded-tr-none'
                    : 'bg-wa-bubble-in text-wa-text-primary-dark rounded-tl-none'
                }`}
              >
                {/* Group Sender Name */}
                {conversation.isGroup && !isMe && (
                  <div className="text-[12px] font-medium text-emerald-400 mb-0.5">
                    {msg.senderName}
                  </div>
                )}

                {/* Message Text */}
                <p className="leading-relaxed break-words whitespace-pre-wrap pr-14 text-[13.5px]">
                  {msg.text}
                </p>

                {/* Timestamp & Delivery Indicators */}
                <div className="absolute bottom-1 right-2 flex items-center space-x-1 text-[10px] text-wa-text-secondary-dark/80">
                  <span>{formatMessageTime(msg.timestamp)}</span>
                  {isMe && (
                    <span className="inline-flex">
                      {msg.status === 'read' ? (
                        <CheckCheck className="w-3.5 h-3.5 text-wa-blue-tick" />
                      ) : msg.status === 'delivered' ? (
                        <CheckCheck className="w-3.5 h-3.5 text-wa-text-secondary-dark" />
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

      {/* Message Composer Footer */}
      <form onSubmit={handleSend} className="h-16 px-4 bg-wa-surface-dark flex items-center space-x-2 z-10 flex-shrink-0">
        <button
          type="button"
          className="p-2 text-wa-text-secondary-dark hover:text-wa-text-primary-dark rounded-full transition-colors"
        >
          <Smile className="w-6 h-6" />
        </button>
        <button
          type="button"
          className="p-2 text-wa-text-secondary-dark hover:text-wa-text-primary-dark rounded-full transition-colors"
        >
          <Paperclip className="w-5 h-5" />
        </button>

        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Type a message"
          className="flex-1 bg-wa-bg-dark text-sm text-wa-text-primary-dark placeholder-wa-text-secondary-dark rounded-lg px-4 py-2.5 outline-none border border-transparent focus:border-wa-border-dark"
        />

        {inputText.trim() ? (
          <button
            type="submit"
            className="p-2.5 bg-wa-teal-dark hover:bg-wa-teal-dark/90 text-wa-bg-dark rounded-full transition-colors flex items-center justify-center shadow"
          >
            <Send className="w-4 h-4 ml-0.5" />
          </button>
        ) : (
          <button
            type="button"
            className="p-2.5 text-wa-text-secondary-dark hover:text-wa-text-primary-dark rounded-full transition-colors"
          >
            <Mic className="w-5 h-5" />
          </button>
        )}
      </form>
    </div>
  );
};
