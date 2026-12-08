import React, { useState } from 'react';
import {
  Video,
  MessageSquare,
  Plus,
  LogIn,
  Settings,
  X,
  Users,
  Clapperboard,
  Eye,
  Sparkles,
  Check
} from 'lucide-react';
import { UserRole } from '../../../shared/types.js';
import { generateRoomCode, extractRoomCode, normalizeServerUrl } from '../../config.js';

interface JoinLobbyProps {
  initialName: string;
  initialRole: UserRole;
  initialRoomCode?: string;
  serverUrl: string;
  canClose: boolean;
  onClose?: () => void;
  onEnterRoom: (params: {
    userName: string;
    role: UserRole;
    roomCode: string;
    roomName: string;
    serverUrl: string;
    startCallImmediately: boolean;
  }) => void;
}

export const JoinLobby: React.FC<JoinLobbyProps> = ({
  initialName,
  initialRole,
  initialRoomCode = '',
  serverUrl: initialServerUrl,
  canClose,
  onClose,
  onEnterRoom
}) => {
  const [mode, setMode] = useState<'join' | 'create'>(initialRoomCode ? 'join' : 'create');
  const [userName, setUserName] = useState(initialName);
  const [role, setRole] = useState<UserRole>(initialRoomCode ? 'actor' : initialRole || 'director');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode);
  const [roomNameInput, setRoomNameInput] = useState('');
  const [generatedCode, setGeneratedCode] = useState(() => generateRoomCode());
  const [serverUrl, setServerUrl] = useState(initialServerUrl);
  const [showServerSettings, setShowServerSettings] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (startCallImmediately: boolean) => {
    const cleanName = userName.trim();
    if (!cleanName) {
      setError('Please enter your name');
      return;
    }

    const cleanServer = normalizeServerUrl(serverUrl);
    if (!cleanServer) {
      setError('Please enter a valid server URL');
      return;
    }

    if (mode === 'join') {
      const code = extractRoomCode(roomCodeInput);
      if (!code) {
        setError('Please enter a room code or paste an invite link');
        return;
      }
      setError('');
      onEnterRoom({
        userName: cleanName,
        role,
        roomCode: code,
        roomName: `Room ${code}`,
        serverUrl: cleanServer,
        startCallImmediately
      });
    } else {
      const code = generatedCode;
      const title = roomNameInput.trim() || `Call Room ${code}`;
      setError('');
      onEnterRoom({
        userName: cleanName,
        role,
        roomCode: code,
        roomName: title,
        serverUrl: cleanServer,
        startCallImmediately
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0b141a]/95 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-md bg-[#111b21] border border-[#2a3942] rounded-2xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-4 bg-[#202c33] border-b border-[#2a3942] flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-full bg-[#00a884] flex items-center justify-center shadow">
              <Video className="w-5 h-5 text-[#111b21]" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-[#e9edef] leading-tight">
                SceneCall
              </h1>
              <p className="text-xs text-[#8696a0]">
                Create a call or join with a code
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-1">
            <button
              type="button"
              onClick={() => setShowServerSettings(s => !s)}
              className={`p-2 rounded-full transition-colors ${
                showServerSettings
                  ? 'bg-[#00a884]/20 text-[#00a884]'
                  : 'text-[#8696a0] hover:text-[#e9edef] hover:bg-[#2a3942]'
              }`}
              title="Server Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
            {canClose && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-full text-[#8696a0] hover:text-[#e9edef] hover:bg-[#2a3942] transition-colors"
                title="Back to Rooms"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Name Input */}
          <div>
            <label className="block text-xs font-medium text-[#8696a0] mb-1.5">
              Your Name
            </label>
            <input
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="Enter your name"
              className="w-full bg-[#202c33] border border-[#2a3942] focus:border-[#00a884] rounded-xl px-3.5 py-2.5 text-sm text-[#e9edef] placeholder-[#8696a0] outline-none transition-colors"
            />
          </div>

          {/* Role Selector */}
          <div>
            <label className="block text-xs font-medium text-[#8696a0] mb-1.5">
              Mode
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'actor' as UserRole, label: 'Participant', icon: Users },
                { id: 'director' as UserRole, label: 'Director', icon: Clapperboard },
                { id: 'observer' as UserRole, label: 'Observer', icon: Eye }
              ].map((opt) => {
                const Icon = opt.icon;
                const active = role === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRole(opt.id)}
                    className={`flex items-center justify-center space-x-1.5 py-2 px-2 rounded-xl text-xs font-medium border transition-all ${
                      active
                        ? 'bg-[#00a884]/15 border-[#00a884] text-[#00a884]'
                        : 'bg-[#202c33] border-[#2a3942] text-[#8696a0] hover:text-[#e9edef]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Create vs Join Tabs */}
          <div className="grid grid-cols-2 bg-[#202c33] p-1 rounded-xl border border-[#2a3942]">
            <button
              type="button"
              onClick={() => {
                setMode('create');
                setRole('director');
                setError('');
              }}
              className={`flex items-center justify-center space-x-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'create'
                  ? 'bg-[#00a884] text-[#111b21]'
                  : 'text-[#8696a0] hover:text-[#e9edef]'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>Create Room</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('join');
                setRole('actor');
                setError('');
              }}
              className={`flex items-center justify-center space-x-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'join'
                  ? 'bg-[#00a884] text-[#111b21]'
                  : 'text-[#8696a0] hover:text-[#e9edef]'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>Join Room</span>
            </button>
          </div>

          {mode === 'create' ? (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#8696a0] mb-1.5">
                  Room Name (optional)
                </label>
                <input
                  type="text"
                  value={roomNameInput}
                  onChange={(e) => setRoomNameInput(e.target.value)}
                  placeholder="e.g. Hangout, Team Call, Scene 1"
                  className="w-full bg-[#202c33] border border-[#2a3942] focus:border-[#00a884] rounded-xl px-3.5 py-2.5 text-sm text-[#e9edef] placeholder-[#8696a0] outline-none"
                />
              </div>

              <div className="flex items-center justify-between bg-[#182229] border border-[#2a3942] rounded-xl px-3.5 py-2.5">
                <div>
                  <div className="text-[11px] text-[#8696a0]">Room Code</div>
                  <div className="text-base font-mono font-bold tracking-wider text-[#00a884]">
                    {generatedCode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGeneratedCode(generateRoomCode())}
                  className="text-xs text-[#8696a0] hover:text-[#e9edef] flex items-center space-x-1 bg-[#202c33] px-2.5 py-1.5 rounded-lg border border-[#2a3942]"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>New Code</span>
                </button>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-[#8696a0] mb-1.5">
                Room Code or Invite Link
              </label>
              <input
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value)}
                placeholder="Paste invite link or code (e.g. ABC-123)"
                className="w-full bg-[#202c33] border border-[#2a3942] focus:border-[#00a884] rounded-xl px-3.5 py-2.5 text-sm font-mono text-[#e9edef] placeholder-[#8696a0] outline-none"
              />
            </div>
          )}

          {/* Optional Server URL Settings */}
          {showServerSettings && (
            <div className="bg-[#182229] border border-[#2a3942] rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-[#8696a0]">
                  Signaling Server URL
                </label>
                <span className="text-[10px] text-[#00a884] flex items-center space-x-1">
                  <Check className="w-3 h-3" />
                  <span>HTTPS / WSS</span>
                </span>
              </div>
              <input
                type="url"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="https://your-server.up.railway.app"
                className="w-full bg-[#111b21] border border-[#2a3942] focus:border-[#00a884] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#e9edef] outline-none"
              />
            </div>
          )}

          {error && (
            <div className="text-xs text-red-400 bg-red-950/40 border border-red-800/40 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {/* Primary Actions */}
          <div className="grid grid-cols-1 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              className="w-full py-3 rounded-xl bg-[#00a884] hover:bg-[#06cf9c] text-[#111b21] font-semibold text-sm flex items-center justify-center space-x-2 transition-colors shadow-lg"
            >
              <Video className="w-4 h-4" />
              <span>{mode === 'create' ? 'Create & Start Video Call' : 'Join Video Call'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              className="w-full py-2.5 rounded-xl bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] font-medium text-sm flex items-center justify-center space-x-2 border border-[#2a3942] transition-colors"
            >
              <MessageSquare className="w-4 h-4 text-[#00a884]" />
              <span>{mode === 'create' ? 'Create & Open Room Chat' : 'Join Room Chat'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
