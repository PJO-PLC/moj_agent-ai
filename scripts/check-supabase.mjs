// Lekcja 5, W1 krok 7: sprawdza, czy tabele istnieją w Supabase.
// Uruchom:  node scripts/check-supabase.mjs   (z katalogu projektu)
// Czyta klucze z .env.local — niczego nie wypisuje poza statusem tabel.
import { readFileSync } from 'node:fs';

const env = {};
for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+[A-Z0-9_]*)\s*=\s*(.*)\s*$/);
  if (m) env[m[1]] = m[2].trim();
}

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) {
  console.error('❌ Brak NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY w .env.local');
  process.exit(1);
}

const TABLES = ['conversations', 'messages', 'user_profiles'];
let allOk = true;

for (const table of TABLES) {
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${table}?select=id&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (res.ok) {
      const rows = await res.json();
      console.log(`✅ ${table} — istnieje (wierszy w próbce: ${rows.length})`);
    } else {
      const body = await res.text();
      console.log(`❌ ${table} — HTTP ${res.status}: ${body.slice(0, 140)}`);
      allOk = false;
    }
  } catch (err) {
    console.log(`❌ ${table} — błąd połączenia: ${err.message}`);
    allOk = false;
  }
}

console.log(
  allOk
    ? '\n🎉 Wszystkie 3 tabele gotowe — Lekcja 5 W1 kompletna.'
    : '\n⚠️ Brakuje tabel — wklej supabase/setup.sql w Supabase Dashboard → SQL Editor → Run.',
);
process.exit(allOk ? 0 : 1);
