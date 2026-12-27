import { useEffect, useState, type MutableRefObject } from 'react';
import {
  playerInput,
  type AvatarCustomization,
  type EmoteId,
  type HatId,
  type PlayerTelemetry,
  type TrailId,
} from '../player';
import {
  XP_PER_LEVEL,
  type CapeStyleId,
  type DiamondBundle,
  type PetId,
  type PlayerProgressionSnapshot,
  type ShopCatalogItem,
} from '../economy';
import type { TriviaTierDef } from '../mysteries';
import type {
  ChatMessage,
  MultiplayerMode,
  PingBeacon,
  RemotePlayerSnapshot,
} from '../multiplayer';
import type { GrappleAnchor, WorldInteractable } from '../world';
import { CompassMinimap } from './CompassMinimap';
import { TouchControls } from './TouchControls';
import {
  AstrolabePuzzleModal,
  KeepersTrialModal,
  QuestJournalModal,
} from './QuestModals';
import { ShopModal, type ShopTabId } from './ShopModal';
import { JoinRoomModal } from './JoinRoomModal';
import { ChatPanel } from './ChatPanel';

export type ActiveModal =
  | 'none'
  | 'join'
  | 'notice'
  | 'avatar'
  | 'shop'
  | 'outfitter'
  | 'astrolabe'
  | 'trivia';

export interface ToastNotice {
  id: number;
  title: string;
  body: string;
  rewardLine?: string;
}

export interface HudOverlayProps {
  progression: PlayerProgressionSnapshot;
  roomId: string;
  transportMode: MultiplayerMode;
  hasJoinedRoom: boolean;
  remotePeers: RemotePlayerSnapshot[];
  pings: PingBeacon[];
  chatMessages: ChatMessage[];
  chatMuted: boolean;
  onToggleChatMute: () => void;
  onSendChat: (cleanText: string, isQuickChat?: boolean) => void;
  onDropPing: (label?: string) => void;
  onJoinRoom: (displayName: string, roomId: string) => void;
  onUpdateCustomization: (next: Partial<AvatarCustomization>) => void;
  onSelectCapeStyle: (style: CapeStyleId) => void;
  onSelectPet: (pet: PetId) => void;
  onPurchaseItem: (item: ShopCatalogItem) => void;
  onEquipItem: (item: ShopCatalogItem) => void;
  onDeploySocial: (kind: 'campfire' | 'portable-bench') => void;
  onToggleMagnifyingRelic: () => void;
  onSandboxPurchaseDiamonds: (bundle: DiamondBundle) => Promise<void>;
  onSolveAstrolabe: () => void;
  onCompleteTriviaTier: (tier: TriviaTierDef) => void;
  activeNpcId: string;
  aiCompanionActive: boolean;
  onToggleAiCompanion: () => void;
  coopStatus: { alpha: boolean; beta: boolean; progress: number };
  activeEmote: EmoteId;
  onTriggerEmote: (emote: EmoteId, bubbleText: string, quickChatText?: string, autoPing?: boolean) => void;
  nearestInteractable: WorldInteractable | null;
  nearestGrapple: GrappleAnchor | null;
  onTapInteract: () => void;
  activeModal: ActiveModal;
  onOpenModal: (modal: ActiveModal) => void;
  toast: ToastNotice | null;
  timeOfDay: number;
  onTimeOfDayChange: (value: number) => void;
  telemetryRef: MutableRefObject<PlayerTelemetry>;
}

const OUTFIT_SWATCHES = ['#2e6f9e', '#3d8b6b', '#874f9e', '#b84b4b', '#364559', '#c98838'];
const CAPE_SWATCHES = ['#e0644c', '#f2b749', '#49c5b6', '#7a6ef5', '#e8edf5', '#2a374b'];
const SKIN_SWATCHES = ['#f6d4b6', '#e5b68f', '#c98f66', '#8c5a3c', '#5b3928'];

const EMOTE_OPTIONS: Array<{
  id: EmoteId;
  label: string;
  glyph: string;
  bubble: string;
  quickChat?: string;
  autoPing?: boolean;
  requiresUnlock?: boolean;
}> = [
  { id: 'wave', label: 'Wave', glyph: '👋', bubble: '👋 Wave!' },
  { id: 'clap', label: 'Clap', glyph: '👏', bubble: '👏 Bravo!' },
  { id: 'cheer', label: 'Cheer', glyph: '✨', bubble: '✨ Woo!' },
  { id: 'think', label: 'Think', glyph: '🤔', bubble: '🤔 Hmm...' },
  { id: 'sit', label: 'Sit', glyph: '🧘', bubble: '🧘 Resting' },
  { id: 'follow', label: 'Follow Me', glyph: '🧭', bubble: '🧭 Follow Me!', quickChat: 'Follow me!' },
  {
    id: 'clue',
    label: 'Clue Here!',
    glyph: '🔍',
    bubble: '🔍 Clue Here!',
    quickChat: 'Clue here! Check my beacon!',
    autoPing: true,
  },
  { id: 'dance', label: 'Dance', glyph: '🎵', bubble: '🎵 Dancing!' },
  { id: 'spin', label: 'Twirl', glyph: '🌀', bubble: '🌀 Twirl!' },
  { id: 'levitate', label: 'Levitate', glyph: '🌟', bubble: '🌟 Levitating', requiresUnlock: true },
];

export function HudOverlay({
  progression,
  roomId,
  transportMode,
  hasJoinedRoom,
  remotePeers,
  pings,
  chatMessages,
  chatMuted,
  onToggleChatMute,
  onSendChat,
  onDropPing,
  onJoinRoom,
  onUpdateCustomization,
  onSelectCapeStyle,
  onSelectPet,
  onPurchaseItem,
  onEquipItem,
  onDeploySocial,
  onToggleMagnifyingRelic,
  onSandboxPurchaseDiamonds,
  onSolveAstrolabe,
  onCompleteTriviaTier,
  activeNpcId,
  aiCompanionActive,
  onToggleAiCompanion,
  coopStatus,
  activeEmote,
  onTriggerEmote,
  nearestInteractable,
  nearestGrapple,
  onTapInteract,
  activeModal,
  onOpenModal,
  toast,
  timeOfDay,
  onTimeOfDayChange,
  telemetryRef,
}: HudOverlayProps) {
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [emoteWheelOpen, setEmoteWheelOpen] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(pointer: coarse)');
    const update = () => setIsTouchDevice(query.matches || navigator.maxTouchPoints > 0);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyG' && activeModal === 'none') {
        setEmoteWheelOpen((prev) => !prev);
      } else if (e.code === 'KeyQ' && activeModal === 'none') {
        onOpenModal('notice');
      } else if (e.code === 'KeyB' && activeModal === 'none') {
        onDropPing('Beacon Here!');
      } else if (e.code === 'Escape') {
        setEmoteWheelOpen(false);
        if (hasJoinedRoom) onOpenModal('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, hasJoinedRoom, onOpenModal, onDropPing]);

  const xpPercent = Math.min(100, Math.round((progression.xp / XP_PER_LEVEL) * 100));
  const hasMagnifying = progression.unlockedUpgrades.includes('magnifying-relic');
  const hasCampfire = progression.unlockedSocial.includes('campfire');
  const hasBench = progression.unlockedSocial.includes('portable-bench');
  const hasGlider = progression.unlockedUpgrades.includes('glider-wings');
  const onlineCount = remotePeers.length + 1;

  const shopInitialTab: ShopTabId = activeModal === 'outfitter' ? 'upgrades' : 'cosmetics';

  return (
    <div className="hud-root">
      {/* ================== TOP BAR ================== */}
      <header className="hud-top-bar">
        {/* Top-Left: Player Profile, Room Pill, Level/XP Bar, Diamonds & Coins */}
        <section className="glass-card player-card hud-interactive">
          <div className="player-card-row">
            <div
              className="player-avatar-badge"
              style={{ background: progression.customization.capeColor }}
            >
              <span>Lv.{progression.level}</span>
            </div>
            <div className="player-meta">
              <div className="player-name-row">
                <strong className="player-name">{progression.playerName}</strong>
                <button
                  type="button"
                  className="room-chip"
                  title="Switch Room / Shard"
                  onClick={() => onOpenModal('join')}
                >
                  🌐 {roomId} · {onlineCount}
                </button>
              </div>
              <div className="xp-bar-track" title={`${progression.xp} / ${XP_PER_LEVEL} XP`}>
                <div className="xp-bar-fill" style={{ width: `${xpPercent}%` }} />
              </div>
            </div>
          </div>

          <div className="currency-row">
            <button
              type="button"
              className="currency-pill diamond clickable"
              title="Diamonds (Click to open Shop)"
              onClick={() => onOpenModal('shop')}
            >
              <span className="gem-icon">◆</span> {progression.wallet.diamonds}
            </button>
            <span className="currency-pill coin" title="Sun Coins">
              <span className="coin-icon">●</span> {progression.wallet.sunCoins}
            </span>
            <span className="mystery-chip">{progression.badges.length} Badges</span>
          </div>
        </section>

        {/* Top-Center: Compass Ribbon & Minimap Radar (with peers & pings!) */}
        <CompassMinimap telemetryRef={telemetryRef} remotePeers={remotePeers} pings={pings} />

        {/* Top-Right: Quests, Emotes, Avatar, Shop + Ping Beacon & Ability Toggles */}
        <section className="hud-right-tools hud-interactive">
          <div className="tool-btn-row">
            <button
              type="button"
              className={`glass-btn ${activeModal === 'notice' ? 'active' : ''}`}
              onClick={() => onOpenModal(activeModal === 'notice' ? 'none' : 'notice')}
              title="Quests & Lore Badges (Q)"
            >
              Quests
            </button>
            <button
              type="button"
              className={`glass-btn ${emoteWheelOpen ? 'active' : ''}`}
              onClick={() => setEmoteWheelOpen((v) => !v)}
              title="Toggle Emote & Quick-Chat Wheel (G)"
            >
              Emotes
            </button>
            <button
              type="button"
              className={`glass-btn ${activeModal === 'avatar' ? 'active' : ''}`}
              onClick={() => onOpenModal(activeModal === 'avatar' ? 'none' : 'avatar')}
            >
              Avatar
            </button>
            <button
              type="button"
              className={`glass-btn ${activeModal === 'shop' || activeModal === 'outfitter' ? 'active' : ''}`}
              onClick={() =>
                onOpenModal(activeModal === 'shop' || activeModal === 'outfitter' ? 'none' : 'shop')
              }
            >
              Shop
            </button>
          </div>

          <div className="tool-sub-row">
            <button
              type="button"
              className="glass-btn compact ping-btn"
              onClick={() => onDropPing('Clue / Meet Here!')}
              title="Drop a glowing light beacon for friends (B)"
            >
              ✦ Ping
            </button>
            <button
              type="button"
              className={`glass-btn compact ${aiCompanionActive ? 'active' : ''}`}
              onClick={onToggleAiCompanion}
              title="Toggle Pip the AI Companion for solo Co-op Pressure Plates"
            >
              {aiCompanionActive ? '✦ Pip On' : '+ Pip AI'}
            </button>
            {hasMagnifying && (
              <button
                type="button"
                className={`glass-btn compact ${progression.magnifyingRelicActive ? 'active' : ''}`}
                onClick={onToggleMagnifyingRelic}
                title="Toggle Magnifying Relic Clue Beacons"
              >
                🔍 {progression.magnifyingRelicActive ? 'On' : 'Off'}
              </button>
            )}
            {hasCampfire && (
              <button
                type="button"
                className="glass-btn compact"
                onClick={() => onDeploySocial('campfire')}
                title="Place Cozy Campfire here"
              >
                🔥 Fire
              </button>
            )}
            {hasBench && (
              <button
                type="button"
                className="glass-btn compact"
                onClick={() => onDeploySocial('portable-bench')}
                title="Place Portable Bench here"
              >
                🪑 Bench
              </button>
            )}
            <label className="glass-pill sky-slider-pill">
              <span>Sky</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.005}
                value={timeOfDay}
                onChange={(e) => onTimeOfDayChange(Number(e.target.value))}
              />
            </label>
          </div>
        </section>
      </header>

      {/* ================== CO-OP PLATE SYNC INDICATOR ================== */}
      {!progression.quests.twinPlatesSolved && (coopStatus.alpha || coopStatus.beta) && (
        <aside className="glass-pill coop-sync-pill" role="status">
          <span>
            Twin Plates: {coopStatus.alpha ? '◆ α Active' : '◇ α'} ·{' '}
            {coopStatus.beta ? '◆ β Active' : '◇ β'}
          </span>
          {coopStatus.alpha && coopStatus.beta ? (
            <strong>Synchronizing {Math.round(coopStatus.progress * 100)}%</strong>
          ) : (
            <span className="coop-hint">Stand together with a friend or Pip AI!</span>
          )}
        </aside>
      )}

      {/* ================== DISCOVERY / REWARD TOAST ================== */}
      {toast && (
        <aside key={toast.id} className="glass-card toast-banner" role="status">
          <div className="toast-title">{toast.title}</div>
          <p className="toast-body">{toast.body}</p>
          {toast.rewardLine && <div className="toast-rewards">{toast.rewardLine}</div>}
        </aside>
      )}

      {/* ================== EMOTE & QUICK-CHAT WHEEL ================== */}
      {emoteWheelOpen && activeModal === 'none' && (
        <div
          className="emote-wheel-backdrop hud-interactive"
          onClick={() => setEmoteWheelOpen(false)}
        >
          <div className="glass-card emote-wheel wide" onClick={(e) => e.stopPropagation()}>
            <div className="emote-wheel-title">Emotes &amp; Quick-Chat</div>
            <div className="emote-wheel-grid social">
              {EMOTE_OPTIONS.map((em) => {
                const unlocked =
                  !em.requiresUnlock || progression.unlockedEmotes.includes(em.id);
                return (
                  <button
                    key={em.id}
                    type="button"
                    disabled={!unlocked}
                    className={`emote-btn ${activeEmote === em.id ? 'active' : ''} ${!unlocked ? 'locked' : ''}`}
                    onClick={() => {
                      onTriggerEmote(em.id, em.bubble, em.quickChat, em.autoPing);
                      setEmoteWheelOpen(false);
                    }}
                  >
                    <span className="emote-glyph">{em.glyph}</span>
                    <span>
                      {em.label} {!unlocked ? '🔒' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================== MODALS ================== */}
      {activeModal === 'join' && (
        <JoinRoomModal
          initialName={progression.playerName}
          initialRoom={roomId}
          customization={progression.customization}
          transportMode={transportMode}
          isFirstLaunch={!hasJoinedRoom}
          onPreviewCustomization={onUpdateCustomization}
          onJoinRoom={onJoinRoom}
          onClose={hasJoinedRoom ? () => onOpenModal('none') : undefined}
        />
      )}

      {activeModal === 'notice' && (
        <QuestJournalModal
          questProgress={progression.quests}
          badges={progression.badges}
          aiCompanionActive={aiCompanionActive}
          onToggleAiCompanion={onToggleAiCompanion}
          onOpenTrivia={() => onOpenModal('trivia')}
          onClose={() => onOpenModal('none')}
        />
      )}

      {activeModal === 'astrolabe' && (
        <AstrolabePuzzleModal
          questProgress={progression.quests}
          onSolveAstrolabe={onSolveAstrolabe}
          onClose={() => onOpenModal('none')}
        />
      )}

      {activeModal === 'trivia' && (
        <KeepersTrialModal
          npcId={activeNpcId}
          completedTiers={progression.quests.completedTriviaTiers}
          onCompleteTier={onCompleteTriviaTier}
          onClose={() => onOpenModal('none')}
        />
      )}

      {(activeModal === 'shop' || activeModal === 'outfitter') && (
        <ShopModal
          initialTab={shopInitialTab}
          progression={progression}
          onPurchaseItem={onPurchaseItem}
          onEquipItem={onEquipItem}
          onDeploySocial={onDeploySocial}
          onToggleMagnifyingRelic={onToggleMagnifyingRelic}
          onSandboxPurchaseDiamonds={onSandboxPurchaseDiamonds}
          onClose={() => onOpenModal('none')}
        />
      )}

      {activeModal === 'avatar' && (
        <div className="modal-backdrop hud-interactive" onClick={() => onOpenModal('none')}>
          <div className="glass-card modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="modal-kicker">Avatar Upgrade Kiosk</span>
                <h2>Customize Traveler</h2>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => onOpenModal('none')}
                aria-label="Close"
              >
                ✕
              </button>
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
                    className={`chip-btn ${(progression.customization.modelStyle ?? 'stylized') === opt.id ? 'selected' : ''}`}
                    onClick={() => onUpdateCustomization({ modelStyle: opt.id })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="custom-group">
              <label>Tunic Color</label>
              <div className="swatch-row">
                {OUTFIT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`swatch-btn ${progression.customization.outfitColor === hex ? 'selected' : ''}`}
                    style={{ background: hex }}
                    onClick={() => onUpdateCustomization({ outfitColor: hex })}
                  />
                ))}
              </div>
            </div>

            <div className="custom-group">
              <label>Cape &amp; Scarf Color</label>
              <div className="swatch-row">
                {CAPE_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`swatch-btn ${progression.customization.capeColor === hex ? 'selected' : ''}`}
                    style={{ background: hex }}
                    onClick={() => onUpdateCustomization({ capeColor: hex })}
                  />
                ))}
              </div>
            </div>

            <div className="custom-group">
              <label>Skin Tone</label>
              <div className="swatch-row">
                {SKIN_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`swatch-btn ${progression.customization.skinTone === hex ? 'selected' : ''}`}
                    style={{ background: hex }}
                    onClick={() => onUpdateCustomization({ skinTone: hex })}
                  />
                ))}
              </div>
            </div>

            <div className="custom-group">
              <label>Headwear</label>
              <div className="chip-row">
                {(['none', 'explorer', 'sunhat', 'wizard', 'crown'] as HatId[]).map((hatId) => {
                  const unlocked = progression.unlockedHats.includes(hatId);
                  return (
                    <button
                      key={hatId}
                      type="button"
                      disabled={!unlocked}
                      className={`chip-btn ${progression.customization.hat === hatId ? 'selected' : ''} ${!unlocked ? 'locked' : ''}`}
                      onClick={() => onUpdateCustomization({ hat: hatId })}
                    >
                      {hatId === 'none' ? 'None' : hatId} {!unlocked ? '🔒' : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="custom-group">
              <label>Cape Trim Style</label>
              <div className="chip-row">
                {(['classic', 'emerald', 'celestial'] as CapeStyleId[]).map((style) => {
                  const unlocked = progression.unlockedCapes.includes(style);
                  return (
                    <button
                      key={style}
                      type="button"
                      disabled={!unlocked}
                      className={`chip-btn ${progression.equippedCapeStyle === style ? 'selected' : ''} ${!unlocked ? 'locked' : ''}`}
                      onClick={() => onSelectCapeStyle(style)}
                    >
                      {style} {!unlocked ? '🔒' : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="custom-group">
              <label>Aura Trail</label>
              <div className="chip-row">
                {(['none', 'stardust', 'petals', 'aqua'] as TrailId[]).map((trailId) => {
                  const unlocked = progression.unlockedTrails.includes(trailId);
                  return (
                    <button
                      key={trailId}
                      type="button"
                      disabled={!unlocked}
                      className={`chip-btn ${progression.customization.trail === trailId ? 'selected' : ''} ${!unlocked ? 'locked' : ''}`}
                      onClick={() => onUpdateCustomization({ trail: trailId })}
                    >
                      {trailId === 'none' ? 'None' : trailId} {!unlocked ? '🔒' : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="custom-group">
              <label>Following Pet</label>
              <div className="chip-row">
                {(['none', 'pet-lumi-fox', 'pet-star-wisp'] as PetId[]).map((petId) => {
                  const unlocked =
                    petId === 'none' || progression.unlockedSocial.includes(petId);
                  const label =
                    petId === 'none'
                      ? 'None'
                      : petId === 'pet-lumi-fox'
                        ? 'Lumi Fox'
                        : 'Starlight Wisp';
                  return (
                    <button
                      key={petId}
                      type="button"
                      disabled={!unlocked}
                      className={`chip-btn ${progression.equippedPet === petId ? 'selected' : ''} ${!unlocked ? 'locked' : ''}`}
                      onClick={() => onSelectPet(petId)}
                    >
                      {label} {!unlocked ? '🔒' : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="modal-footer-row">
              <button type="button" className="primary-cta-btn" onClick={() => onOpenModal('shop')}>
                Unlock More in Diamond Shop →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================== MODERATED CHAT BOX ================== */}
      {hasJoinedRoom && activeModal === 'none' && (
        <ChatPanel
          roomId={roomId}
          onlineCount={onlineCount}
          messages={chatMessages}
          muted={chatMuted}
          onToggleMute={onToggleChatMute}
          onSendMessage={onSendChat}
          onQuickCluePing={() => onDropPing('Clue Here!')}
        />
      )}

      {/* ================== BOTTOM PROMPTS & CONTROLS ================== */}
      <footer className="hud-bottom-area">
        <div className="prompt-stack">
          {nearestGrapple && activeModal === 'none' && (
            <button
              type="button"
              className="glass-pill interact-prompt grapple hud-interactive"
              onClick={() => playerInput.triggerGrappleTap()}
            >
              <kbd>F</kbd>
              <span>
                <strong>Grapple</strong> · {nearestGrapple.label}
              </span>
            </button>
          )}

          {nearestInteractable && activeModal === 'none' && (
            <button
              type="button"
              className="glass-pill interact-prompt hud-interactive"
              onClick={() => {
                playerInput.triggerInteractTap();
                onTapInteract();
              }}
            >
              <kbd>E</kbd>
              <span>
                <strong>{nearestInteractable.actionVerb}</strong> · {nearestInteractable.label}
              </span>
              <span className="tap-hint">Tap</span>
            </button>
          )}
        </div>

        {!isTouchDevice && hasJoinedRoom && (
          <div className="hud-controls-hint">
            <span><kbd>WASD</kbd> Move</span>
            <span><kbd>Shift</kbd> Run</span>
            <span><kbd>Space</kbd> {hasGlider ? 'Jump / Glide' : 'Jump'}</span>
            <span><kbd>E</kbd> Interact</span>
            <span><kbd>B</kbd> Ping</span>
            <span><kbd>G</kbd> Emotes</span>
            <span><kbd>Q</kbd> Quests</span>
          </div>
        )}
      </footer>

      {isTouchDevice && hasJoinedRoom && activeModal === 'none' && <TouchControls />}
    </div>
  );
}
