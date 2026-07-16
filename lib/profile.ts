import { tool } from 'ai';
import { z } from 'zod';
import { supabase } from './supabase';

// ═══════════════════════════════════════════════════════════════════════════
// Lekcja 5, W3: personalizacja — profil użytkownika w tabeli user_profiles.
// Do L7 (logowanie) użytkownika identyfikuje UUID z localStorage przeglądarki.
// ═══════════════════════════════════════════════════════════════════════════

export type UserProfile = {
  name: string | null;
  preferences: Record<string, string>;
};

// Pobiera profil po userId (server-side, przy każdym żądaniu czatu)
export async function getProfile(userId: string): Promise<UserProfile | null> {
  const { data, error } = await supabase
    .from('user_profiles')
    .select('name, preferences')
    .eq('id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    name: data.name ?? null,
    preferences: (data.preferences as Record<string, string>) ?? {},
  };
}

// Fragment system promptu zależny od tego, czy znamy użytkownika
export function personalizationPrompt(profile: UserProfile | null): string {
  if (profile?.name) {
    const prefs = Object.entries(profile.preferences ?? {});
    const prefsText =
      prefs.length > 0
        ? `\nZnane preferencje użytkownika: ${prefs.map(([k, v]) => `${k} = ${v}`).join(', ')}. Wykorzystuj je naturalnie w rozmowie.`
        : '';
    return `\n\n## UŻYTKOWNIK (Lekcja 5, W3)
Użytkownik ma na imię ${profile.name}. Zwracaj się do niego po imieniu.
Bądź ciepły i personalny — to Twój stały użytkownik.${prefsText}
Gdy użytkownik wspomni o swoich upodobaniach (jedzenie, miasto, hobby) — zapisz je narzędziem saveUserPreference.`;
  }
  return `\n\n## UŻYTKOWNIK (Lekcja 5, W3)
To nowy użytkownik — nie znasz jeszcze jego imienia.
Na początku pierwszej rozmowy przedstaw się krótko i zapytaj, jak ma na imię.
Gdy poda imię — NATYCHMIAST użyj narzędzia saveUserName, żeby je zapamiętać.
Gdy wspomni o swoich upodobaniach — zapisz je narzędziem saveUserPreference.`;
}

// Narzędzia profilu — closure na userId (opcja A z briefu)
export function profileTools(userId: string) {
  // Model potrafi wywołać kilka saveUserPreference RÓWNOLEGLE w jednym kroku.
  // Read-merge-write bez kolejki gubi wpisy (lost update) — serializujemy.
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    const next = queue.then(job, job);
    queue = next.catch(() => undefined);
    return next;
  };
  const saveUserName = tool({
    description:
      'Zapisuje imię użytkownika w jego profilu. Wywołaj ZAWSZE, gdy użytkownik poda swoje imię (np. "mam na imię Paweł", "jestem Anna").',
    inputSchema: z.object({
      name: z.string().describe('Imię użytkownika, np. "Paweł"'),
    }),
    execute: async ({ name }) => {
      const trimmed = name.trim();
      if (!trimmed) return { error: 'Imię nie może być puste.' };
      const { error } = await supabase
        .from('user_profiles')
        .update({ name: trimmed })
        .eq('id', userId);
      if (error) return { error: `Nie udało się zapisać imienia: ${error.message}` };
      return { saved: true, name: trimmed };
    },
  });

  const saveUserPreference = tool({
    description:
      'Zapisuje preferencję użytkownika (klucz + wartość), np. ulubione_jedzenie="pizza", miasto="Kraków", hobby="narty". Wywołuj, gdy użytkownik wspomni o swoich upodobaniach.',
    inputSchema: z.object({
      key: z.string().describe('Nazwa preferencji, np. "ulubione_jedzenie", "miasto", "hobby"'),
      value: z.string().describe('Wartość, np. "pizza", "Kraków"'),
    }),
    execute: async ({ key, value }) =>
      enqueue(async () => {
        if (!key.trim() || !value.trim()) return { error: 'Podaj klucz i wartość preferencji.' };
        // read-merge-write: dopisujemy do JSONB, nie nadpisujemy całości
        const { data, error: readError } = await supabase
          .from('user_profiles')
          .select('preferences')
          .eq('id', userId)
          .maybeSingle();
        if (readError) return { error: `Nie udało się odczytać profilu: ${readError.message}` };
        const preferences = {
          ...((data?.preferences as Record<string, string>) ?? {}),
          [key.trim()]: value.trim(),
        };
        const { error } = await supabase
          .from('user_profiles')
          .update({ preferences })
          .eq('id', userId);
        if (error) return { error: `Nie udało się zapisać preferencji: ${error.message}` };
        return { saved: true, key: key.trim(), value: value.trim(), preferences };
      }),
  });

  return { saveUserName, saveUserPreference };
}
