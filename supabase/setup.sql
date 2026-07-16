-- ═══════════════════════════════════════════════════════════════════════════
-- Lekcja 5, W1: tabele pamięci agenta (Supabase)
-- Jak użyć: Supabase Dashboard → SQL Editor → New query → wklej CAŁOŚĆ → Run.
-- Zastępuje ręczne klikanie w Table Editor z kroków 4-6 briefu.
-- RLS celowo WYŁĄCZONE (włączymy w Lekcji 7, zgodnie z kursem).
-- ═══════════════════════════════════════════════════════════════════════════

-- Krok 4: lista rozmów
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text,
  updated_at timestamptz not null default now()
);
alter table public.conversations disable row level security;

-- Krok 5: wiadomości w rozmowach
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  conversation_id uuid references public.conversations (id) on delete cascade,
  role text,
  content text
);
alter table public.messages disable row level security;

-- Krok 6: profil użytkownika
create table if not exists public.user_profiles (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text,
  preferences jsonb default '{}'::jsonb
);
alter table public.user_profiles disable row level security;

-- Indeks pod W2 (pobieranie wiadomości rozmowy po kolei)
create index if not exists messages_conversation_id_created_at_idx
  on public.messages (conversation_id, created_at);
