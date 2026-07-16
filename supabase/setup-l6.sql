-- ═══════════════════════════════════════════════════════════════════════════
-- Lekcja 6, W2: tabela `documents` (z W1) ma domyślnie włączone RLS —
-- blokuje to zapis z aplikacji (anon key). Wyłączamy, tak jak w Lekcji 5,
-- do czasu wprowadzenia logowania w L7.
-- Jak użyć: Supabase Dashboard → SQL Editor → New query → wklej → Run.
-- ═══════════════════════════════════════════════════════════════════════════

alter table public.documents disable row level security;

select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename = 'documents';
