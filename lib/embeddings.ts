// ═══════════════════════════════════════════════════════════════════════════
// Lekcja 6, W2: "embeddingi" bez zewnętrznego klucza.
//
// Anthropic (Claude) nie ma API do embeddingów — tylko Google/Voyage/OpenAI
// mają modele embeddingowe. Zamiast dokładać kolejny klucz (poza ANTHROPIC_KEY),
// liczymy wektor LOKALNIE metodą "feature hashing" (hashing trick): każde słowo
// trafia (przez hash) do jednego z 768 koszyków wektora, ze znakiem +/- z
// drugiego hasha — to standardowa technika sparse random projection.
//
// WAŻNE — to NIE jest prawdziwy embedding semantyczny (jak text-embedding-004
// czy Voyage). Nie rozumie synonimów ani parafraz — łapie tylko WSPÓLNE SŁOWA
// między pytaniem a dokumentem. Do demo/kursu wystarczy: "Ile kosztuje Premium?"
// trafi dokument zawierający słowo "Premium". Wymiar 768 dobrany celowo, żeby
// pasować do istniejącej kolumny `documents.embedding vector(768)` z W1.
// ═══════════════════════════════════════════════════════════════════════════

const DIMENSIONS = 768;

// Najczęstsze polskie/angielskie słowa funkcyjne — pomijamy je, żeby nie
// zdominowały wektora (inaczej każdy dokument byłby "podobny" przez same "i", "w", "the").
const STOPWORDS = new Set([
  'i', 'w', 'z', 'o', 'a', 'na', 'do', 'nie', 'to', 'jest', 'są', 'oraz', 'dla',
  'jak', 'co', 'czy', 'mam', 'ma', 'że', 'się', 'ale', 'lub', 'to', 'ten', 'ta',
  'te', 'ich', 'go', 'ją', 'być', 'przez', 'po', 'za', 'od', 'u', 'we', 'ze',
  'the', 'a', 'an', 'is', 'are', 'to', 'of', 'in', 'on', 'for', 'and', 'or', 'it',
]);

// Prosty, szybki 32-bitowy hash łańcucha (wariant FNV-1a) — deterministyczny,
// bez zależności zewnętrznych.
function fnv1a(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function tokenize(text: string): string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

/**
 * Liczy lokalny, deterministyczny wektor 768-wymiarowy dla tekstu.
 * Ten sam tekst → zawsze ten sam wektor (idempotentne, bez sieci).
 */
export function embedText(text: string): number[] {
  const vector = new Array(DIMENSIONS).fill(0);
  const tokens = tokenize(text);

  for (const token of tokens) {
    const h1 = fnv1a(token);
    const h2 = fnv1a(`${token}#sign`);
    const index = h1 % DIMENSIONS;
    const sign = h2 % 2 === 0 ? 1 : -1;
    vector[index] += sign;
  }

  // L2-normalizacja — pgvector liczy podobieństwo kosinusowe (`<=>`),
  // znormalizowane wektory dają stabilniejsze i porównywalne wyniki.
  const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0));
  if (norm === 0) return vector;
  return vector.map((v) => v / norm);
}
