import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import {
  LANDMARKS,
  OpenWorld,
  buildWorldInteractables,
  sampleWalkableHeight,
  type DeployedSocialItem,
  type GrappleAnchor,
  type WorldInteractable,
} from './world';
import {
  PlayerController,
  playerInput,
  type AvatarCustomization,
  type EmoteId,
  type HatId,
  type PlayerTelemetry,
  type TrailId,
} from './player';
import {
  applyProgressionRewards,
  defaultEconomyService,
  defaultPaymentAdapter,
  type CapeStyleId,
  type DiamondBundle,
  type PetId,
  type PlayerProgressionSnapshot,
  type ShopCatalogItem,
  type SocialCollectibleId,
  type UpgradeId,
} from './economy';
import {
  createMultiplayerClient,
  resolveMultiplayerMode,
  type ChatMessage,
  type MultiplayerClient,
  type PingBeacon,
  type RemotePlayerSnapshot,
} from './multiplayer';
import { QUEST_DATA, type TriviaTierDef } from './mysteries';
import { HudOverlay, type ActiveModal, type ToastNotice } from './ui';

const PING_LIFETIME_MS = 14000;

export function App() {
  const [timeOfDay, setTimeOfDay] = useState(0.41);
  const [progression, setProgression] = useState<PlayerProgressionSnapshot>(() =>
    defaultEconomyService.load(),
  );
  const [roomId, setRoomId] = useState('Plaza-1');
  const [hasJoinedRoom, setHasJoinedRoom] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>('join');
  const [activeNpcId, setActiveNpcId] = useState<string>('npc-keeper-lyra');

  // Unique per-tab session ID so two browser tabs sharing localStorage appear as 2 distinct players!
  const sessionPeerIdRef = useRef(
    `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
  );
  const transportMode = useMemo(() => resolveMultiplayerMode(), []);
  const mpClientRef = useRef<MultiplayerClient | null>(null);

  const [remotePeers, setRemotePeers] = useState<RemotePlayerSnapshot[]>([]);
  const remotePeersRef = useRef<RemotePlayerSnapshot[]>([]);
  const [pings, setPings] = useState<PingBeacon[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatMuted, setChatMuted] = useState(false);

  const [activeEmote, setActiveEmote] = useState<EmoteId>('none');
  const activeEmoteRef = useRef<EmoteId>('none');
  activeEmoteRef.current = activeEmote;

  const [nearestInteractable, setNearestInteractable] = useState<WorldInteractable | null>(null);
  const [nearestGrapple, setNearestGrapple] = useState<GrappleAnchor | null>(null);
  const [aiCompanionActive, setAiCompanionActive] = useState(false);
  const [coopStatus, setCoopStatus] = useState({ alpha: false, beta: false, progress: 0 });
  const [deployedSocial, setDeployedSocial] = useState<DeployedSocialItem[]>([]);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const progressionRef = useRef(progression);
  progressionRef.current = progression;

  const telemetryRef = useRef<PlayerTelemetry>({
    x: 0,
    y: LANDMARKS.nexusPlaza.y,
    z: 11.2,
    yaw: 0,
    cameraYaw: 0,
    speed: 0,
    grounded: true,
  });

  // Persist progression via abstracted EconomyService
  useEffect(() => {
    defaultEconomyService.save(progression);
  }, [progression]);

  const interactables = useMemo(
    () => buildWorldInteractables(progression.quests.astrolabeActivated),
    [progression.quests.astrolabeActivated],
  );

  const cappedDpr = useMemo(
    () => (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1),
    [],
  );

  useEffect(() => {
    return playerInput.attach();
  }, []);

  // Automatically expire temporary light beacon pings
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setPings((prev) => {
        const next = prev.filter((p) => p.expiresAt > now);
        return next.length === prev.length ? prev : next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Cleanly disconnect multiplayer client on unmount
  useEffect(() => {
    return () => {
      mpClientRef.current?.disconnect();
    };
  }, []);

  const showToast = useCallback((title: string, body: string, rewardLine?: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), title, body, rewardLine });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4800);
  }, []);

  const appendSystemChat = useCallback((text: string) => {
    setChatMessages((prev) => [
      ...prev.slice(-49),
      {
        id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        senderId: 'system',
        senderName: 'System',
        text,
        isSystem: true,
        timestamp: Date.now(),
      },
    ]);
  }, []);

  const buildLocalSnapshot = useCallback(
    (override?: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      grounded: boolean;
      gliding: boolean;
    }): RemotePlayerSnapshot => {
      const p = progressionRef.current;
      const t = telemetryRef.current;
      return {
        id: sessionPeerIdRef.current,
        displayName: p.playerName,
        level: p.level,
        x: override?.x ?? t.x,
        y: override?.y ?? t.y,
        z: override?.z ?? t.z,
        yaw: override?.yaw ?? t.yaw,
        speed: override?.speed ?? t.speed,
        grounded: override?.grounded ?? t.grounded,
        gliding: override?.gliding ?? false,
        emote: activeEmoteRef.current,
        customization: p.customization,
        capeStyle: p.equippedCapeStyle,
        hasSprintBoots: p.unlockedUpgrades.includes('sprint-boots'),
        equippedPet: p.equippedPet,
        lastSeenAt: Date.now(),
      };
    },
    [],
  );

  const awardTwinPlatesLocally = useCallback(
    (triggeredBy?: string) => {
      const twin = QUEST_DATA.quests.twinPlates;
      setProgression((prev) => {
        if (prev.quests.twinPlatesSolved) return prev;
        const rewarded = applyProgressionRewards(
          prev,
          twin.rewards.coins,
          twin.rewards.diamonds,
          twin.rewards.xp,
          twin.badge,
        );
        return {
          ...rewarded,
          quests: { ...rewarded.quests, twinPlatesSolved: true },
        };
      });
      showToast(
        `Co-op Sanctum Gate Unlocked · ${twin.badge.icon} ${twin.badge.title}`,
        triggeredBy
          ? `${triggeredBy} synchronized the Twin Pressure Plates! The glowing Sanctum Gate is now open for everyone in ${roomId}.`
          : twin.lore,
        `+${twin.rewards.diamonds} Diamonds · +${twin.rewards.coins} Coins · +${twin.rewards.xp} XP`,
      );
      appendSystemChat(`✦ Twin Pressure Plates synchronized! The Grove Sanctum Gate is now open.`);
    },
    [roomId, showToast, appendSystemChat],
  );

  const handleTwinPlatesSolved = useCallback(() => {
    awardTwinPlatesLocally();
    mpClientRef.current?.sendCoopTrigger({
      type: 'twin-plates-solved',
      triggeredBy: progressionRef.current.playerName,
      timestamp: Date.now(),
    });
  }, [awardTwinPlatesLocally]);

  const handleJoinRoom = useCallback(
    async (displayName: string, nextRoomId: string) => {
      setProgression((prev) => ({ ...prev, playerName: displayName }));
      progressionRef.current = { ...progressionRef.current, playerName: displayName };
      setRoomId(nextRoomId);
      setHasJoinedRoom(true);
      setActiveModal('none');

      // Disconnect prior room cleanly
      mpClientRef.current?.disconnect();

      const client = createMultiplayerClient(transportMode);
      mpClientRef.current = client;

      client.onPeersChange((peers) => {
        remotePeersRef.current = peers;
        setRemotePeers(peers);
      });

      client.onChat((msg) => {
        setChatMessages((prev) => [...prev.slice(-49), msg]);
      });

      client.onPing((ping) => {
        setPings((prev) => [...prev.filter((p) => p.id !== ping.id), ping]);
        appendSystemChat(`✦ ${ping.senderName} dropped a beacon: "${ping.label}"`);
      });

      client.onCoopTrigger((ev) => {
        if (ev.type === 'twin-plates-solved') {
          awardTwinPlatesLocally(ev.triggeredBy);
        }
      });

      client.onSocialDeploy((ev) => {
        setDeployedSocial((prev) => [
          ...prev.filter((item) => item.id !== ev.id).slice(-7),
          { id: ev.id, kind: ev.kind, x: ev.x, y: ev.y, z: ev.z, yaw: ev.yaw },
        ]);
      });

      await client.connect(nextRoomId, buildLocalSnapshot());
      appendSystemChat(
        `Joined ${nextRoomId} (${client.mode === 'supabase' ? 'Supabase Realtime' : 'Local Multi-Tab Broadcast'}).`,
      );
      showToast(
        `Welcome to ${nextRoomId}, ${displayName}!`,
        client.mode === 'supabase'
          ? 'Connected via Supabase Realtime Presence & Broadcast.'
          : 'Open a second browser tab in the same room to test live multiplayer sync!',
      );
    },
    [transportMode, buildLocalSnapshot, awardTwinPlatesLocally, appendSystemChat, showToast],
  );

  const handleNetworkTick = useCallback(
    (tick: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      grounded: boolean;
      gliding: boolean;
    }) => {
      if (!mpClientRef.current || mpClientRef.current.status !== 'connected') return;
      mpClientRef.current.sendState(buildLocalSnapshot(tick));
    },
    [buildLocalSnapshot],
  );

  const handleSendChat = useCallback((cleanText: string, isQuickChat = false) => {
    const msg: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: sessionPeerIdRef.current,
      senderName: progressionRef.current.playerName,
      text: cleanText,
      isQuickChat,
      timestamp: Date.now(),
    };
    setChatMessages((prev) => [...prev.slice(-49), msg]);
    mpClientRef.current?.sendChat(msg);
  }, []);

  const handleDropPing = useCallback(
    (label = 'Beacon Here!') => {
      const t = telemetryRef.current;
      const now = Date.now();
      const ping: PingBeacon = {
        id: `ping_${now}_${Math.random().toString(36).slice(2, 6)}`,
        senderId: sessionPeerIdRef.current,
        senderName: progressionRef.current.playerName,
        x: t.x,
        y: t.y,
        z: t.z,
        label,
        color: progressionRef.current.customization.capeColor,
        createdAt: now,
        expiresAt: now + PING_LIFETIME_MS,
      };
      setPings((prev) => [...prev.slice(-5), ping]);
      mpClientRef.current?.sendPing(ping);
      showToast('Light Beacon Dropped!', `"${label}" is visible to everyone in ${roomId} for 14s.`);
    },
    [roomId, showToast],
  );

  const handleTriggerEmote = useCallback(
    (emote: EmoteId, bubbleText: string, quickChatText?: string, autoPing?: boolean) => {
      setActiveEmote(emote);
      mpClientRef.current?.sendEmote(emote, bubbleText);
      if (quickChatText) {
        handleSendChat(quickChatText, true);
      }
      if (autoPing) {
        handleDropPing('Clue Here!');
      }
    },
    [handleSendChat, handleDropPing],
  );

  const handleUpdateCustomization = useCallback((patch: Partial<AvatarCustomization>) => {
    setProgression((prev) => ({
      ...prev,
      customization: { ...prev.customization, ...patch },
    }));
  }, []);

  const handleSelectCapeStyle = useCallback((style: CapeStyleId) => {
    setProgression((prev) => ({ ...prev, equippedCapeStyle: style }));
  }, []);

  const handleSelectPet = useCallback((pet: PetId) => {
    setProgression((prev) => ({ ...prev, equippedPet: pet }));
  }, []);

  const handleToggleMagnifyingRelic = useCallback(() => {
    setProgression((prev) => ({
      ...prev,
      magnifyingRelicActive: !prev.magnifyingRelicActive,
    }));
  }, []);

  const handleEquipItem = useCallback(
    (item: ShopCatalogItem) => {
      setProgression((prev) => {
        if (item.subType === 'hat') {
          return { ...prev, customization: { ...prev.customization, hat: item.value as HatId } };
        }
        if (item.subType === 'trail') {
          return { ...prev, customization: { ...prev.customization, trail: item.value as TrailId } };
        }
        if (item.subType === 'cape') {
          return { ...prev, equippedCapeStyle: item.value as CapeStyleId };
        }
        if (item.subType === 'pet') {
          return { ...prev, equippedPet: item.value as PetId };
        }
        return prev;
      });
      showToast('Equipped!', `${item.name} is now active on your traveler.`);
    },
    [showToast],
  );

  const handlePurchaseItem = useCallback(
    (item: ShopCatalogItem) => {
      let succeeded = false;
      setProgression((prev) => {
        if (prev.wallet.diamonds < item.diamondCost || prev.wallet.sunCoins < item.coinCost) {
          return prev;
        }
        succeeded = true;
        const next: PlayerProgressionSnapshot = {
          ...prev,
          wallet: {
            diamonds: prev.wallet.diamonds - item.diamondCost,
            sunCoins: prev.wallet.sunCoins - item.coinCost,
          },
          customization: { ...prev.customization },
        };

        if (item.subType === 'hat') {
          const val = item.value as HatId;
          if (!next.unlockedHats.includes(val)) next.unlockedHats = [...next.unlockedHats, val];
          next.customization.hat = val;
        } else if (item.subType === 'cape') {
          const val = item.value as CapeStyleId;
          if (!next.unlockedCapes.includes(val)) next.unlockedCapes = [...next.unlockedCapes, val];
          next.equippedCapeStyle = val;
        } else if (item.subType === 'trail') {
          const val = item.value as TrailId;
          if (!next.unlockedTrails.includes(val)) next.unlockedTrails = [...next.unlockedTrails, val];
          next.customization.trail = val;
        } else if (item.subType === 'emote') {
          const val = item.value as EmoteId;
          if (!next.unlockedEmotes.includes(val)) next.unlockedEmotes = [...next.unlockedEmotes, val];
        } else if (item.subType === 'upgrade') {
          const val = item.value as UpgradeId;
          if (!next.unlockedUpgrades.includes(val)) {
            next.unlockedUpgrades = [...next.unlockedUpgrades, val];
          }
          if (val === 'magnifying-relic') next.magnifyingRelicActive = true;
        } else if (item.subType === 'deployable' || item.subType === 'pet') {
          const val = item.value as SocialCollectibleId;
          if (!next.unlockedSocial.includes(val)) next.unlockedSocial = [...next.unlockedSocial, val];
          if (item.subType === 'pet') next.equippedPet = val as PetId;
        }

        return next;
      });

      if (succeeded) {
        showToast('Unlocked & Equipped!', `${item.name} has been added to your collection.`);
      }
    },
    [showToast],
  );

  const handleDeploySocial = useCallback(
    (kind: 'campfire' | 'portable-bench') => {
      const t = telemetryRef.current;
      const px = t.x - Math.sin(t.yaw) * 2.1;
      const pz = t.z - Math.cos(t.yaw) * 2.1;
      const py = sampleWalkableHeight(px, pz).y;
      const deployed: DeployedSocialItem = {
        id: `${kind}_${Date.now()}`,
        kind,
        x: px,
        y: py,
        z: pz,
        yaw: t.yaw,
      };
      setDeployedSocial((prev) => [...prev.slice(-7), deployed]);
      mpClientRef.current?.sendSocialDeploy({
        ...deployed,
        ownerName: progressionRef.current.playerName,
      });
      showToast(
        kind === 'campfire' ? 'Cozy Campfire Lit!' : 'Portable Bench Placed!',
        'Synced for everyone in the room to gather around.',
      );
    },
    [showToast],
  );

  const handleSandboxPurchaseDiamonds = useCallback(
    async (bundle: DiamondBundle) => {
      const res = await defaultPaymentAdapter.purchaseBundle(bundle.id, progression.playerId);
      if (res.success) {
        setProgression((prev) => ({
          ...prev,
          wallet: {
            ...prev.wallet,
            diamonds: prev.wallet.diamonds + res.creditedDiamonds,
          },
        }));
        showToast('Sandbox Purchase Verified', res.message, `+${res.creditedDiamonds} Diamonds`);
      }
    },
    [progression.playerId, showToast],
  );

  const handleSolveAstrolabe = useCallback(() => {
    const astrolabe = QUEST_DATA.quests.brokenAstrolabe;
    setProgression((prev) => {
      if (prev.quests.astrolabeActivated) return prev;
      const rewarded = applyProgressionRewards(
        prev,
        astrolabe.puzzle.rewards.coins,
        astrolabe.puzzle.rewards.diamonds,
        astrolabe.puzzle.rewards.xp,
      );
      return {
        ...rewarded,
        quests: { ...rewarded.quests, astrolabeActivated: true },
      };
    });
    showToast(
      'Astrolabe Aligned!',
      'The celestial rings lock into resonance — a Hidden Chest has unsealed beside the dais!',
      `+${astrolabe.puzzle.rewards.diamonds} Diamonds · +${astrolabe.puzzle.rewards.coins} Coins · +${astrolabe.puzzle.rewards.xp} XP`,
    );
  }, [showToast]);

  const handleCompleteTriviaTier = useCallback(
    (tier: TriviaTierDef) => {
      setProgression((prev) => {
        const alreadyDone = prev.quests.completedTriviaTiers.includes(tier.id);
        const nextTiers = alreadyDone
          ? prev.quests.completedTriviaTiers
          : [...prev.quests.completedTriviaTiers, tier.id];
        const allTiersDone = nextTiers.length >= QUEST_DATA.quests.keepersTrial.tiers.length;
        const finalBadge = allTiersDone
          ? QUEST_DATA.quests.keepersTrial.tiers.find((t) => t.badge)?.badge
          : undefined;

        const coins = alreadyDone ? 10 : tier.rewards.coins;
        const diamonds = alreadyDone ? 2 : tier.rewards.diamonds;
        const xp = alreadyDone ? 20 : tier.rewards.xp;

        const rewarded = applyProgressionRewards(prev, coins, diamonds, xp, finalBadge);
        return {
          ...rewarded,
          quests: { ...rewarded.quests, completedTriviaTiers: nextTiers },
        };
      });

      const alreadyDone = progression.quests.completedTriviaTiers.includes(tier.id);
      showToast(
        `${tier.title} Complete!`,
        alreadyDone
          ? 'Great practice! You earned bonus review rewards.'
          : 'You mastered this scholar trial and unlocked milestone rewards!',
        alreadyDone
          ? '+2 Diamonds · +10 Coins · +20 XP'
          : `+${tier.rewards.diamonds} Diamonds · +${tier.rewards.coins} Coins · +${tier.rewards.xp} XP`,
      );
    },
    [progression.quests.completedTriviaTiers, showToast],
  );

  const handleToggleAiCompanion = useCallback(() => {
    setAiCompanionActive((prev) => {
      const next = !prev;
      showToast(
        next ? 'Pip the Lantern Guide Summoned!' : 'Pip Dismissed',
        next
          ? 'Pip will follow you and step onto the second Grove pressure plate for solo Co-op testing.'
          : 'Pip returns to the lantern sanctuary.',
      );
      return next;
    });
  }, [showToast]);

  const handleTriggerInteract = useCallback(
    (item: WorldInteractable) => {
      if (item.kind === 'notice') {
        setActiveModal('notice');
        return;
      }
      if (item.kind === 'avatar') {
        setActiveModal('avatar');
        return;
      }
      if (item.kind === 'shop') {
        setActiveModal('shop');
        return;
      }
      if (item.kind === 'outfitter') {
        setActiveModal('outfitter');
        return;
      }
      if (item.kind === 'npc-scholar') {
        setActiveNpcId(item.npcId ?? 'npc-keeper-lyra');
        setActiveModal('trivia');
        return;
      }
      if (item.kind === 'astrolabe') {
        setActiveModal('astrolabe');
        return;
      }
      if (item.kind === 'coop-relic') {
        if (progression.quests.twinPlatesSolved) {
          showToast(
            'Twin-Seal Sanctum Relic',
            'The synchronized Sanctum Gate glows warmly — you already earned the Harmonic Twin badge!',
          );
        } else if (remotePeersRef.current.length === 0 && !aiCompanionActive) {
          handleToggleAiCompanion();
        } else {
          showToast(
            'Twin Pressure Plates Active',
            'Stand on Plate α while a friend (or Pip AI) stands on Plate β to open the glowing Sanctum Gate!',
          );
        }
        return;
      }

      if (item.kind === 'astrolabe-clue') {
        const already = progression.quests.astrolabeClueIds.includes(item.id);
        if (!already) {
          setProgression((prev) => {
            const rewarded = applyProgressionRewards(
              prev,
              item.rewardCoins ?? 20,
              item.rewardDiamonds ?? 4,
              item.rewardXp ?? 35,
            );
            return {
              ...rewarded,
              quests: {
                ...rewarded.quests,
                astrolabeClueIds: [...rewarded.quests.astrolabeClueIds, item.id],
              },
            };
          });
        }
        showToast(
          item.label,
          item.loreText ?? 'An astronomical symbol shimmers on the stone.',
          already
            ? 'Clue recorded in Astrolabe Notebook'
            : `+${item.rewardDiamonds ?? 4} Diamonds · +${item.rewardCoins ?? 20} Coins · +${item.rewardXp ?? 35} XP`,
        );
        return;
      }

      if (item.kind === 'astrolabe-chest') {
        const chest = QUEST_DATA.quests.brokenAstrolabe.hiddenChest;
        if (progression.quests.astrolabeChestOpened) {
          showToast(chest.title, 'You already claimed the Star-Reader’s hidden treasure!');
          return;
        }
        setProgression((prev) => {
          const rewarded = applyProgressionRewards(
            prev,
            chest.rewards.coins,
            chest.rewards.diamonds,
            chest.rewards.xp,
            chest.badge,
          );
          return {
            ...rewarded,
            quests: { ...rewarded.quests, astrolabeChestOpened: true },
          };
        });
        showToast(
          `${chest.title} · ${chest.badge.icon} ${chest.badge.title}`,
          chest.lore,
          `+${chest.rewards.diamonds} Diamonds · +${chest.rewards.coins} Coins · +${chest.rewards.xp} XP`,
        );
        return;
      }

      if (item.kind === 'fountain') {
        setProgression((prev) =>
          applyProgressionRewards(prev, item.rewardCoins ?? 15, 0, item.rewardXp ?? 25),
        );
        showToast(
          item.label,
          item.loreText ?? 'Warm starlight ripples across the plaza fountain.',
          `+${item.rewardCoins ?? 15} Coins · +${item.rewardXp ?? 25} XP`,
        );
        return;
      }

      if (item.kind === 'totem') {
        if (progression.quests.discoveredIds.includes(item.id)) {
          showToast(item.label, item.loreText ?? 'Already inscribed in your journal.');
          return;
        }
        setProgression((prev) => {
          const rewarded = applyProgressionRewards(
            prev,
            item.rewardCoins ?? 35,
            item.rewardDiamonds ?? 6,
            item.rewardXp ?? 65,
          );
          return {
            ...rewarded,
            quests: {
              ...rewarded.quests,
              discoveredIds: [...rewarded.quests.discoveredIds, item.id],
            },
          };
        });
        showToast(
          `Clue Discovered: ${item.label}`,
          item.loreText ?? 'Ancient runes resonate with light.',
          `+${item.rewardDiamonds ?? 6} Diamonds · +${item.rewardCoins ?? 35} Coins · +${item.rewardXp ?? 65} XP`,
        );
        return;
      }

      if (item.kind === 'crystal') {
        if (progression.quests.minedIds.includes(item.id)) {
          showToast(item.label, 'This crystal vein is regenerating its luminous shards.');
          return;
        }
        setProgression((prev) => {
          const rewarded = applyProgressionRewards(
            prev,
            item.rewardCoins ?? 30,
            item.rewardDiamonds ?? 12,
            item.rewardXp ?? 65,
          );
          return {
            ...rewarded,
            quests: {
              ...rewarded.quests,
              minedIds: [...rewarded.quests.minedIds, item.id],
            },
          };
        });
        showToast(
          `Harvested ${item.label}`,
          item.loreText ?? 'Resonant crystals sparkle in your pouch.',
          `+${item.rewardDiamonds ?? 12} Diamonds · +${item.rewardCoins ?? 30} Coins · +${item.rewardXp ?? 65} XP`,
        );
        return;
      }

      if (item.kind === 'coastal') {
        if (progression.quests.coastalSecretFound) {
          showToast(item.label, 'You already claimed the navigator’s coastal cache.');
          return;
        }
        setProgression((prev) => {
          const rewarded = applyProgressionRewards(
            prev,
            item.rewardCoins ?? 65,
            item.rewardDiamonds ?? 20,
            item.rewardXp ?? 110,
          );
          return {
            ...rewarded,
            quests: { ...rewarded.quests, coastalSecretFound: true },
          };
        });
        showToast(
          'Coastal Secret Found!',
          item.loreText ?? 'A hidden sea-diamond cache glimmers beside the lighthouse.',
          `+${item.rewardDiamonds ?? 20} Diamonds · +${item.rewardCoins ?? 65} Coins · +${item.rewardXp ?? 110} XP`,
        );
      }
    },
    [progression.quests, aiCompanionActive, handleToggleAiCompanion, showToast],
  );

  const handleClearEmote = useCallback(() => setActiveEmote('none'), []);

  const handleTapInteract = useCallback(() => {
    if (nearestInteractable && activeModal === 'none') {
      handleTriggerInteract(nearestInteractable);
    }
  }, [nearestInteractable, activeModal, handleTriggerInteract]);

  const magnifyingBeaconsVisible =
    progression.unlockedUpgrades.includes('magnifying-relic') && progression.magnifyingRelicActive;

  return (
    <main className="game-viewport" onContextMenu={(e) => e.preventDefault()}>
      <Canvas
        shadows="soft"
        dpr={[1, cappedDpr]}
        camera={{
          position: [0, LANDMARKS.nexusPlaza.y + 4.4, 18.6],
          fov: 52,
          near: 0.15,
          far: 480,
        }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.04,
        }}
      >
        <OpenWorld
          timeOfDay={timeOfDay}
          questProgress={progression.quests}
          telemetryRef={telemetryRef}
          remotePeers={remotePeers}
          remotePeersRef={remotePeersRef}
          pings={pings}
          aiCompanionActive={aiCompanionActive}
          magnifyingBeaconsVisible={magnifyingBeaconsVisible}
          deployedSocial={deployedSocial}
          equippedPet={progression.equippedPet}
          onTwinPlatesSolved={handleTwinPlatesSolved}
          onCoopStatusChange={setCoopStatus}
        />

        <PlayerController
          customization={progression.customization}
          capeStyle={progression.equippedCapeStyle}
          unlockedUpgrades={progression.unlockedUpgrades}
          interactables={interactables}
          activeEmote={activeEmote}
          onClearEmote={handleClearEmote}
          onNearestInteractableChange={setNearestInteractable}
          onNearestGrappleChange={setNearestGrapple}
          onTriggerInteract={handleTriggerInteract}
          onNetworkTick={handleNetworkTick}
          telemetryRef={telemetryRef}
          modalOpen={activeModal !== 'none'}
        />

        <EffectComposer multisampling={0}>
          <Bloom
            mipmapBlur
            luminanceThreshold={1.05}
            luminanceSmoothing={0.22}
            intensity={0.58}
          />
        </EffectComposer>
      </Canvas>

      <HudOverlay
        progression={progression}
        roomId={roomId}
        transportMode={transportMode}
        hasJoinedRoom={hasJoinedRoom}
        remotePeers={remotePeers}
        pings={pings}
        chatMessages={chatMessages}
        chatMuted={chatMuted}
        onToggleChatMute={() => setChatMuted((m) => !m)}
        onSendChat={handleSendChat}
        onDropPing={handleDropPing}
        onJoinRoom={handleJoinRoom}
        onUpdateCustomization={handleUpdateCustomization}
        onSelectCapeStyle={handleSelectCapeStyle}
        onSelectPet={handleSelectPet}
        onPurchaseItem={handlePurchaseItem}
        onEquipItem={handleEquipItem}
        onDeploySocial={handleDeploySocial}
        onToggleMagnifyingRelic={handleToggleMagnifyingRelic}
        onSandboxPurchaseDiamonds={handleSandboxPurchaseDiamonds}
        onSolveAstrolabe={handleSolveAstrolabe}
        onCompleteTriviaTier={handleCompleteTriviaTier}
        activeNpcId={activeNpcId}
        aiCompanionActive={aiCompanionActive}
        onToggleAiCompanion={handleToggleAiCompanion}
        coopStatus={coopStatus}
        activeEmote={activeEmote}
        onTriggerEmote={handleTriggerEmote}
        nearestInteractable={nearestInteractable}
        nearestGrapple={nearestGrapple}
        onTapInteract={handleTapInteract}
        activeModal={activeModal}
        onOpenModal={setActiveModal}
        toast={toast}
        timeOfDay={timeOfDay}
        onTimeOfDayChange={setTimeOfDay}
        telemetryRef={telemetryRef}
      />
    </main>
  );
}

export default App;
