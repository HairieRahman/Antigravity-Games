import { useState } from 'react';
import type { AvatarCustomization } from '../player';
import type { MultiplayerMode } from '../multiplayer';

export interface AvatarColorPreset {
  id: string;
  label: string;
  outfitColor: string;
  capeColor: string;
}

export const AVATAR_COLOR_PRESETS: AvatarColorPreset[] = [
  { id: 'skyfarer', label: 'Skyfarer', outfitColor: '#2e6f9e', capeColor: '#e0644c' },
  { id: 'grove', label: 'Grove Sage', outfitColor: '#3d8b6b', capeColor: '#f2b749' },
  { id: 'starweaver', label: 'Starweaver', outfitColor: '#6f4b9e', capeColor: '#49c5b6' },
  { id: 'crimson', label: 'Sun Guard', outfitColor: '#b84b4b', capeColor: '#f4d378' },
  { id: 'midnight', label: 'Night Watch', outfitColor: '#304057', capeColor: '#7a6ef5' },
  { id: 'sand', label: 'Coastal', outfitColor: '#c98838', capeColor: '#47b8c9' },
];

const QUICK_SHARDS = [
  { id: 'Plaza-1', label: 'Plaza-1', desc: 'Main Social Hub' },
  { id: 'Plaza-2', label: 'Plaza-2', desc: 'Quiet Courtyard' },
  { id: 'Study-Hall', label: 'Study-Hall', desc: 'Trivia & Logic Room' },
  { id: 'Grove-Coop', label: 'Grove-Coop', desc: 'Co-op Puzzle Shard' },
];

export interface JoinRoomModalProps {
  initialName: string;
  initialRoom: string;
  customization: AvatarCustomization;
  transportMode: MultiplayerMode;
  isFirstLaunch: boolean;
  onPreviewCustomization: (patch: Partial<AvatarCustomization>) => void;
  onJoinRoom: (displayName: string, roomId: string) => void;
  onClose?: () => void;
}

export function JoinRoomModal({
  initialName,
  initialRoom,
  customization,
  transportMode,
  isFirstLaunch,
  onPreviewCustomization,
  onJoinRoom,
  onClose,
}: JoinRoomModalProps) {
  const [name, setName] = useState(initialName || 'Skyfarer');
  const [roomCode, setRoomCode] = useState(initialRoom || 'Plaza-1');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().slice(0, 20) || 'Skyfarer';
    const cleanRoom = roomCode.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'Plaza-1';
    onJoinRoom(cleanName, cleanRoom);
  };

  return (
    <div
      className="modal-backdrop join-backdrop hud-interactive"
      onClick={!isFirstLaunch && onClose ? onClose : undefined}
    >
      <form
        className="glass-card modal-card join-card"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <div>
            <span className="modal-kicker">Ready All Players · Multiplayer Shard</span>
            <h2>{isFirstLaunch ? 'Join Nexus Square' : 'Switch Room / Shard'}</h2>
          </div>
          {!isFirstLaunch && onClose && (
            <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
              ✕
            </button>
          )}
        </div>

        <div className="transport-badge-row">
          <span className="transport-pill">
            {transportMode === 'supabase'
              ? '☁ Supabase Realtime Connected'
              : '⚡ Local Broadcast Mode (Multi-Tab Live Sync)'}
          </span>
        </div>

        <div className="custom-group">
          <label htmlFor="join-player-name">Traveler Name</label>
          <input
            id="join-player-name"
            type="text"
            className="glass-input"
            maxLength={20}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your traveler name..."
          />
        </div>

        <div className="custom-group">
          <label>Character Model</label>
          <div className="chip-row">
            {(
              [
                { id: 'stylized', label: 'Skyfarer (Custom)' },
                { id: 'batik', label: 'Batik Traveler (.glb)' },
                { id: 'kebaya', label: 'Kebaya Traveler (.glb)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`chip-btn ${(customization.modelStyle ?? 'stylized') === opt.id ? 'selected' : ''}`}
                onClick={() => onPreviewCustomization({ modelStyle: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="custom-group">
          <label>Avatar Color Preset</label>
          <div className="preset-grid">
            {AVATAR_COLOR_PRESETS.map((preset) => {
              const selected =
                customization.outfitColor === preset.outfitColor &&
                customization.capeColor === preset.capeColor;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`preset-btn ${selected ? 'selected' : ''}`}
                  onClick={() =>
                    onPreviewCustomization({
                      outfitColor: preset.outfitColor,
                      capeColor: preset.capeColor,
                    })
                  }
                >
                  <span className="preset-swatches">
                    <i style={{ background: preset.outfitColor }} />
                    <i style={{ background: preset.capeColor }} />
                  </span>
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="custom-group">
          <label>Quick Server / Room Selector</label>
          <div className="shard-grid">
            {QUICK_SHARDS.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`shard-btn ${roomCode === s.id ? 'selected' : ''}`}
                onClick={() => setRoomCode(s.id)}
              >
                <strong>{s.label}</strong>
                <span>{s.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="custom-group">
          <label htmlFor="join-room-code">Or Private Study / Friend Room Code</label>
          <input
            id="join-room-code"
            type="text"
            className="glass-input"
            maxLength={20}
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value)}
            placeholder="e.g. Plaza-1 or STUDY-2026"
          />
        </div>

        <p className="clue-empty">
          {transportMode === 'supabase'
            ? 'Share this room code with friends to explore, chat, ping clues, and solve co-op puzzles together.'
            : 'Tip: Open a second browser tab with the same room code (e.g. Plaza-1) to test live 2-player movement, chat, pings, and Co-op Pressure Plates!'}
        </p>

        <div className="modal-footer-row">
          <button type="submit" className="primary-cta-btn full-width">
            {isFirstLaunch ? `Enter ${roomCode || 'Plaza-1'} →` : `Join ${roomCode || 'Plaza-1'} →`}
          </button>
        </div>
      </form>
    </div>
  );
}
