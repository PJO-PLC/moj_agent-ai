import { createClient } from '@supabase/supabase-js';

// Lekcja 5, W2: klient Supabase — jeden dla całej aplikacji (przeglądarka).
// Klucze NEXT_PUBLIC_* są bezpieczne dla frontendu (anon key + RLS w L7).
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);
