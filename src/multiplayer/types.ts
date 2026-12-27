import type { AvatarCustomization, EmoteId } from '../player';
import type { CapeStyleId, PetId } from '../economy';

export type MultiplayerMode = 'local-broadcast' | 'supabase';
export type RoomConnectionStatus = 'offline' | 'connecting' | 'connected';

export interface RemotePlayerSnapshot {
  id: string;
  displayName: string;
  level: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  grounded: boolean;
  gliding: boolean;
  emote: EmoteId;
  emoteBubble?: string;
  emoteTimestamp?: number;
  customization: AvatarCustomization;
  capeStyle: CapeStyleId;
  hasSprintBoots: boolean;
  equippedPet: PetId;
  lastSeenAt: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  isQuickChat?: boolean;
  isSystem?: boolean;
  timestamp: number;
}

export interface PingBeacon {
  id: string;
  senderId: string;
  senderName: string;
  x: number;
  y: number;
  z: number;
  label: string;
  color: string;
  createdAt: number;
  expiresAt: number;
}

export interface CoopTriggerEvent {
  type: 'twin-plates-solved';
  triggeredBy: string;
  timestamp: number;
}

export interface SocialDeployEvent {
  id: string;
  kind: 'campfire' | 'portable-bench';
  x: number;
  y: number;
  z: number;
  yaw: number;
  ownerName: string;
}

export interface MultiplayerClient {
  readonly mode: MultiplayerMode;
  readonly status: RoomConnectionStatus;
  readonly roomId: string;
  readonly localId: string;
  connect(roomId: string, initialState: RemotePlayerSnapshot): Promise<void>;
  disconnect(): void;
  sendState(state: RemotePlayerSnapshot): void;
  sendChat(message: ChatMessage): void;
  sendEmote(emote: EmoteId, bubbleText: string): void;
  sendPing(ping: PingBeacon): void;
  sendCoopTrigger(event: CoopTriggerEvent): void;
  sendSocialDeploy(event: SocialDeployEvent): void;
  onPeersChange(listener: (peers: RemotePlayerSnapshot[]) => void): () => void;
  onChat(listener: (msg: ChatMessage) => void): () => void;
  onPing(listener: (ping: PingBeacon) => void): () => void;
  onCoopTrigger(listener: (event: CoopTriggerEvent) => void): () => void;
  onSocialDeploy(listener: (event: SocialDeployEvent) => void): () => void;
  onStatusChange(listener: (status: RoomConnectionStatus) => void): () => void;
}
