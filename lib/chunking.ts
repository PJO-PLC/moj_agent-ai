// Lekcja 6, W2: dzielenie długiego tekstu na fragmenty (chunki) do RAG.
// Proste dzielenie po zdaniach — bez ML, wystarczy do dokumentów firmowych.

/**
 * Dzieli tekst na fragmenty ~chunkSize znaków, złożone z pełnych zdań.
 * Każdy nowy fragment zaczyna się od ~overlap znaków poprzedniego —
 * żeby model nie stracił kontekstu na granicy fragmentów.
 */
export function splitIntoChunks(text: string, chunkSize = 500, overlap = 50): string[] {
  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length === 0) return [];

  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length > chunkSize && current) {
      chunks.push(current);
      const tail = current.slice(-overlap).trim();
      current = tail ? `${tail} ${sentence}` : sentence;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);

  return chunks;
}
