import { LocalBroadcastClient } from './localBroadcastClient';
import { SupabaseRealtimeClient, isSupabaseConfigured } from './supabaseClient';
import type { MultiplayerClient, MultiplayerMode } from './types';

export * from './types';
export * from './moderation';
export { LocalBroadcastClient } from './localBroadcastClient';
export { SupabaseRealtimeClient, isSupabaseConfigured } from './supabaseClient';
export { RemotePlayers, type RemotePlayersProps } from './RemotePlayers';

/**
 * Resolves the active multiplayer transport mode from environment or explicit override.
 * Safely falls back to `local-broadcast` when Supabase credentials are not configured.
 */
export function resolveMultiplayerMode(preferred?: MultiplayerMode): MultiplayerMode {
  const envMode = import.meta.env.VITE_MULTIPLAYER_MODE as MultiplayerMode | undefined;
  const target = preferred ?? envMode ?? 'local-broadcast';
  if (target === 'supabase' && isSupabaseConfigured()) {
    return 'supabase';
  }
  return 'local-broadcast';
}

export function createMultiplayerClient(preferred?: MultiplayerMode): MultiplayerClient {
  const mode = resolveMultiplayerMode(preferred);
  if (mode === 'supabase') {
    return new SupabaseRealtimeClient();
  }
  return new LocalBroadcastClient();
}
