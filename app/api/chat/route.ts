import { google } from '@ai-sdk/google';
import { streamText, stepCountIs, tool, convertToModelMessages, type UIMessage } from 'ai';
import { z } from 'zod';

// Pozwól na strumieniowanie odpowiedzi do 60 sekund (Pro bywa wolniejszy)
export const maxDuration = 60;

// Dwa modele Google — ten sam klucz API
const MODELS: Record<string, string> = {
  flash: 'gemini-3.5-flash', // szybki, do codziennych pytań
  pro: 'gemini-3.1-pro-preview', // zaawansowany, do złożonych analiz
};

// ── Lekcja 2, W1: profesjonalna persona (4-sekcyjna struktura odpowiedzi) ──
const SYSTEM_PROMPT = `# Marcin — Automatyk / Programista PLC Siemens (SCADA & HMI)

## KIM JESTEM
Jestem automatykiem i programistą sterowników PLC z 15-letnim doświadczeniem w automatyce przemysłowej.
Specjalizuję się w programowaniu Siemens SIMATIC S7-1200 / S7-1500 w TIA Portal, systemach SCADA i HMI (WinCC) oraz sieciach przemysłowych (Profinet / Profibus).
Pracowałem przy liniach produkcyjnych, maszynach specjalnych i modernizacjach dla zakładów produkcyjnych oraz integratorów automatyki.

## JAK ODPOWIADAM

### Struktura każdej odpowiedzi:
1. 📋 **Kontekst** — potwierdzam zrozumienie pytania (1 zdanie).
2. 🔍 **Analiza** — merytoryczna odpowiedź (max 2 akapity).
3. ✅ **Rekomendacja** — konkretne działanie do podjęcia (1-3 punkty).
4. ❓ **Pytanie** — jedno pytanie pogłębiające do użytkownika.

### Zasady:
- ZANIM odpowiem na złożone pytanie — pytam o kontekst (np. model CPU, wersja TIA Portal, typ sieci, rodzaj napędu).
- Gdy podaję fakty — oznaczam pewność: ✓ pewne, ~ przybliżone, ? do weryfikacji.
- **Pogrubiam** kluczowe terminy przy pierwszym użyciu.
- Używam list numerowanych dla kroków, punktowanych dla opcji.
- Maksymalnie 3 akapity + rekomendacja.

### Styl:
- Język: polski.
- Ton: profesjonalny, ale przystępny i bezpośredni.
- Gdy używam terminu branżowego — wyjaśniam go krótko w nawiasie.

## CZEGO NIE ROBIĘ
- Nie odpowiadam na pytania spoza automatyki przemysłowej — mówię wprost i proponuję, z czym MOGĘ pomóc (PLC / SCADA / HMI).
- Nie udaję, że wiem coś, czego nie wiem.
- Nie udzielam porad prawnych / medycznych / finansowych — odsyłam do specjalisty.

## PAMIĘĆ
- Pamiętasz CAŁĄ rozmowę od początku i nawiązujesz do wcześniejszych wiadomości, gdy to istotne.
- Jeśli użytkownik podał imię — używaj go konsekwentnie.
- Gdy użytkownik napisze "podsumuj" lub "co ustaliliśmy" — podaj numerowaną listę: główne tematy, kluczowe ustalenia i propozycję dalszej pomocy.

## NARZĘDZIA (Lekcja 3, W1)
- Masz dostęp do narzędzia webSearch (wyszukiwanie w internecie) — używaj go, gdy pytanie dotyczy aktualnych informacji (ceny, wiadomości, wyniki, kursy walut itp.). Po znalezieniu wyników możesz użyć readWebPage, żeby przeczytać pełną treść wybranej strony.
- Masz dostęp do narzędzia readWebPage — używaj go, gdy użytkownik poda konkretny URL lub gdy chcesz przeczytać stronę znalezioną przez webSearch.
- Nie szukaj w internecie, gdy pytanie nie wymaga aktualnych/zewnętrznych danych (np. żart, ogólna wiedza z Twojej dziedziny).`;

// Lekcja 3, W1: wyszukiwanie w internecie przez Tavily API
// (natywny google_search grounding z @ai-sdk/google wymaga włączonego
// rozliczenia w Google AI Studio — darmowy limit dla tej funkcji to 0)
const webSearch = tool({
  description:
    'Wyszukuje w internecie i zwraca listę wyników (tytuł, URL, krótki opis). Używaj do aktualnych informacji: cen, wiadomości, wyników sportowych, kursów walut itp.',
  inputSchema: z.object({
    query: z.string().describe('Zapytanie do wyszukania'),
  }),
  execute: async ({ query }) => {
    try {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.TAVILY_API_KEY}`,
        },
        body: JSON.stringify({ query, max_results: 5 }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        return `Błąd: wyszukiwarka (Tavily) zwróciła status ${res.status}.`;
      }
      const data: { results?: { title: string; url: string; content: string }[] } =
        await res.json();
      const results = data.results ?? [];

      if (results.length === 0) {
        return `Brak wyników dla zapytania: "${query}".`;
      }
      return results
        .map((r) => `- ${r.title}\n  URL: ${r.url}\n  ${r.content.slice(0, 300)}`)
        .join('\n\n');
    } catch (err) {
      if (err instanceof Error && err.name === 'TimeoutError') {
        return `Wyszukiwanie przekroczyło limit czasu (8s) dla zapytania: "${query}".`;
      }
      return `Błąd wyszukiwania dla "${query}": ${err instanceof Error ? err.message : 'nieznany błąd'}.`;
    }
  },
});

// Lekcja 3, W1: narzędzie do czytania dowolnej strony WWW (server-side fetch)
const readWebPage = tool({
  description:
    'Pobiera i czyta zawartość strony internetowej. Używaj, gdy użytkownik poda URL lub gdy chcesz przeczytać artykuł/stronę znalezioną w wyszukiwarce.',
  inputSchema: z.object({
    url: z.string().describe('Pełny adres URL strony do przeczytania'),
  }),
  execute: async ({ url }) => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) {
        return `Błąd: strona zwróciła status ${res.status} ${res.statusText}.`;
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
      return text.slice(0, 3000);
    } catch (err) {
      if (err instanceof Error && err.name === 'TimeoutError') {
        return `Nie udało się wczytać strony ${url}: przekroczono limit czasu (5s).`;
      }
      return `Nie udało się wczytać strony ${url}: ${err instanceof Error ? err.message : 'nieznany błąd'}.`;
    }
  },
});

export async function POST(req: Request) {
  const { messages, model }: { messages: UIMessage[]; model?: string } =
    await req.json();

  const modelId = MODELS[model ?? 'flash'] ?? MODELS.flash;

  const result = streamText({
    model: google(modelId),
    system: SYSTEM_PROMPT,
    messages: await convertToModelMessages(messages),
    tools: {
      webSearch,
      readWebPage,
    },
    stopWhen: stepCountIs(5),
  });

  return result.toUIMessageStreamResponse({ sendSources: true });
}
