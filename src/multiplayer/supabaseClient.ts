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

const PRESENCE_GRACE_MS = 18000;

/**
 * Production `supabase` MultiplayerClient powered by Supabase Realtime Presence & Broadcast.
 * Syncs player presence, throttled movement/animation states, chat, emotes, light beacons,
 * deployables, and synchronized Co-op puzzle triggers across phones, laptops, and browsers.
 *
 * Includes idle/background-tab resilience:
 * - Explicit `leave` broadcast on tab close / disconnect for instant cleanup.
 * - Grace window so momentary mobile/background WebSocket throttling does not hide idle peers.
 * - Automatic re-track + `hello` broadcast when a backgrounded tab regains focus/visibility.
 */
export class SupabaseRealtimeClient implements MultiplayerClient {
  readonly mode = 'supabase' as const;
  status: RoomConnectionStatus = 'offline';
  roomId = 'Plaza-1';
  localId = '';

  private supabase: SupabaseClient;
  private channel: RealtimeChannel | null = null;
  private peers = new Map<string, RemotePlayerSnapshot>();
  private presentIds = new Set<string>();
  private lastLocalState: RemotePlayerSnapshot | null = null;
  private keepaliveTimer: number | null = null;
  private pruneTimer: number | null = null;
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
        const now = Date.now();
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
            lastSeenAt: now,
          });
        }
        this.presentIds = activeIds;
        // Keep recently-seen idle peers during brief background/mobile presence hiccups
        for (const [id, peer] of this.peers.entries()) {
          if (!activeIds.has(id) && now - peer.lastSeenAt > PRESENCE_GRACE_MS) {
            this.peers.delete(id);
          }
        }
        this.emitPeers();
      })
      .on('broadcast', { event: 'hello' }, ({ payload }) => {
        const snap = payload as RemotePlayerSnapshot;
        if (!snap || snap.id === this.localId) return;
        this.peers.set(snap.id, { ...snap, lastSeenAt: Date.now() });
        this.emitPeers();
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
      .on('broadcast', { event: 'leave' }, ({ payload }) => {
        const ev = payload as { senderId?: string };
        if (ev?.senderId && this.peers.delete(ev.senderId)) {
          this.presentIds.delete(ev.senderId);
          this.emitPeers();
        }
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
          const current = this.lastLocalState ?? { ...initialState, lastSeenAt: Date.now() };
          await channel.track(current);
          this.setStatus('connected');
          void channel.send({
            type: 'broadcast',
            event: 'hello',
            payload: { ...current, lastSeenAt: Date.now() },
          });
          this.startTimersAndListeners();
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
    this.stopTimersAndListeners();
    if (this.channel) {
      if (this.localId && this.status === 'connected') {
        void this.channel.send({
          type: 'broadcast',
          event: 'leave',
          payload: { senderId: this.localId },
        });
      }
      void this.supabase.removeChannel(this.channel);
      this.channel = null;
    }
    this.peers.clear();
    this.presentIds.clear();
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

  private startTimersAndListeners(): void {
    this.stopTimersAndListeners();
    this.keepaliveTimer = window.setInterval(() => {
      if (this.channel && this.lastLocalState && this.status === 'connected') {
        const payload = { ...this.lastLocalState, lastSeenAt: Date.now() };
        void this.channel.send({ type: 'broadcast', event: 'state', payload });
        void this.channel.track(payload);
      }
    }, 3000);

    this.pruneTimer = window.setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [id, peer] of this.peers.entries()) {
        if (!this.presentIds.has(id) && now - peer.lastSeenAt > PRESENCE_GRACE_MS) {
          this.peers.delete(id);
          changed = true;
        }
      }
      if (changed) this.emitPeers();
    }, 3000);

    document.addEventListener('visibilitychange', this.handleWake);
    window.addEventListener('focus', this.handleWake);
    window.addEventListener('online', this.handleWake);
    window.addEventListener('beforeunload', this.handleBeforeUnload);
  }

  private stopTimersAndListeners(): void {
    if (this.keepaliveTimer !== null) {
      window.clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
    if (this.pruneTimer !== null) {
      window.clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    document.removeEventListener('visibilitychange', this.handleWake);
    window.removeEventListener('focus', this.handleWake);
    window.removeEventListener('online', this.handleWake);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
  }

  private handleWake = (): void => {
    if (document.visibilityState === 'hidden') return;
    if (!this.channel || !this.lastLocalState || this.status !== 'connected') return;
    const payload = { ...this.lastLocalState, lastSeenAt: Date.now() };
    void this.channel.track(payload);
    void this.channel.send({ type: 'broadcast', event: 'hello', payload });
  };

  private handleBeforeUnload = (): void => {
    if (this.channel && this.localId) {
      void this.channel.send({
        type: 'broadcast',
        event: 'leave',
        payload: { senderId: this.localId },
      });
    }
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
