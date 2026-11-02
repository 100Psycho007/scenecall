import React, { useState } from 'react';
import { 
  Search, 
  MessageSquarePlus, 
  MoreVertical, 
  Sliders, 
  Users, 
  Check, 
  CheckCheck, 
  Clapperboard,
  Video,
  ShieldAlert
} from 'lucide-react';
import { Conversation, UserRole, Participant } from '../../../shared/types.js';

interface SidebarProps {
  conversations: Conversation[];
  activeConversationId: string;
  onSelectConversation: (id: string) => void;
  currentUser: Participant;
  onChangeUser: (role: UserRole) => void;
  onOpenDirectorConsole: () => void;
  onStartCall: (isGroup: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  conversations,
  activeConversationId,
  onSelectConversation,
  currentUser,
  onChangeUser,
  onOpenDirectorConsole,
  onStartCall
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'unread' | 'favorites' | 'groups'>('all');

  const filteredConversations = conversations.filter(conv => {
    const matchesSearch = conv.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          conv.lastMessage.text.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;

    if (activeFilter === 'unread') return conv.unreadCount > 0;
    if (activeFilter === 'groups') return conv.isGroup;
    return true;
  });

  const formatTimestamp = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    if (date.toDateString() === now.toDateString()) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <div className="w-full md:w-[380px] lg:w-[420px] h-full flex flex-col bg-wa-bg-dark border-r border-wa-border-dark select-none flex-shrink-0">
      {/* Top Header */}
      <div className="h-16 px-4 bg-wa-surface-dark flex items-center justify-between border-b border-wa-border-dark flex-shrink-0">
        <div className="flex items-center space-x-3">
          <div className="relative">
            <img 
              src={currentUser.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'} 
              alt={currentUser.name} 
              className="w-10 h-10 rounded-full object-cover ring-2 ring-wa-teal-dark/50"
            />
            <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-wa-surface-dark ${
              currentUser.role === 'director' ? 'bg-amber-500' : 'bg-wa-teal-dark'
            }`} />
          </div>
          <div className="flex flex-col">
            <span className="font-semibold text-wa-text-primary-dark text-sm truncate max-w-[120px]">
              {currentUser.name}
            </span>
            <div className="flex items-center space-x-1">
              <span className="text-[11px] text-wa-teal-dark font-medium capitalize">
                {currentUser.role}
              </span>
              {currentUser.isObserver && (
                <span className="text-[10px] bg-purple-900/60 text-purple-300 px-1 rounded font-mono">
                  MONITOR
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center space-x-1">
          {/* Role switcher for easy pair-testing right inside the UI */}
          <select 
            value={currentUser.role}
            onChange={(e) => onChangeUser(e.target.value as UserRole)}
            className="bg-wa-surface-dark-active text-xs text-wa-text-secondary-dark rounded px-2 py-1 border border-wa-border-dark outline-none cursor-pointer hover:text-wa-text-primary-dark"
            title="Switch User Role for Testing"
          >
            <option value="director">Director</option>
            <option value="actor">Actor (Emma)</option>
            <option value="observer">Observer (Sarah)</option>
          </select>

          {/* Director Production Console Button */}
          <button 
            onClick={onOpenDirectorConsole}
            className="p-2 text-amber-400 hover:bg-wa-surface-dark-active rounded-full transition-colors relative"
            title="Open Film Production Director Console"
          >
            <Clapperboard className="w-5 h-5" />
          </button>

          <button 
            onClick={() => onStartCall(true)}
            className="p-2 text-wa-text-secondary-dark hover:text-wa-teal-dark hover:bg-wa-surface-dark-active rounded-full transition-colors"
            title="Instant Group Rehearsal Call"
          >
            <Video className="w-5 h-5" />
          </button>

          <button className="p-2 text-wa-text-secondary-dark hover:text-wa-text-primary-dark hover:bg-wa-surface-dark-active rounded-full transition-colors">
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Production Notice Banner */}
      <div className="bg-amber-950/30 border-b border-amber-800/30 px-3 py-1.5 flex items-center justify-between text-xs text-amber-200/90">
        <div className="flex items-center space-x-1.5 truncate">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
          <span className="truncate">SceneCall Production Mode: Scene 4 Ready</span>
        </div>
        <button 
          onClick={onOpenDirectorConsole}
          className="text-[11px] underline text-amber-400 hover:text-amber-300 font-medium ml-2 flex-shrink-0"
        >
          Console
        </button>
      </div>

      {/* Search and Filter */}
      <div className="p-2 bg-wa-bg-dark border-b border-wa-border-dark">
        <div className="relative flex items-center bg-wa-surface-dark rounded-lg px-3 py-1.5">
          <Search className="w-4 h-4 text-wa-text-secondary-dark mr-2 flex-shrink-0" />
          <input
            type="text"
            placeholder="Search or start new chat"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-transparent text-sm text-wa-text-primary-dark placeholder-wa-text-secondary-dark outline-none"
          />
        </div>

        {/* Filter Chips */}
        <div className="flex items-center space-x-1.5 mt-2 overflow-x-auto pb-1 scrollbar-none">
          {(['all', 'unread', 'favorites', 'groups'] as const).map((filter) => (
            <button
              key={filter}
              onClick={() => setActiveFilter(filter)}
              className={`px-3 py-1 rounded-full text-xs font-medium capitalize transition-colors flex-shrink-0 ${
                activeFilter === filter
                  ? 'bg-wa-teal-dark/20 text-wa-teal-dark border border-wa-teal-dark/40'
                  : 'bg-wa-surface-dark text-wa-text-secondary-dark hover:bg-wa-surface-dark-active'
              }`}
            >
              {filter}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto divide-y divide-wa-border-dark/40">
        {filteredConversations.map((conv) => {
          const isActive = conv.id === activeConversationId;
          return (
            <div
              key={conv.id}
              onClick={() => onSelectConversation(conv.id)}
              className={`flex items-center px-3 py-3 cursor-pointer transition-colors ${
                isActive ? 'bg-wa-surface-dark-active' : 'hover:bg-wa-surface-dark/60'
              }`}
            >
              {/* Avatar */}
              <div className="relative mr-3 flex-shrink-0">
                <img
                  src={conv.avatar}
                  alt={conv.name}
                  className="w-12 h-12 rounded-full object-cover"
                />
                {conv.online && (
                  <span className="absolute bottom-0 right-0 w-3 h-3 bg-wa-teal-dark border-2 border-wa-bg-dark rounded-full" />
                )}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-baseline mb-1">
                  <h3 className="font-medium text-sm text-wa-text-primary-dark truncate">
                    {conv.name}
                  </h3>
                  <span className={`text-[11px] flex-shrink-0 ${
                    conv.unreadCount > 0 ? 'text-wa-teal-dark font-medium' : 'text-wa-text-secondary-dark'
                  }`}>
                    {formatTimestamp(conv.lastMessage.timestamp)}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <div className="flex items-center text-xs text-wa-text-secondary-dark truncate pr-2">
                    {conv.lastMessage.isOutgoing && (
                      <span className="mr-1 inline-flex">
                        {conv.lastMessage.status === 'read' ? (
                          <CheckCheck className="w-3.5 h-3.5 text-wa-blue-tick" />
                        ) : conv.lastMessage.status === 'delivered' ? (
                          <CheckCheck className="w-3.5 h-3.5 text-wa-text-secondary-dark" />
                        ) : (
                          <Check className="w-3.5 h-3.5 text-wa-text-secondary-dark" />
                        )}
                      </span>
                    )}
                    <span className="truncate">{conv.lastMessage.text}</span>
                  </div>

                  {conv.unreadCount > 0 && (
                    <span className="w-5 h-5 rounded-full bg-wa-teal-dark text-[11px] font-bold text-wa-bg-dark flex items-center justify-center flex-shrink-0">
                      {conv.unreadCount}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
