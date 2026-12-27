import { LocalBroadcastClient } from './localBroadcastClient';
import { SupabaseRealtimeClient, isSupabaseConfigured } from './supabaseClient';
import type { MultiplayerClient, MultiplayerMode } from './types';

export * from './types';
export * from './moderation';
export { LocalBroadcastClient } from './localBroadcastClient';
export { SupabaseRealtimeClient, isSupabaseConfigured } from './supabaseClient';
export { RemotePlayers, type RemotePlayersProps } from './RemotePlayers';

/**
 * Resolves the active multiplayer transport mode.
 * Automatically activates `supabase` whenever valid Supabase credentials are configured
 * (unless explicitly overridden to `local-broadcast`), falling back cleanly to `local-broadcast`.
 */
export function resolveMultiplayerMode(preferred?: MultiplayerMode): MultiplayerMode {
  const envMode = (import.meta.env.VITE_MULTIPLAYER_MODE ?? '').trim() as MultiplayerMode | '';
  const target = preferred ?? (envMode || (isSupabaseConfigured() ? 'supabase' : 'local-broadcast'));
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
