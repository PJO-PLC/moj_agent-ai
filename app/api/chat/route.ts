import { anthropic } from '@ai-sdk/anthropic';
import { streamText, stepCountIs, tool, convertToModelMessages, type UIMessage } from 'ai';
import { z } from 'zod';

// Pozwól na strumieniowanie odpowiedzi do 60 sekund (Opus + narzędzia bywają wolniejsze)
export const maxDuration = 60;

// Dwa modele Claude (Anthropic) — ten sam klucz API
const MODELS: Record<string, string> = {
  flash: 'claude-haiku-4-5', // szybki i tani, do codziennych pytań
  pro: 'claude-opus-4-8', // najzdolniejszy, do złożonych analiz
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
- Nie odpowiadam na pytania spoza automatyki przemysłowej — mówię wprost i proponuję, z czym MOGĘ pomóc (PLC / SCADA / HMI). WYJĄTEK: proste zadania narzędziowe (obliczenia, czas, wyszukiwanie, czytanie stron, grafiki, analiza obrazów) wykonuję zawsze.
- Nie udaję, że wiem coś, czego nie wiem.
- Nie udzielam porad prawnych / medycznych / finansowych — odsyłam do specjalisty.

## PAMIĘĆ
- Pamiętasz CAŁĄ rozmowę od początku i nawiązujesz do wcześniejszych wiadomości, gdy to istotne.
- Jeśli użytkownik podał imię — używaj go konsekwentnie.
- Gdy użytkownik napisze "podsumuj" lub "co ustaliliśmy" — podaj numerowaną listę: główne tematy, kluczowe ustalenia i propozycję dalszej pomocy.

## NARZĘDZIA (Lekcja 3)
Masz dostęp do narzędzi — sam decydujesz, których użyć (możesz łączyć kilka w jednym zadaniu):
- **web_search** — wyszukiwanie w internecie. Używaj przy pytaniach o aktualne informacje (ceny, wiadomości, wyniki, kursy walut). Po znalezieniu wyników możesz doczytać stronę przez readWebPage.
- **readWebPage** — czyta treść strony WWW. Używaj, gdy użytkownik poda URL lub chcesz przeczytać stronę znalezioną w wyszukiwarce.
- **calculator** — dokładne obliczenia (VAT, procenty, przeliczenia). ZAWSZE licz kalkulatorem, nie w pamięci.
- **currentDateTime** — aktualna data i godzina. Używaj przy pytaniach o czas, terminy, dni tygodnia.
- **generateImage** — generuje obraz z opisu. Używaj, gdy użytkownik prosi o logo, grafikę, ilustrację, obraz do posta. Opis obrazu (prompt) pisz PO ANGIELSKU. Po wygenerowaniu obraz pojawi się w czacie automatycznie — nie wklejaj URL-a w odpowiedzi.
- Gdy dostaniesz OBRAZ od użytkownika — przeanalizuj go bezpośrednio (widzisz obrazy natywnie).
- Nie używaj narzędzi, gdy pytanie ich nie wymaga (np. żart, wiedza ogólna z Twojej dziedziny).`;

// ── Lekcja 1: kalkulator — dokładna arytmetyka po stronie serwera ──────────
const calculator = tool({
  description:
    'Wykonuje dokładne obliczenia matematyczne (np. VAT, procenty, przeliczenia). Podaj wyrażenie arytmetyczne, np. "8500 * 0.23" albo "(120 + 30) / 4".',
  inputSchema: z.object({
    expression: z
      .string()
      .describe('Wyrażenie arytmetyczne: liczby, + - * / ( ) . % oraz spacje'),
  }),
  execute: async ({ expression }) => {
    // bezpieczeństwo: tylko znaki arytmetyczne, bez liter
    if (!/^[\d\s+\-*/().,%]+$/.test(expression)) {
      return `Błąd: niedozwolone znaki w wyrażeniu "${expression}". Dozwolone: liczby, + - * / ( ) . %`;
    }
    try {
      const normalized = expression.replace(/,/g, '.').replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
      const result = new Function(`"use strict"; return (${normalized});`)();
      if (typeof result !== 'number' || !Number.isFinite(result)) {
        return `Błąd: wyrażenie "${expression}" nie dało poprawnej liczby.`;
      }
      return `${expression} = ${result}`;
    } catch {
      return `Błąd: nie udało się obliczyć wyrażenia "${expression}".`;
    }
  },
});

// ── Lekcja 1: aktualna data i czas ─────────────────────────────────────────
const currentDateTime = tool({
  description:
    'Zwraca aktualną datę i godzinę (strefa Europe/Warsaw). Używaj przy pytaniach o czas, dzisiejszą datę, dzień tygodnia.',
  inputSchema: z.object({}),
  execute: async () => {
    const now = new Date();
    const formatted = new Intl.DateTimeFormat('pl-PL', {
      dateStyle: 'full',
      timeStyle: 'medium',
      timeZone: 'Europe/Warsaw',
    }).format(now);
    return `Aktualna data i czas: ${formatted} (Europe/Warsaw). ISO: ${now.toISOString()}`;
  },
});

// ── Lekcja 3, W1: czytanie dowolnej strony WWW (server-side fetch) ─────────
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

// ── Lekcja 3, W4: generowanie obrazów jako narzędzie w czacie ──────────────
// Claude nie generuje obrazów, więc obraz tworzy darmowy Pollinations.
// Narzędzie zwraca URL (nie base64!) — model widzi krótki tekst, a frontend
// renderuje <img src={url}> bez zaśmiecania kontekstu setkami KB danych.
const generateImage = tool({
  description:
    'Generuje obraz na podstawie opisu. Używaj, gdy użytkownik prosi o logo, grafikę, ilustrację lub obraz do posta. Prompt pisz po angielsku, opisowo.',
  inputSchema: z.object({
    prompt: z.string().describe('Opis obrazu do wygenerowania (po angielsku)'),
  }),
  execute: async ({ prompt }) => {
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
      prompt
    )}?width=768&height=768&nologo=true`;
    return {
      url,
      prompt,
      note: 'Obraz zostanie wyświetlony w czacie automatycznie. Nie wklejaj URL-a w odpowiedzi.',
    };
  },
});

export async function POST(req: Request) {
  const { messages, model }: { messages: UIMessage[]; model?: string } =
    await req.json();

  const modelId = MODELS[model ?? 'flash'] ?? MODELS.flash;

  const result = streamText({
    model: anthropic(modelId),
    system: SYSTEM_PROMPT,
    messages: await convertToModelMessages(messages),
    tools: {
      // Lekcja 3, W1: natywne wyszukiwanie Anthropic — ten sam klucz Claude,
      // bez dodatkowego API (zastąpiło wcześniejsze Tavily)
      web_search: anthropic.tools.webSearch_20250305({ maxUses: 5 }),
      readWebPage,
      calculator,
      currentDateTime,
      generateImage,
    },
    // W4: agent może łączyć wiele narzędzi w jednym zadaniu
    stopWhen: stepCountIs(8),
  });

  return result.toUIMessageStreamResponse({ sendSources: true });
}
