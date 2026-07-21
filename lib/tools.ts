import { tool } from 'ai';
import { z } from 'zod';
import { supabase } from './supabase';
import { embedText } from './embeddings';

// ═══════════════════════════════════════════════════════════════════════════
// Lekcja 4, W1: centralny zestaw narzędzi agenta (10 sztuk).
// Lekcja 4, W3: każde narzędzie sieciowe ma timeout 5 s, walidację parametrów
// i zwraca czytelny { error } zamiast crashować.
// ═══════════════════════════════════════════════════════════════════════════

const FETCH_TIMEOUT_MS = 5000;

type FetchResult =
  | { ok: true; status: number; data: unknown }
  | { ok: false; status?: number; error: string };

// W3: wspólny fetch z timeoutem i obsługą błędów sieci / HTTP
async function fetchJson(url: string): Promise<FetchResult> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: `API zwróciło błąd ${res.status}. Sprawdź parametry.`,
      };
    }
    return { ok: true, status: res.status, data: await res.json() };
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return { ok: false, error: 'Timeout — serwer nie odpowiedział w 5 sekund. Spróbuj ponownie.' };
    }
    return {
      ok: false,
      error: `Błąd połączenia: ${err instanceof Error ? err.message : 'nieznany błąd'}`,
    };
  }
}

// ── NARZĘDZIE 1: calculator ────────────────────────────────────────────────
export const calculator = tool({
  description:
    'Oblicza wyrażenia matematyczne (VAT, procenty, przeliczenia walut). Używaj do KAŻDEGO dokładnego obliczenia, np. "15 * 247" albo "5000 / 4.28".',
  inputSchema: z.object({
    expression: z
      .string()
      .describe('Wyrażenie arytmetyczne: liczby, + - * / ( ) . % oraz spacje'),
  }),
  execute: async ({ expression }) => {
    // W3: filtr bezpieczeństwa — tylko arytmetyka, żadnego kodu
    if (/import|require|eval|process|fetch|[a-zA-Z_$]/.test(expression)) {
      return { error: `Wyrażenie zawiera niedozwolone znaki: "${expression}". Dozwolone: liczby, + - * / ( ) . %` };
    }
    if (!/^[\d\s+\-*/().,%]+$/.test(expression)) {
      return { error: `Wyrażenie zawiera niedozwolone znaki: "${expression}". Dozwolone: liczby, + - * / ( ) . %` };
    }
    try {
      const normalized = expression.replace(/,/g, '.').replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
      const result = new Function(`"use strict"; return (${normalized});`)();
      if (typeof result !== 'number' || !Number.isFinite(result)) {
        return { error: `Nie mogę obliczyć: "${expression}" — wynik nie jest poprawną liczbą.` };
      }
      return { expression, result };
    } catch {
      return { error: `Nie mogę obliczyć: "${expression}".` };
    }
  },
});

// ── NARZĘDZIE 2: currentDateTime ───────────────────────────────────────────
export const currentDateTime = tool({
  description:
    'Zwraca aktualną datę i czas (strefa Europe/Warsaw). Używaj przy pytaniach o czas, dzisiejszą datę, dzień tygodnia, terminy.',
  inputSchema: z.object({}),
  execute: async () => {
    const now = new Date();
    const dateTime = new Intl.DateTimeFormat('pl-PL', {
      dateStyle: 'full',
      timeStyle: 'medium',
      timeZone: 'Europe/Warsaw',
    }).format(now);
    const dayOfWeek = new Intl.DateTimeFormat('pl-PL', {
      weekday: 'long',
      timeZone: 'Europe/Warsaw',
    }).format(now);
    return { dateTime, dayOfWeek, timestamp: now.toISOString() };
  },
});

// ── NARZĘDZIE 3: getWeather (Open-Meteo, bez klucza) ───────────────────────
// Kody pogodowe WMO → polski opis
const WEATHER_CODES: Record<number, string> = {
  0: 'bezchmurnie ☀️',
  1: 'przeważnie bezchmurnie 🌤️',
  2: 'częściowe zachmurzenie ⛅',
  3: 'pochmurno ☁️',
  45: 'mgła 🌫️',
  48: 'mgła osadzająca szadź 🌫️',
  51: 'lekka mżawka 🌦️',
  53: 'mżawka 🌦️',
  55: 'gęsta mżawka 🌧️',
  61: 'lekki deszcz 🌧️',
  63: 'deszcz 🌧️',
  65: 'ulewny deszcz 🌧️',
  66: 'marznący deszcz 🧊',
  67: 'silny marznący deszcz 🧊',
  71: 'lekki śnieg 🌨️',
  73: 'śnieg 🌨️',
  75: 'intensywny śnieg ❄️',
  77: 'ziarna śniegu ❄️',
  80: 'przelotne opady 🌦️',
  81: 'przelotny deszcz 🌧️',
  82: 'gwałtowne ulewy ⛈️',
  85: 'przelotny śnieg 🌨️',
  86: 'intensywny przelotny śnieg ❄️',
  95: 'burza ⛈️',
  96: 'burza z gradem ⛈️',
  99: 'silna burza z gradem ⛈️',
};

export function weatherDescription(code: number | undefined) {
  return code != null ? WEATHER_CODES[code] ?? `kod pogody ${code}` : 'brak danych';
}

export const getWeather = tool({
  description:
    'Sprawdza AKTUALNĄ pogodę w podanym mieście (temperatura, wiatr, wilgotność). Dane na żywo z Open-Meteo.',
  inputSchema: z.object({
    city: z.string().describe('Nazwa miasta, np. "Warszawa", "Berlin"'),
  }),
  execute: async ({ city }) => {
    // W3: walidacja parametrów
    if (!city || !city.trim()) {
      return { error: 'Podaj nazwę miasta.' };
    }
    const geo = await fetchJson(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city.trim())}&count=1&language=pl`,
    );
    if (!geo.ok) return { error: geo.error };
    const place = (geo.data as { results?: Array<{ latitude: number; longitude: number; name: string; country?: string }> })
      .results?.[0];
    if (!place) {
      return { error: `Nie znalazłem miasta "${city}". Sprawdź pisownię.` };
    }
    const weather = await fetchJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code`,
    );
    if (!weather.ok) return { error: weather.error };
    const current = (weather.data as {
      current?: { temperature_2m: number; relative_humidity_2m: number; wind_speed_10m: number; weather_code: number };
    }).current;
    if (!current) return { error: `Brak danych pogodowych dla miasta "${city}".` };
    return {
      city: place.name,
      country: place.country ?? null,
      temperature: `${current.temperature_2m}°C`,
      humidity: `${current.relative_humidity_2m}%`,
      windSpeed: `${current.wind_speed_10m} km/h`,
      description: weatherDescription(current.weather_code),
      source: 'Open-Meteo',
    };
  },
});

// ── NARZĘDZIE 4: getExchangeRate (NBP, bez klucza) ─────────────────────────
export const getExchangeRate = tool({
  description:
    'Sprawdza aktualny średni kurs waluty do PLN z NBP (tabela A). Podaj 3-literowy kod, np. EUR, USD, GBP, CHF.',
  inputSchema: z.object({
    currency: z.string().describe('3-literowy kod waluty, np. "EUR", "USD"'),
  }),
  execute: async ({ currency }) => {
    const code = currency.trim().toUpperCase();
    // W3: walidacja parametrów
    if (!/^[A-Z]{3}$/.test(code)) {
      return { error: 'Podaj 3-literowy kod waluty (np. EUR, USD).' };
    }
    const res = await fetchJson(
      `https://api.nbp.pl/api/exchangerates/rates/a/${code}/?format=json`,
    );
    if (!res.ok) {
      if (res.status === 404) {
        return { error: `Waluta ${code} nie jest w tabeli NBP. Popularne: EUR, USD, GBP, CHF.` };
      }
      return { error: res.error };
    }
    const rate = (res.data as { rates?: Array<{ mid: number; effectiveDate: string }> }).rates?.[0];
    if (!rate) return { error: `NBP nie zwrócił kursu dla waluty ${code}.` };
    return { currency: code, rate: rate.mid, date: rate.effectiveDate, source: 'NBP' };
  },
});

// ── NARZĘDZIE 5: getHolidays (Nager.Date, bez klucza) ──────────────────────
export const getHolidays = tool({
  description:
    'Sprawdza święta państwowe w danym kraju na dany rok. Podaj 2-literowy kod kraju (np. PL, DE, US) i rok.',
  inputSchema: z.object({
    countryCode: z.string().describe('2-literowy kod kraju, np. "PL", "DE"'),
    year: z.number().describe('Rok, np. 2026'),
  }),
  execute: async ({ countryCode, year }) => {
    const code = countryCode.trim().toUpperCase();
    // W3: walidacja parametrów
    if (!/^[A-Z]{2}$/.test(code)) {
      return { error: 'Podaj 2-literowy kod kraju (np. PL, DE, US).' };
    }
    const res = await fetchJson(`https://date.nager.at/api/v3/publicholidays/${year}/${code}`);
    if (!res.ok) {
      if (res.status === 404) {
        return { error: `Nie znalazłem świąt dla kraju ${code}. Popularne: PL, DE, US, GB, FR.` };
      }
      return { error: res.error };
    }
    const holidays = res.data as Array<{ date: string; localName: string; name: string }>;
    if (!Array.isArray(holidays) || holidays.length === 0) {
      return { error: `Nie znalazłem świąt dla kraju ${code} na rok ${year}.` };
    }
    return {
      countryCode: code,
      year,
      holidays: holidays.slice(0, 15).map((h) => ({ date: h.date, localName: h.localName, name: h.name })),
      source: 'Nager.Date',
    };
  },
});

// ── NARZĘDZIE 6: searchWikipedia (bez klucza) ──────────────────────────────
export const searchWikipedia = tool({
  description:
    'Wyszukuje artykuł w polskiej Wikipedii i zwraca streszczenie. Używaj do informacji o miastach, pojęciach, osobach.',
  inputSchema: z.object({
    query: z.string().describe('Hasło do wyszukania, np. "Kraków"'),
  }),
  execute: async ({ query }) => {
    if (!query || !query.trim()) {
      return { error: 'Podaj hasło do wyszukania.' };
    }
    const q = query.trim();
    const direct = await fetchJson(
      `https://pl.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(q)}`,
    );
    if (direct.ok) {
      const page = direct.data as {
        title?: string;
        extract?: string;
        content_urls?: { desktop?: { page?: string } };
      };
      if (page.extract) {
        return {
          title: page.title ?? q,
          summary: page.extract.slice(0, 1000),
          url: page.content_urls?.desktop?.page ?? `https://pl.wikipedia.org/wiki/${encodeURIComponent(q)}`,
          source: 'Wikipedia',
        };
      }
    }
    // Fallback: pełnotekstowe wyszukiwanie, potem summary najlepszego trafienia
    const search = await fetchJson(
      `https://pl.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&format=json&srlimit=1`,
    );
    if (!search.ok) return { error: search.error };
    const hit = (search.data as { query?: { search?: Array<{ title: string }> } }).query?.search?.[0];
    if (!hit) return { error: `Nie znalazłem w Wikipedii hasła "${q}".` };
    const retry = await fetchJson(
      `https://pl.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title)}`,
    );
    if (!retry.ok) return { error: retry.error };
    const page = retry.data as { title?: string; extract?: string; content_urls?: { desktop?: { page?: string } } };
    return {
      title: page.title ?? hit.title,
      summary: (page.extract ?? '').slice(0, 1000) || 'Brak streszczenia.',
      url: page.content_urls?.desktop?.page ?? `https://pl.wikipedia.org/wiki/${encodeURIComponent(hit.title)}`,
      source: 'Wikipedia',
    };
  },
});

// ── NARZĘDZIA 7-8: saveNote / getNotes (pamięć agenta) ─────────────────────
type Note = { title: string; content: string; createdAt: string };

// globalThis — notatki przeżywają hot-reload w trybie dev
const store = globalThis as unknown as { __agentNotes?: Note[] };
const notes: Note[] = (store.__agentNotes ??= []);

export const saveNote = tool({
  description: 'Zapisuje notatkę w pamięci agenta. Używaj, gdy użytkownik prosi o zapisanie/zapamiętanie czegoś.',
  inputSchema: z.object({
    title: z.string().describe('Krótki tytuł notatki'),
    content: z.string().describe('Treść notatki'),
  }),
  execute: async ({ title, content }) => {
    if (!title.trim() || !content.trim()) {
      return { error: 'Podaj tytuł i treść notatki.' };
    }
    notes.push({ title: title.trim(), content: content.trim(), createdAt: new Date().toISOString() });
    return { saved: true, title: title.trim(), totalNotes: notes.length };
  },
});

export const getNotes = tool({
  description: 'Pobiera wszystkie notatki zapisane w pamięci agenta.',
  inputSchema: z.object({}),
  execute: async () => {
    if (notes.length === 0) {
      return { notes: [], info: 'Brak zapisanych notatek.' };
    }
    return { notes };
  },
});

// ── Lekcja 6, W3+W4: searchKnowledge — RAG, wyszukiwanie w bazie wiedzy ────
export type KnowledgeResult = {
  title: string;
  content: string;
  similarity: number;
  metadata: Record<string, unknown>;
  added_at: string | null;
};

export type KnowledgeSearchOutput =
  | { error: string }
  | { results: KnowledgeResult[]; total_found: number; source_documents: string[]; message?: string };

// Wspólna logika dla narzędzia agenta ORAZ endpointu /api/search-knowledge
// (wyszukiwarka na stronie /knowledge — test RAG bez agenta).
export async function searchKnowledgeBase(query: string): Promise<KnowledgeSearchOutput> {
  if (!query || !query.trim()) {
    return { error: 'Podaj zapytanie do wyszukania.' };
  }
  // Embedding pytania liczony TĄ SAMĄ metodą co przy zapisie w /upload
  // (lokalny hashing — patrz lib/embeddings.ts). Próg podobieństwa jest
  // niski (0.1, nie 0.5 jak przy prawdziwych embeddingach), bo pseudo-
  // embeddingi dają niższe podobieństwa kosinusowe — liczy się ranking.
  const embedding = embedText(query);
  const { data, error } = await supabase.rpc('match_documents', {
    query_embedding: embedding,
    match_threshold: 0.1,
    match_count: 5,
  });
  if (error) {
    return { error: `Błąd wyszukiwania w bazie wiedzy: ${error.message}` };
  }
  const rows =
    (data as Array<{
      id: string;
      title: string;
      content: string;
      metadata: Record<string, unknown> | null;
      similarity: number;
    }>) ?? [];

  if (rows.length === 0) {
    return {
      results: [],
      total_found: 0,
      source_documents: [],
      message: 'Nie znaleziono informacji w bazie wiedzy.',
    };
  }

  // W4: data dodania fragmentów (match_documents nie zwraca created_at)
  const dates = new Map<string, string>();
  const { data: dateRows } = await supabase
    .from('documents')
    .select('id, created_at')
    .in('id', rows.map((r) => r.id));
  for (const d of dateRows ?? []) dates.set(d.id, d.created_at);

  const results: KnowledgeResult[] = rows.map((r) => ({
    title: r.title,
    content: r.content,
    similarity: Math.round(r.similarity * 100) / 100,
    metadata: r.metadata ?? {},
    added_at: dates.get(r.id)?.slice(0, 10) ?? null,
  }));

  return {
    results,
    total_found: results.length,
    // W4: unikalne tytuły — agent wie, co zacytować w "📎 Źródło:"
    source_documents: [...new Set(results.map((r) => r.title))],
  };
}

export const searchKnowledge = tool({
  description:
    'Wyszukuje informacje w bazie wiedzy firmy (cenniki, FAQ, regulaminy, oferty). Używaj ZAWSZE gdy użytkownik pyta o: ceny, pakiety, koszty; procedury, regulaminy, warunki; FAQ, pytania o firmę/usługi; cokolwiek co może być w dokumentach firmowych.',
  inputSchema: z.object({
    query: z.string().describe('Pytanie użytkownika, np. "ile kosztuje pakiet premium"'),
  }),
  execute: async ({ query }) => searchKnowledgeBase(query),
});

// ── Z LEKCJI 3: readWebPage (z timeoutem i obsługą błędów — W3) ────────────
export const readWebPage = tool({
  description:
    'Pobiera i czyta zawartość strony internetowej. Używaj, gdy użytkownik poda URL lub chcesz doczytać stronę znalezioną w wyszukiwarce.',
  inputSchema: z.object({
    url: z.string().describe('Pełny adres URL strony do przeczytania'),
  }),
  execute: async ({ url }) => {
    if (!/^https?:\/\//i.test(url)) {
      return { error: 'Podaj pełny adres URL zaczynający się od http:// lub https://.' };
    }
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!res.ok) {
        return { error: `Strona zwróciła status ${res.status} ${res.statusText}.` };
      }
      const html = await res.text();
      const text = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
        .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return { url, content: text.slice(0, 3000) };
    } catch (err) {
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        return { error: `Timeout — strona ${url} nie odpowiedziała w 5 sekund. Spróbuj ponownie.` };
      }
      return { error: `Nie udało się wczytać strony ${url}: ${err instanceof Error ? err.message : 'nieznany błąd'}.` };
    }
  },
});

// ── Z LEKCJI 3: generateImage (Pollinations — Claude nie generuje obrazów) ──
export const generateImage = tool({
  description:
    'Generuje obraz na podstawie opisu. Używaj, gdy użytkownik prosi o logo, grafikę, ilustrację. Prompt pisz po angielsku, opisowo.',
  inputSchema: z.object({
    prompt: z.string().describe('Opis obrazu do wygenerowania (po angielsku)'),
  }),
  execute: async ({ prompt }) => {
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
      prompt,
    )}?width=768&height=768&nologo=true`;
    return {
      url,
      prompt,
      note: 'Obraz zostanie wyświetlony w czacie automatycznie. Nie wklejaj URL-a w odpowiedzi.',
    };
  },
});

// ── Pełny zestaw — importują go endpointy /api/chat, /api/react, /api/travel ─
export const agentTools = {
  calculator,
  currentDateTime,
  getWeather,
  getExchangeRate,
  getHolidays,
  searchWikipedia,
  saveNote,
  getNotes,
  searchKnowledge,
  readWebPage,
  generateImage,
};
