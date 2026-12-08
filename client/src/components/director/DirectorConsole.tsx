import React, { useState } from 'react';
import { 
  Clapperboard, 
  Radio, 
  Square, 
  RotateCcw, 
  Activity, 
  Wifi, 
  Eye, 
  EyeOff, 
  Sliders, 
  Download, 
  FileText, 
  ShieldCheck, 
  X,
  Volume2,
  Mic,
  Video
} from 'lucide-react';
import { Participant, SlateMetadata, RecordingSession, NetworkEffectConfig } from '../../../shared/types.js';

interface DirectorConsoleProps {
  participants: Participant[];
  currentUserId: string;
  isDirector: boolean;
  activeTakeSlate: SlateMetadata | null;
  isRecordingActive: boolean;
  recordingSessions: RecordingSession[];
  onStartTake: (slate: SlateMetadata) => void;
  onStopTake: () => void;
  onApplyNetworkPreset: (targetId: string, preset: 'mild' | 'moderate' | 'severe' | 'off') => void;
  onResetNetworkEffects: () => void;
  onToggleObserverMode: () => void;
  isObserver: boolean;
  onClose: () => void;
}

export const DirectorConsole: React.FC<DirectorConsoleProps> = ({
  participants,
  currentUserId,
  isDirector,
  activeTakeSlate,
  isRecordingActive,
  recordingSessions,
  onStartTake,
  onStopTake,
  onApplyNetworkPreset,
  onResetNetworkEffects,
  onToggleObserverMode,
  isObserver,
  onClose
}) => {
  const currentDirector = participants.find(p => p.id === currentUserId);
  const [scene, setScene] = useState('Scene 1');
  const [takeNumber, setTakeNumber] = useState(1);
  const [directorName, setDirectorName] = useState(currentDirector?.name || 'Director');
  const [productionName, setProductionName] = useState('SceneCall Production');
  const [selectedActorForEffect, setSelectedActorForEffect] = useState(
    participants.find(p => p.role === 'actor')?.id || ''
  );
  const [activeTab, setActiveTab] = useState<'slate' | 'actors' | 'network' | 'takes'>('slate');

  const handleStartTake = () => {
    const slate: SlateMetadata = {
      scene,
      take: takeNumber,
      director: directorName,
      production: productionName,
      timestamp: Date.now()
    };
    onStartTake(slate);
  };

  const handleStopTake = () => {
    onStopTake();
    setTakeNumber(t => t + 1); // Auto-advance take number
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 select-none">
      <div className="bg-[#111b21] border border-amber-500/40 w-full max-w-4xl h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Top Header */}
        <div className="h-16 px-6 bg-[#182229] border-b border-wa-border-dark flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-lg">
              <Clapperboard className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center space-x-2">
                <span>SceneCall Director Production Console</span>
                <span className="text-[10px] bg-amber-500/30 text-amber-300 font-mono px-2 py-0.5 rounded border border-amber-500/40">
                  {isDirector ? 'AUTHENTICATED DIRECTOR' : 'UNAUTHORIZED'}
                </span>
              </h2>
              <p className="text-xs text-wa-text-secondary-dark">
                Take synchronization, multi-actor recording & rehearsed scene network effects
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-wa-text-secondary-dark hover:text-white hover:bg-wa-surface-dark-active rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="h-12 bg-[#0b141a] px-6 flex items-center space-x-4 border-b border-wa-border-dark flex-shrink-0">
          {[
            { id: 'slate', label: 'Take & Slate Control', icon: Clapperboard },
            { id: 'actors', label: 'Actor Roster & Meters', icon: Activity },
            { id: 'network', label: 'Network Effects', icon: Wifi },
            { id: 'takes', label: `Takes Archive (${recordingSessions.length})`, icon: FileText }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center space-x-2 px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  isActive
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    : 'text-wa-text-secondary-dark hover:text-white hover:bg-wa-surface-dark'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB 1: SLATE & TAKE CONTROLLER */}
          {activeTab === 'slate' && (
            <div className="space-y-6">
              {/* Slate Input Grid */}
              <div className="bg-[#182229] p-5 rounded-xl border border-wa-border-dark space-y-4">
                <h3 className="text-sm font-semibold text-white flex items-center space-x-2">
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                  <span>Production Slate Information</span>
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="text-[11px] font-medium text-wa-text-secondary-dark uppercase block mb-1">
                      Scene
                    </label>
                    <input
                      type="text"
                      value={scene}
                      onChange={(e) => setScene(e.target.value)}
                      disabled={isRecordingActive}
                      className="w-full bg-[#111b21] border border-wa-border-dark text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-amber-400 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-wa-text-secondary-dark uppercase block mb-1">
                      Take Number
                    </label>
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => setTakeNumber(t => Math.max(1, t - 1))}
                        disabled={isRecordingActive}
                        className="px-3 py-2 bg-[#111b21] border border-wa-border-dark text-white rounded-lg text-sm font-bold hover:bg-wa-surface-dark-active"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        value={takeNumber}
                        onChange={(e) => setTakeNumber(Math.max(1, Number(e.target.value)))}
                        disabled={isRecordingActive}
                        className="w-full bg-[#111b21] border border-wa-border-dark text-white rounded-lg px-3 py-2 text-sm text-center outline-none focus:border-amber-400 font-mono font-bold"
                      />
                      <button
                        onClick={() => setTakeNumber(t => t + 1)}
                        disabled={isRecordingActive}
                        className="px-3 py-2 bg-[#111b21] border border-wa-border-dark text-white rounded-lg text-sm font-bold hover:bg-wa-surface-dark-active"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-wa-text-secondary-dark uppercase block mb-1">
                      Director
                    </label>
                    <input
                      type="text"
                      value={directorName}
                      onChange={(e) => setDirectorName(e.target.value)}
                      disabled={isRecordingActive}
                      className="w-full bg-[#111b21] border border-wa-border-dark text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-wa-text-secondary-dark uppercase block mb-1">
                      Production
                    </label>
                    <input
                      type="text"
                      value={productionName}
                      onChange={(e) => setProductionName(e.target.value)}
                      disabled={isRecordingActive}
                      className="w-full bg-[#111b21] border border-wa-border-dark text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {/* Big Action Bar */}
                <div className="pt-4 border-t border-wa-border-dark/60 flex items-center justify-between">
                  <div>
                    {isRecordingActive ? (
                      <div className="flex items-center space-x-2 text-red-400 animate-pulse font-mono text-sm font-bold">
                        <Radio className="w-5 h-5" />
                        <span>RECORDING TAKE IN PROGRESS — {activeTakeSlate?.scene} | T{activeTakeSlate?.take}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-wa-text-secondary-dark">
                        Starting a take will signal all consenting actors to synchronize local track capture.
                      </span>
                    )}
                  </div>

                  <div className="flex items-center space-x-3">
                    {isRecordingActive ? (
                      <button
                        onClick={handleStopTake}
                        className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl flex items-center space-x-2 shadow-lg transition-all"
                      >
                        <Square className="w-4 h-4 fill-current" />
                        <span>CUT & STOP TAKE</span>
                      </button>
                    ) : (
                      <button
                        onClick={handleStartTake}
                        disabled={!isDirector}
                        className="px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl flex items-center space-x-2 shadow-lg transition-all disabled:opacity-50"
                      >
                        <Radio className="w-4 h-4" />
                        <span>ACTION • START TAKE</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Private Director Monitoring Toggle */}
              <div className="bg-[#182229] p-5 rounded-xl border border-wa-border-dark flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className={`p-2.5 rounded-xl ${isObserver ? 'bg-purple-500/20 text-purple-400' : 'bg-wa-surface-dark-active text-wa-text-secondary-dark'}`}>
                    {isObserver ? <EyeOff className="w-6 h-6" /> : <Eye className="w-6 h-6" />}
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-white">
                      Private Director Monitoring Mode
                    </h4>
                    <p className="text-xs text-wa-text-secondary-dark">
                      Monitor actors silently without appearing as an on-camera video tile. (Disclosed & authorized).
                    </p>
                  </div>
                </div>

                <button
                  onClick={onToggleObserverMode}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                    isObserver
                      ? 'bg-purple-600 hover:bg-purple-700 text-white shadow'
                      : 'bg-[#111b21] hover:bg-wa-surface-dark-active text-wa-text-secondary-dark border border-wa-border-dark'
                  }`}
                >
                  {isObserver ? 'OBSERVER MODE ON' : 'ENABLE OBSERVER MODE'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: ACTOR ROSTER & LIVE VU METERS */}
          {activeTab === 'actors' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {participants.map((p) => (
                  <div
                    key={p.id}
                    className="bg-[#182229] p-4 rounded-xl border border-wa-border-dark space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <img
                          src={p.avatar}
                          alt={p.name}
                          className="w-10 h-10 rounded-full object-cover"
                        />
                        <div>
                          <div className="text-sm font-medium text-white flex items-center space-x-1.5">
                            <span>{p.name}</span>
                            {p.id === currentUserId && <span className="text-[10px] text-amber-400">(You)</span>}
                          </div>
                          <span className="text-xs text-wa-teal-dark font-mono uppercase">{p.role}</span>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2 text-xs">
                        <span className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                          p.isRecordingConsented 
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' 
                            : 'bg-red-950 text-red-400 border border-red-800'
                        }`}>
                          {p.isRecordingConsented ? 'CONSENTED' : 'NO CONSENT'}
                        </span>
                      </div>
                    </div>

                    {/* Audio VU Meter */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-wa-text-secondary-dark">
                        <span className="flex items-center space-x-1">
                          <Volume2 className="w-3 h-3" />
                          <span>Mic Level</span>
                        </span>
                        <span>{p.audioLevel}%</span>
                      </div>
                      <div className="w-full h-2 bg-[#111b21] rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-150 ${
                            p.audioLevel > 75 
                              ? 'bg-red-500' 
                              : p.audioLevel > 40 
                              ? 'bg-amber-400' 
                              : 'bg-wa-teal-dark'
                          }`}
                          style={{ width: `${p.audioLevel}%` }}
                        />
                      </div>
                    </div>

                    {/* Status Icons */}
                    <div className="flex items-center justify-between pt-2 border-t border-wa-border-dark/40 text-xs text-wa-text-secondary-dark">
                      <div className="flex items-center space-x-3">
                        <span className="flex items-center space-x-1">
                          {p.isAudioMuted ? <span className="text-red-400">Mic Muted</span> : <span className="text-emerald-400">Mic Live</span>}
                        </span>
                        <span className="flex items-center space-x-1">
                          {p.isVideoMuted ? <span className="text-red-400">Cam Off</span> : <span className="text-emerald-400">Cam Live</span>}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] capitalize text-wa-teal-light">
                        {p.networkQuality}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: NETWORK EFFECTS SIMULATION */}
          {activeTab === 'network' && (
            <div className="space-y-6">
              <div className="bg-[#182229] p-5 rounded-xl border border-wa-border-dark space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white flex items-center space-x-2">
                      <Wifi className="w-4 h-4 text-amber-400" />
                      <span>Rehearsed Scene Network Degradation Simulation</span>
                    </h3>
                    <p className="text-xs text-wa-text-secondary-dark mt-1">
                      Simulate network lag and stutter for a specific actor during rehearsal cues.
                    </p>
                  </div>

                  <button
                    onClick={onResetNetworkEffects}
                    className="px-3 py-1.5 bg-[#111b21] hover:bg-wa-surface-dark-active border border-wa-border-dark text-xs font-semibold text-white rounded-lg flex items-center space-x-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>RESET ALL TO NORMAL</span>
                  </button>
                </div>

                {/* Target Actor Selector */}
                <div>
                  <label className="text-[11px] font-medium text-wa-text-secondary-dark uppercase block mb-1">
                    Select Target Actor
                  </label>
                  <select
                    value={selectedActorForEffect}
                    onChange={(e) => setSelectedActorForEffect(e.target.value)}
                    className="w-full md:w-80 bg-[#111b21] border border-wa-border-dark text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-amber-400"
                  >
                    {participants.filter(p => p.role === 'actor').map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>

                {/* Preset Buttons */}
                <div className="pt-2">
                  <span className="text-[11px] font-medium text-wa-text-secondary-dark uppercase block mb-2">
                    Calibrated Production Profiles
                  </span>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                      { id: 'off', label: 'Normal / Off', desc: '0ms delay, 0% loss' },
                      { id: 'mild', label: 'Mild Degradation', desc: '150ms delay, 3% loss' },
                      { id: 'moderate', label: 'Moderate Tunnel', desc: '380ms delay, 10% loss' },
                      { id: 'severe', label: 'Severe Breakdown', desc: '850ms delay, 25% loss' }
                    ].map((preset) => (
                      <button
                        key={preset.id}
                        onClick={() => onApplyNetworkPreset(selectedActorForEffect, preset.id as any)}
                        className="bg-[#111b21] hover:bg-wa-surface-dark-active border border-wa-border-dark p-3 rounded-xl text-left transition-colors group"
                      >
                        <div className="text-xs font-bold text-white group-hover:text-amber-400">
                          {preset.label}
                        </div>
                        <div className="text-[11px] text-wa-text-secondary-dark mt-0.5">
                          {preset.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: TAKES ARCHIVE */}
          {activeTab === 'takes' && (
            <div className="space-y-4">
              {recordingSessions.length === 0 ? (
                <div className="text-center py-12 text-wa-text-secondary-dark text-sm">
                  No takes recorded yet. Start a take from the "Take & Slate Control" tab.
                </div>
              ) : (
                <div className="space-y-3">
                  {recordingSessions.map((session) => (
                    <div
                      key={session.takeId}
                      className="bg-[#182229] p-4 rounded-xl border border-wa-border-dark space-y-2"
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="text-sm font-bold text-white flex items-center space-x-2">
                            <span>{session.slate.scene} • Take {session.slate.take}</span>
                            <span className="font-mono text-xs text-amber-400">[{session.takeId}]</span>
                          </div>
                          <div className="text-xs text-wa-text-secondary-dark mt-0.5">
                            Recorded: {new Date(session.startTime).toLocaleString()} • {session.tracks.length} Tracks
                          </div>
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => {
                              const blob = new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = `${session.takeId}-manifest.json`;
                              a.click();
                            }}
                            className="px-3 py-1 bg-[#111b21] hover:bg-wa-surface-dark border border-wa-border-dark text-xs text-white rounded-lg flex items-center space-x-1.5"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Export Manifest</span>
                          </button>
                        </div>
                      </div>

                      {/* Track List */}
                      <div className="mt-2 divide-y divide-wa-border-dark/40 border-t border-wa-border-dark/40 pt-2">
                        {session.tracks.map((track) => (
                          <div key={track.participantId} className="py-1.5 flex justify-between items-center text-xs">
                            <span className="text-white font-medium">{track.participantName} ({track.role})</span>
                            <span className="text-wa-text-secondary-dark font-mono">
                              Offset: {track.startOffsetMs}ms {track.durationMs ? `• Duration: ${Math.round(track.durationMs / 1000)}s` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
