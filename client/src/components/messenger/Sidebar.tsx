import React, { useState } from 'react';
import {
  Search,
  Plus,
  Clapperboard,
  Video,
  Check,
  CheckCheck,
  Wifi,
  WifiOff,
  Users
} from 'lucide-react';
import { Conversation, Participant } from '../../../shared/types.js';
import { ConnectionState } from '../../webrtc/WebRTCManager.js';

interface SidebarProps {
  conversations: Conversation[];
  activeConversationId: string;
  onSelectConversation: (id: string) => void;
  currentUser: Participant;
  connectionState: ConnectionState;
  onlineCount: number;
  onOpenLobby: () => void;
  onOpenDirectorConsole: () => void;
  onStartCall: (isGroup: boolean) => void;
  className?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  conversations,
  activeConversationId,
  onSelectConversation,
  currentUser,
  connectionState,
  onlineCount,
  onOpenLobby,
  onOpenDirectorConsole,
  onStartCall,
  className = ''
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredConversations = conversations.filter(conv =>
    conv.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    conv.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
    conv.lastMessage.text.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatTimestamp = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    if (date.toDateString() === now.toDateString()) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase() || 'SC';
  };

  return (
    <div
      className={`w-full md:w-[360px] lg:w-[400px] h-full flex flex-col bg-wa-bg-dark border-r border-wa-border-dark select-none flex-shrink-0 ${className}`}
    >
      {/* Top Header */}
      <div className="h-16 px-4 bg-wa-surface-dark flex items-center justify-between border-b border-wa-border-dark flex-shrink-0">
        <button
          type="button"
          onClick={onOpenLobby}
          className="flex items-center space-x-3 text-left min-w-0"
          title="Edit Profile or Switch Room"
        >
          <div className="relative flex-shrink-0">
            <div className="w-10 h-10 rounded-full bg-[#00a884]/20 border border-[#00a884]/50 flex items-center justify-center text-sm font-bold text-[#00a884]">
              {getInitials(currentUser.name)}
            </div>
            <span
              className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-wa-surface-dark ${
                connectionState === 'connected'
                  ? 'bg-emerald-400'
                  : connectionState === 'connecting'
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-red-500'
              }`}
            />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-semibold text-wa-text-primary-dark text-sm truncate">
              {currentUser.name}
            </span>
            <div className="flex items-center space-x-1.5 text-[11px] text-wa-text-secondary-dark">
              {connectionState === 'connected' ? (
                <Wifi className="w-3 h-3 text-emerald-400 flex-shrink-0" />
              ) : (
                <WifiOff className="w-3 h-3 text-amber-400 flex-shrink-0" />
              )}
              <span className="capitalize truncate">
                {connectionState === 'connected'
                  ? `Connected • ${currentUser.role}`
                  : connectionState}
              </span>
            </div>
          </div>
        </button>

        {/* Actions */}
        <div className="flex items-center space-x-1 flex-shrink-0">
          <button
            type="button"
            onClick={onOpenLobby}
            className="flex items-center space-x-1 bg-[#00a884] hover:bg-[#06cf9c] text-[#111b21] text-xs font-semibold px-2.5 py-1.5 rounded-full transition-colors"
            title="Create or Join a Call Room"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Room</span>
          </button>

          {currentUser.role === 'director' && (
            <button
              type="button"
              onClick={onOpenDirectorConsole}
              className="p-2 text-amber-400 hover:bg-wa-surface-dark-active rounded-full transition-colors"
              title="Director Production Console"
            >
              <Clapperboard className="w-5 h-5" />
            </button>
          )}

          {activeConversationId && (
            <button
              type="button"
              onClick={() => onStartCall(true)}
              className="p-2 text-wa-text-secondary-dark hover:text-wa-teal-dark hover:bg-wa-surface-dark-active rounded-full transition-colors"
              title="Start Video Call in Active Room"
            >
              <Video className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="p-2 bg-wa-bg-dark border-b border-wa-border-dark">
        <div className="relative flex items-center bg-wa-surface-dark rounded-lg px-3 py-1.5">
          <Search className="w-4 h-4 text-wa-text-secondary-dark mr-2 flex-shrink-0" />
          <input
            type="text"
            placeholder="Search rooms or codes"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-transparent text-sm text-wa-text-primary-dark placeholder-wa-text-secondary-dark outline-none"
          />
        </div>
      </div>

      {/* Room / Conversation List */}
      <div className="flex-1 overflow-y-auto">
        {filteredConversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full px-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-wa-surface-dark flex items-center justify-center text-wa-teal-dark">
              <Users className="w-6 h-6" />
            </div>
            <p className="text-sm text-wa-text-secondary-dark">
              No rooms yet. Create a new call room or join one with a code.
            </p>
            <button
              type="button"
              onClick={onOpenLobby}
              className="px-4 py-2 rounded-full bg-[#00a884] text-[#111b21] text-xs font-semibold hover:bg-[#06cf9c] transition-colors"
            >
              Create or Join Room
            </button>
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const isActive = conv.id === activeConversationId;
            return (
              <div
                key={conv.id}
                onClick={() => onSelectConversation(conv.id)}
                className={`flex items-center px-3 py-3 cursor-pointer transition-colors border-b border-wa-border-dark/40 ${
                  isActive
                    ? 'bg-wa-surface-dark-active'
                    : 'hover:bg-wa-surface-dark/60'
                }`}
              >
                <div className="w-12 h-12 rounded-full bg-[#00a884]/15 border border-[#00a884]/40 flex items-center justify-center text-sm font-bold text-[#00a884] mr-3 flex-shrink-0">
                  {getInitials(conv.name)}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="font-medium text-wa-text-primary-dark text-sm truncate">
                      {conv.name}
                    </span>
                    <span className="text-[11px] text-wa-text-secondary-dark flex-shrink-0 ml-2">
                      {formatTimestamp(conv.lastMessage.timestamp)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="flex items-center text-xs text-wa-text-secondary-dark truncate pr-2">
                      {conv.lastMessage.isOutgoing && (
                        <span className="mr-1 inline-flex">
                          {conv.lastMessage.status === 'read' ? (
                            <CheckCheck className="w-3.5 h-3.5 text-wa-blue-tick" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                        </span>
                      )}
                      <span className="truncate">{conv.lastMessage.text}</span>
                    </div>

                    <div className="flex items-center space-x-1.5 flex-shrink-0">
                      {currentUser.role === 'director' && (
                        <span className="text-[10px] font-mono bg-[#182229] text-[#00a884] px-1.5 py-0.5 rounded border border-[#2a3942]">
                          {conv.id}
                        </span>
                      )}
                      {isActive && onlineCount > 0 && (
                        <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded-full font-medium">
                          {onlineCount} live
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
