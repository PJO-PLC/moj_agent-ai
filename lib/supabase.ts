import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Lekcja 5, W2: klient Supabase — jeden dla całej aplikacji (przeglądarka).
// Klucze NEXT_PUBLIC_* są bezpieczne dla frontendu (anon key + RLS w L7).
//
// Lekcja 7, W2 (deploy Vercel): klient tworzony LENIWIE. Wcześniej createClient()
// był wołany przy imporcie modułu — jeśli brakowało NEXT_PUBLIC_SUPABASE_URL,
// cały build Vercela padał na "collect page data" z "supabaseUrl is required".
// Teraz klient powstaje dopiero przy pierwszym użyciu, a brak zmiennych daje
// jasny komunikat wskazujący DOKŁADNE nazwy do ustawienia w Vercelu.
let client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (client) return client;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      'Brak konfiguracji Supabase. W Vercel → Settings → Environment Variables ustaw ' +
        'zmienne o DOKŁADNYCH nazwach: NEXT_PUBLIC_SUPABASE_URL oraz ' +
        'NEXT_PUBLIC_SUPABASE_ANON_KEY (uwaga na prefiks NEXT_PUBLIC_), a następnie ' +
        'zrób Redeploy.',
    );
  }

  client = createClient(url, anonKey);
  return client;
}

// Proxy: zachowuje `import { supabase }` w całej apce, ale odracza utworzenie
// klienta (i odczyt zmiennych środowiskowych) do pierwszego realnego użycia.
export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop, receiver) {
    const real = getClient();
    const value = Reflect.get(real as object, prop, receiver);
    return typeof value === 'function' ? value.bind(real) : value;
  },
});
