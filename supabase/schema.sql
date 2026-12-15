-- Deadlock JP Site: Supabase スキーマ
-- Supabase ダッシュボードの SQL Editor に貼り付けて実行してください。

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.builds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '無題のビルド',
  hero_id integer not null,
  -- セクション/アイテム/付与先/アビリティ順などをまとめたJSON
  data jsonb not null default '{}'::jsonb,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists builds_user_id_idx on public.builds (user_id);
create index if not exists builds_hero_id_idx on public.builds (hero_id);

alter table public.profiles enable row level security;
alter table public.builds enable row level security;

-- profiles: 本人のみ読み書き
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- builds: 本人のみ読み書き。is_public=true のものは誰でも読める (将来の共有用)
create policy "builds_select_own_or_public" on public.builds
  for select using (auth.uid() = user_id or is_public = true);
create policy "builds_insert_own" on public.builds
  for insert with check (auth.uid() = user_id);
create policy "builds_update_own" on public.builds
  for update using (auth.uid() = user_id);
create policy "builds_delete_own" on public.builds
  for delete using (auth.uid() = user_id);

-- 新規ユーザー登録時に profiles を自動作成
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- パッチノート翻訳待ちキュー (cron が新着公式告知を記録する場所)
create table if not exists public.patch_note_queue (
  gid text primary key,           -- Steam ニュースの gid
  title text not null,
  url text not null,
  published_at timestamptz,
  status text not null default 'pending',  -- pending | translated | skipped
  created_at timestamptz not null default now()
);
alter table public.patch_note_queue enable row level security;
-- 読み書きはサーバー側 (service role) のみ。ポリシーを作らないことで anon からは触れない。
