import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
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

export function isSupabaseConfigured(): boolean {
  const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
  const key = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  return Boolean(
    url &&
      key &&
      url.startsWith('http') &&
      !url.includes('your-project-ref') &&
      !key.includes('your-public-anon-key'),
  );
}

/**
 * Production `supabase` MultiplayerClient powered by Supabase Realtime Presence & Broadcast.
 * Syncs player presence, throttled movement/animation states, chat, emotes, light beacons,
 * deployables, and synchronized Co-op puzzle triggers across phones, laptops, and browsers.
 */
export class SupabaseRealtimeClient implements MultiplayerClient {
  readonly mode = 'supabase' as const;
  status: RoomConnectionStatus = 'offline';
  roomId = 'Plaza-1';
  localId = '';

  private supabase: SupabaseClient;
  private channel: RealtimeChannel | null = null;
  private peers = new Map<string, RemotePlayerSnapshot>();
  private lastLocalState: RemotePlayerSnapshot | null = null;
  private keepaliveTimer: number | null = null;
  private lastTrackAt = 0;

  private peerListeners = new Set<(peers: RemotePlayerSnapshot[]) => void>();
  private chatListeners = new Set<(msg: ChatMessage) => void>();
  private pingListeners = new Set<(ping: PingBeacon) => void>();
  private coopListeners = new Set<(ev: CoopTriggerEvent) => void>();
  private deployListeners = new Set<(ev: SocialDeployEvent) => void>();
  private statusListeners = new Set<(status: RoomConnectionStatus) => void>();

  constructor() {
    const url = (import.meta.env.VITE_SUPABASE_URL as string).trim();
    const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string).trim();
    this.supabase = createClient(url, key, {
      realtime: { params: { eventsPerSecond: 20 } },
    });
  }

  async connect(roomId: string, initialState: RemotePlayerSnapshot): Promise<void> {
    this.disconnect();
    this.roomId = roomId.trim() || 'Plaza-1';
    this.localId = initialState.id;
    this.lastLocalState = { ...initialState, lastSeenAt: Date.now() };
    this.setStatus('connecting');

    const channel = this.supabase.channel(`rap-room:${this.roomId}`, {
      config: {
        presence: { key: this.localId },
        broadcast: { self: false },
      },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const presenceState = channel.presenceState<RemotePlayerSnapshot>();
        const activeIds = new Set<string>();
        for (const [key, entries] of Object.entries(presenceState)) {
          if (key === this.localId || entries.length === 0) continue;
          activeIds.add(key);
          const latest = entries[entries.length - 1];
          const existing = this.peers.get(key);
          this.peers.set(key, {
            ...latest,
            x: existing?.x ?? latest.x,
            y: existing?.y ?? latest.y,
            z: existing?.z ?? latest.z,
            yaw: existing?.yaw ?? latest.yaw,
            emote: existing?.emote ?? latest.emote,
            emoteBubble: existing?.emoteBubble ?? latest.emoteBubble,
            emoteTimestamp: existing?.emoteTimestamp ?? latest.emoteTimestamp,
            lastSeenAt: Date.now(),
          });
        }
        for (const id of Array.from(this.peers.keys())) {
          if (!activeIds.has(id)) this.peers.delete(id);
        }
        this.emitPeers();
      })
      .on('broadcast', { event: 'hello' }, ({ payload }) => {
        const snap = payload as RemotePlayerSnapshot;
        if (!snap || snap.id === this.localId) return;
        this.peers.set(snap.id, { ...snap, lastSeenAt: Date.now() });
        this.emitPeers();
        // Reply immediately with our live position/cosmetics so joining device sees us right away
        if (this.lastLocalState) {
          void channel.send({
            type: 'broadcast',
            event: 'state',
            payload: { ...this.lastLocalState, lastSeenAt: Date.now() },
          });
        }
      })
      .on('broadcast', { event: 'state' }, ({ payload }) => {
        const snap = payload as RemotePlayerSnapshot;
        if (!snap || snap.id === this.localId) return;
        const existing = this.peers.get(snap.id);
        this.peers.set(snap.id, {
          ...snap,
          emoteBubble: snap.emoteBubble ?? existing?.emoteBubble,
          emoteTimestamp: snap.emoteTimestamp ?? existing?.emoteTimestamp,
          lastSeenAt: Date.now(),
        });
        this.emitPeers();
      })
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        const msg = payload as ChatMessage;
        if (msg && msg.senderId !== this.localId) {
          this.chatListeners.forEach((l) => l(msg));
        }
      })
      .on('broadcast', { event: 'emote' }, ({ payload }) => {
        const ev = payload as {
          senderId: string;
          emote: EmoteId;
          bubbleText: string;
          timestamp: number;
        };
        const existing = this.peers.get(ev.senderId);
        if (existing) {
          this.peers.set(ev.senderId, {
            ...existing,
            emote: ev.emote,
            emoteBubble: ev.bubbleText,
            emoteTimestamp: ev.timestamp,
            lastSeenAt: Date.now(),
          });
          this.emitPeers();
        }
      })
      .on('broadcast', { event: 'ping' }, ({ payload }) => {
        const ping = payload as PingBeacon;
        if (ping && ping.senderId !== this.localId) {
          this.pingListeners.forEach((l) => l(ping));
        }
      })
      .on('broadcast', { event: 'coop' }, ({ payload }) => {
        const ev = payload as CoopTriggerEvent;
        if (ev) this.coopListeners.forEach((l) => l(ev));
      })
      .on('broadcast', { event: 'deploy' }, ({ payload }) => {
        const ev = payload as SocialDeployEvent;
        if (ev) this.deployListeners.forEach((l) => l(ev));
      });

    this.channel = channel;

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      const timeout = window.setTimeout(() => {
        done();
      }, 6000);

      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          window.clearTimeout(timeout);
          this.lastTrackAt = Date.now();
          await channel.track({ ...initialState, lastSeenAt: Date.now() });
          this.setStatus('connected');
          void channel.send({
            type: 'broadcast',
            event: 'hello',
            payload: { ...initialState, lastSeenAt: Date.now() },
          });
          this.keepaliveTimer = window.setInterval(() => {
            if (this.lastLocalState && this.status === 'connected') {
              void channel.send({
                type: 'broadcast',
                event: 'state',
                payload: { ...this.lastLocalState, lastSeenAt: Date.now() },
              });
            }
          }, 2500);
          done();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          window.clearTimeout(timeout);
          this.setStatus('offline');
          done();
        }
      });
    });
  }

  disconnect(): void {
    if (this.keepaliveTimer !== null) {
      window.clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
    if (this.channel) {
      void this.supabase.removeChannel(this.channel);
      this.channel = null;
    }
    this.peers.clear();
    this.emitPeers();
    this.setStatus('offline');
  }

  sendState(state: RemotePlayerSnapshot): void {
    const stamped = { ...state, lastSeenAt: Date.now() };
    this.lastLocalState = stamped;
    if (!this.channel || this.status !== 'connected') return;
    void this.channel.send({
      type: 'broadcast',
      event: 'state',
      payload: stamped,
    });
    // Refresh Presence payload periodically so late joiners receive current position & cosmetics
    const now = Date.now();
    if (now - this.lastTrackAt > 4000) {
      this.lastTrackAt = now;
      void this.channel.track(stamped);
    }
  }

  sendChat(message: ChatMessage): void {
    if (!this.channel || this.status !== 'connected') return;
    void this.channel.send({ type: 'broadcast', event: 'chat', payload: message });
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
    if (!this.channel || this.status !== 'connected') return;
    void this.channel.send({
      type: 'broadcast',
      event: 'emote',
      payload: { senderId: this.localId, emote, bubbleText, timestamp },
    });
  }

  sendPing(ping: PingBeacon): void {
    if (!this.channel || this.status !== 'connected') return;
    void this.channel.send({ type: 'broadcast', event: 'ping', payload: ping });
  }

  sendCoopTrigger(event: CoopTriggerEvent): void {
    if (!this.channel || this.status !== 'connected') return;
    void this.channel.send({ type: 'broadcast', event: 'coop', payload: event });
  }

  sendSocialDeploy(event: SocialDeployEvent): void {
    if (!this.channel || this.status !== 'connected') return;
    void this.channel.send({ type: 'broadcast', event: 'deploy', payload: event });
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

  private emitPeers(): void {
    const list = Array.from(this.peers.values());
    this.peerListeners.forEach((l) => l(list));
  }

  private setStatus(status: RoomConnectionStatus): void {
    this.status = status;
    this.statusListeners.forEach((l) => l(status));
  }
}
