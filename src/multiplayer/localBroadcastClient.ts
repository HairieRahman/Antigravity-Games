import type { EmoteId } from '../player';
import type {
  ChatMessage,
  CoopTriggerEvent,
  MultiplayerClient,
  PingBeacon,
  RemotePlayerSnapshot,
  RoomConnectionStatus,
  SocialDeployEvent,
} from './types';

type BroadcastEnvelope =
  | { kind: 'hello'; senderId: string; payload: RemotePlayerSnapshot }
  | { kind: 'state'; senderId: string; payload: RemotePlayerSnapshot }
  | { kind: 'leave'; senderId: string }
  | { kind: 'chat'; senderId: string; payload: ChatMessage }
  | { kind: 'emote'; senderId: string; payload: { emote: EmoteId; bubbleText: string; timestamp: number } }
  | { kind: 'ping'; senderId: string; payload: PingBeacon }
  | { kind: 'coop'; senderId: string; payload: CoopTriggerEvent }
  | { kind: 'deploy'; senderId: string; payload: SocialDeployEvent };

const PEER_TIMEOUT_MS = 7000;

/**
 * Zero-server `local-broadcast` MultiplayerClient powered by the browser BroadcastChannel API.
 * Open two tabs in the same room (e.g. "Plaza-1") to test live movement, emotes, chat,
 * light beacons, and synchronized Co-op Pressure Plates immediately!
 */
export class LocalBroadcastClient implements MultiplayerClient {
  readonly mode = 'local-broadcast' as const;
  status: RoomConnectionStatus = 'offline';
  roomId = 'Plaza-1';
  localId = '';

  private channel: BroadcastChannel | null = null;
  private peers = new Map<string, RemotePlayerSnapshot>();
  private lastLocalState: RemotePlayerSnapshot | null = null;
  private pruneTimer: number | null = null;
  private keepaliveTimer: number | null = null;

  private peerListeners = new Set<(peers: RemotePlayerSnapshot[]) => void>();
  private chatListeners = new Set<(msg: ChatMessage) => void>();
  private pingListeners = new Set<(ping: PingBeacon) => void>();
  private coopListeners = new Set<(ev: CoopTriggerEvent) => void>();
  private deployListeners = new Set<(ev: SocialDeployEvent) => void>();
  private statusListeners = new Set<(status: RoomConnectionStatus) => void>();

  async connect(roomId: string, initialState: RemotePlayerSnapshot): Promise<void> {
    this.disconnect();
    this.roomId = roomId.trim() || 'Plaza-1';
    this.localId = initialState.id;
    this.lastLocalState = { ...initialState, lastSeenAt: Date.now() };
    this.setStatus('connecting');

    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(`ready-all-players-room:${this.roomId}`);
      ch.onmessage = (event: MessageEvent<BroadcastEnvelope>) => {
        this.handleEnvelope(event.data);
      };
      this.channel = ch;
    }

    this.setStatus('connected');
    this.post({ kind: 'hello', senderId: this.localId, payload: this.lastLocalState });

    window.addEventListener('beforeunload', this.handleBeforeUnload);
    this.pruneTimer = window.setInterval(this.pruneStalePeers, 2000);
    this.keepaliveTimer = window.setInterval(() => {
      if (this.lastLocalState) {
        this.post({
          kind: 'state',
          senderId: this.localId,
          payload: { ...this.lastLocalState, lastSeenAt: Date.now() },
        });
      }
    }, 2000);
  }

  disconnect(): void {
    if (this.channel && this.localId) {
      this.post({ kind: 'leave', senderId: this.localId });
      this.channel.close();
      this.channel = null;
    }
    if (this.pruneTimer !== null) {
      window.clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    if (this.keepaliveTimer !== null) {
      window.clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
    this.peers.clear();
    this.emitPeers();
    this.setStatus('offline');
  }

  sendState(state: RemotePlayerSnapshot): void {
    this.lastLocalState = { ...state, lastSeenAt: Date.now() };
    this.post({ kind: 'state', senderId: this.localId, payload: this.lastLocalState });
  }

  sendChat(message: ChatMessage): void {
    this.post({ kind: 'chat', senderId: this.localId, payload: message });
  }

  sendEmote(emote: EmoteId, bubbleText: string): void {
    const timestamp = Date.now();
    if (this.lastLocalState) {
      this.lastLocalState = {
        ...this.lastLocalState,
        emote,
        emoteBubble: bubbleText,
        emoteTimestamp: timestamp,
      };
    }
    this.post({
      kind: 'emote',
      senderId: this.localId,
      payload: { emote, bubbleText, timestamp },
    });
  }

  sendPing(ping: PingBeacon): void {
    this.post({ kind: 'ping', senderId: this.localId, payload: ping });
  }

  sendCoopTrigger(event: CoopTriggerEvent): void {
    this.post({ kind: 'coop', senderId: this.localId, payload: event });
  }

  sendSocialDeploy(event: SocialDeployEvent): void {
    this.post({ kind: 'deploy', senderId: this.localId, payload: event });
  }

  onPeersChange(listener: (peers: RemotePlayerSnapshot[]) => void): () => void {
    this.peerListeners.add(listener);
    listener(Array.from(this.peers.values()));
    return () => this.peerListeners.delete(listener);
  }

  onChat(listener: (msg: ChatMessage) => void): () => void {
    this.chatListeners.add(listener);
    return () => this.chatListeners.delete(listener);
  }

  onPing(listener: (ping: PingBeacon) => void): () => void {
    this.pingListeners.add(listener);
    return () => this.pingListeners.delete(listener);
  }

  onCoopTrigger(listener: (event: CoopTriggerEvent) => void): () => void {
    this.coopListeners.add(listener);
    return () => this.coopListeners.delete(listener);
  }

  onSocialDeploy(listener: (event: SocialDeployEvent) => void): () => void {
    this.deployListeners.add(listener);
    return () => this.deployListeners.delete(listener);
  }

  onStatusChange(listener: (status: RoomConnectionStatus) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => this.statusListeners.delete(listener);
  }

  private handleBeforeUnload = (): void => {
    if (this.channel && this.localId) {
      this.post({ kind: 'leave', senderId: this.localId });
    }
  };

  private post(envelope: BroadcastEnvelope): void {
    if (!this.channel) return;
    try {
      this.channel.postMessage(envelope);
    } catch {
      // Ignore closed channel races
    }
  }

  private handleEnvelope(msg: BroadcastEnvelope): void {
    if (!msg || msg.senderId === this.localId) return;

    switch (msg.kind) {
      case 'hello': {
        this.peers.set(msg.senderId, { ...msg.payload, lastSeenAt: Date.now() });
        this.emitPeers();
        // Reply immediately with our state so the joining tab sees us right away
        if (this.lastLocalState) {
          this.post({
            kind: 'state',
            senderId: this.localId,
            payload: { ...this.lastLocalState, lastSeenAt: Date.now() },
          });
        }
        break;
      }
      case 'state': {
        const existing = this.peers.get(msg.senderId);
        this.peers.set(msg.senderId, {
          ...msg.payload,
          emoteBubble: msg.payload.emoteBubble ?? existing?.emoteBubble,
          emoteTimestamp: msg.payload.emoteTimestamp ?? existing?.emoteTimestamp,
          lastSeenAt: Date.now(),
        });
        this.emitPeers();
        break;
      }
      case 'leave': {
        if (this.peers.delete(msg.senderId)) {
          this.emitPeers();
        }
        break;
      }
      case 'chat': {
        this.chatListeners.forEach((l) => l(msg.payload));
        break;
      }
      case 'emote': {
        const existing = this.peers.get(msg.senderId);
        if (existing) {
          this.peers.set(msg.senderId, {
            ...existing,
            emote: msg.payload.emote,
            emoteBubble: msg.payload.bubbleText,
            emoteTimestamp: msg.payload.timestamp,
            lastSeenAt: Date.now(),
          });
          this.emitPeers();
        }
        break;
      }
      case 'ping': {
        this.pingListeners.forEach((l) => l(msg.payload));
        break;
      }
      case 'coop': {
        this.coopListeners.forEach((l) => l(msg.payload));
        break;
      }
      case 'deploy': {
        this.deployListeners.forEach((l) => l(msg.payload));
        break;
      }
    }
  }

  private pruneStalePeers = (): void => {
    const now = Date.now();
    let changed = false;
    for (const [id, peer] of this.peers.entries()) {
      if (now - peer.lastSeenAt > PEER_TIMEOUT_MS) {
        this.peers.delete(id);
        changed = true;
      }
    }
    if (changed) this.emitPeers();
  };

  private emitPeers(): void {
    const list = Array.from(this.peers.values());
    this.peerListeners.forEach((l) => l(list));
  }

  private setStatus(status: RoomConnectionStatus): void {
    this.status = status;
    this.statusListeners.forEach((l) => l(status));
  }
}
