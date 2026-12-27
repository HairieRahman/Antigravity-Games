-- ============================================================================
-- Ready All Players — Supabase PostgreSQL Schema, RLS Policies & Secure RPCs
-- ============================================================================
-- SECURITY ARCHITECTURE:
-- 1. Clients authenticate via Supabase Auth (Anonymous or OAuth/Email).
-- 2. Row Level Security (RLS) restricts every row to auth.uid().
-- 3. CRITICAL: Clients are NEVER allowed to directly UPDATE `diamonds`,
--    `sun_coins`, `xp`, or `level` via PostgREST. All currency awards, shop
--    unlocks, and real-money Diamond purchases MUST execute inside trusted
--    server-side RPCs (`SECURITY DEFINER`) or verified Edge Function webhooks
--    (`POST /api/verify-purchase`).
-- ============================================================================

-- 1. Player Profiles & Server-Authoritative Balances
create table if not exists public.player_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Skyfarer' check (char_length(display_name) between 1 and 24),
  outfit_color text not null default '#2e6f9e',
  cape_color text not null default '#e0644c',
  skin_tone text not null default '#f2c9a6',
  equipped_hat text not null default 'explorer',
  equipped_cape_style text not null default 'classic',
  equipped_trail text not null default 'stardust',
  equipped_pet text not null default 'none',
  -- Server-authoritative progression & currency columns (protected from raw client edits)
  diamonds integer not null default 30 check (diamonds >= 0),
  sun_coins integer not null default 75 check (sun_coins >= 0),
  xp integer not null default 35 check (xp >= 0),
  level integer not null default 1 check (level >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Unlocked Cosmetics, Exploration Upgrades & Social Collectibles
create table if not exists public.player_inventory (
  user_id uuid not null references public.player_profiles(user_id) on delete cascade,
  item_id text not null,
  category text not null check (category in ('cosmetics', 'upgrades', 'social')),
  unlocked_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

-- 3. Completed Quests, Clues, Trivia Tiers & Lore Badges
create table if not exists public.player_quest_progress (
  user_id uuid not null references public.player_profiles(user_id) on delete cascade,
  milestone_id text not null,
  milestone_kind text not null check (milestone_kind in ('clue', 'totem', 'crystal', 'trivia_tier', 'astrolabe', 'chest', 'coop_plates', 'coastal', 'badge')),
  completed_at timestamptz not null default now(),
  primary key (user_id, milestone_id)
);

-- 4. Server-Verified Diamond Purchase Audit Ledger (Idempotency by external order_id)
create table if not exists public.diamond_purchase_receipts (
  order_id text primary key,
  user_id uuid not null references public.player_profiles(user_id) on delete cascade,
  provider text not null check (provider in ('sandbox', 'stripe', 'local_checkout')),
  bundle_id text not null,
  diamonds_credited integer not null check (diamonds_credited > 0),
  verified_at timestamptz not null default now()
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.player_profiles enable row level security;
alter table public.player_inventory enable row level security;
alter table public.player_quest_progress enable row level security;
alter table public.diamond_purchase_receipts enable row level security;

-- Profiles: Players can read their own profile and public display fields of peers
create policy "Players can view all public traveler profiles"
  on public.player_profiles for select
  to authenticated
  using (true);

create policy "Players can insert their own initial profile"
  on public.player_profiles for insert
  to authenticated
  with check (auth.uid() = user_id);

-- IMPORTANT: Column-level safeguard trigger prevents raw client UPDATE of balances/XP!
create or replace function public.guard_profile_balances()
returns trigger
language plpgsql
as $$
begin
  -- Only allow trusted service_role or SECURITY DEFINER RPCs (current_setting) to mutate currency/XP
  if current_setting('app.allow_balance_mutation', true) is distinct from 'true' then
    if new.diamonds is distinct from old.diamonds
       or new.sun_coins is distinct from old.sun_coins
       or new.xp is distinct from old.xp
       or new.level is distinct from old.level then
      raise exception 'Direct client updates to diamonds, sun_coins, xp, or level are forbidden. Use server RPCs.';
    end if;
  end if;
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_balances on public.player_profiles;
create trigger trg_guard_profile_balances
  before update on public.player_profiles
  for each row execute function public.guard_profile_balances();

create policy "Players can update their own appearance fields"
  on public.player_profiles for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Inventory & Quest Progress: Read-only for clients; written via verified server RPCs
create policy "Players can read own inventory"
  on public.player_inventory for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Players can read own quest progress"
  on public.player_quest_progress for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Players can read own purchase receipts"
  on public.diamond_purchase_receipts for select
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- SERVER-SIDE RPC STUBS (SECURITY DEFINER)
-- ============================================================================

-- RPC 1: Server-authoritative Quest / Mystery Reward Claim (idempotent per milestone_id)
create or replace function public.award_quest_reward(
  p_milestone_id text,
  p_milestone_kind text,
  p_coins integer,
  p_diamonds integer,
  p_xp integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_already boolean;
  v_new_xp integer;
  v_level_gain integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  -- Clamp reward bounds server-side (replace with lookup against a server quest_definitions table in production)
  if p_coins < 0 or p_coins > 200 or p_diamonds < 0 or p_diamonds > 50 or p_xp < 0 or p_xp > 300 then
    raise exception 'Invalid reward parameters';
  end if;

  select exists(
    select 1 from public.player_quest_progress
    where user_id = v_uid and milestone_id = p_milestone_id
  ) into v_already;

  if v_already then
    return jsonb_build_object('awarded', false, 'reason', 'already_claimed');
  end if;

  insert into public.player_quest_progress (user_id, milestone_id, milestone_kind)
  values (v_uid, p_milestone_id, p_milestone_kind);

  perform set_config('app.allow_balance_mutation', 'true', true);

  update public.player_profiles
  set
    sun_coins = sun_coins + p_coins,
    diamonds = diamonds + p_diamonds,
    level = level + ((xp + p_xp) / 120),
    xp = (xp + p_xp) % 120
  where user_id = v_uid;

  return jsonb_build_object('awarded', true, 'milestone_id', p_milestone_id);
end;
$$;

-- RPC 2: Server-authoritative Store Purchase (atomic balance deduction + inventory grant)
create or replace function public.purchase_catalog_item(
  p_item_id text,
  p_category text,
  p_diamond_cost integer,
  p_coin_cost integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_diamonds integer;
  v_coins integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select diamonds, sun_coins into v_diamonds, v_coins
  from public.player_profiles
  where user_id = v_uid
  for update;

  if v_diamonds < p_diamond_cost or v_coins < p_coin_cost then
    return jsonb_build_object('success', false, 'reason', 'insufficient_funds');
  end if;

  perform set_config('app.allow_balance_mutation', 'true', true);

  update public.player_profiles
  set
    diamonds = diamonds - p_diamond_cost,
    sun_coins = sun_coins - p_coin_cost
  where user_id = v_uid;

  insert into public.player_inventory (user_id, item_id, category)
  values (v_uid, p_item_id, p_category)
  on conflict (user_id, item_id) do nothing;

  return jsonb_build_object('success', true, 'item_id', p_item_id);
end;
$$;

-- RPC 3: Server-Only Verified Diamond Purchase Webhook Handler
-- NOTE: Call this ONLY from a trusted backend / Edge Function (`POST /api/verify-purchase`)
-- using the Supabase `service_role` key AFTER verifying the Stripe/provider webhook signature!
create or replace function public.verify_diamond_purchase(
  p_order_id text,
  p_user_id uuid,
  p_provider text,
  p_bundle_id text,
  p_diamonds_credited integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Revoke execute from anon/authenticated below so ONLY service_role can call this function.
  insert into public.diamond_purchase_receipts (order_id, user_id, provider, bundle_id, diamonds_credited)
  values (p_order_id, p_user_id, p_provider, p_bundle_id, p_diamonds_credited)
  on conflict (order_id) do nothing;

  if not found then
    return jsonb_build_object('credited', false, 'reason', 'duplicate_order');
  end if;

  perform set_config('app.allow_balance_mutation', 'true', true);

  update public.player_profiles
  set diamonds = diamonds + p_diamonds_credited
  where user_id = p_user_id;

  return jsonb_build_object('credited', true, 'order_id', p_order_id, 'diamonds', p_diamonds_credited);
end;
$$;

revoke execute on function public.verify_diamond_purchase(text, uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.award_quest_reward(text, text, integer, integer, integer) to authenticated;
grant execute on function public.purchase_catalog_item(text, text, integer, integer) to authenticated;
