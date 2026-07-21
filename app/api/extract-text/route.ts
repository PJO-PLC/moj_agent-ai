import { anthropic } from '@/lib/anthropic';
import { generateText } from 'ai';

// Lekcja 6, W2+: OCR dla bazy wiedzy — Claude natywnie czyta PDF-y i obrazy
// (ten sam klucz ANTHROPIC_KEY). Skan/zdjęcie/PDF → czysty tekst, który
// trafia do textarea na /upload do przejrzenia przed zapisem do RAG-a.

export const maxDuration = 60;

const ACCEPTED_IMAGES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const MAX_BYTES = 15 * 1024 * 1024; // 15 MB (limit Anthropic dla PDF to 32 MB)

const OCR_PROMPT = `Przepisz CAŁY tekst z załączonego dokumentu.

Zasady:
- Przepisuj wiernie, słowo w słowo — nie streszczaj, nie komentuj, nie tłumacz.
- Zachowaj strukturę: nagłówki, akapity, listy, numerację.
- Tabele przepisz jako czytelny tekst (wiersz po wierszu).
- Jeśli fragment jest nieczytelny, oznacz go jako [nieczytelne].
- Zwróć WYŁĄCZNIE przepisany tekst — bez wstępu i podsumowania.`;

export async function POST(req: Request) {
  let file: string;
  let mediaType: string;
  try {
    const body = await req.json();
    file = body?.file;
    mediaType = body?.mediaType;
  } catch {
    return Response.json({ error: 'Nieprawidłowe body żądania.' }, { status: 400 });
  }

  if (!file || typeof file !== 'string' || !file.startsWith('data:')) {
    return Response.json({ error: 'Prześlij plik jako data URL (pole file).' }, { status: 400 });
  }
  const isPdf = mediaType === 'application/pdf';
  if (!isPdf && !ACCEPTED_IMAGES.includes(mediaType)) {
    return Response.json(
      { error: 'Obsługiwane formaty: PDF, PNG, JPG, GIF, WEBP.' },
      { status: 400 },
    );
  }
  // Data URL: base64 jest ~4/3 rozmiaru pliku
  if (file.length > (MAX_BYTES * 4) / 3) {
    return Response.json({ error: 'Plik jest za duży (max 15 MB).' }, { status: 400 });
  }

  try {
    const { text } = await generateText({
      model: anthropic('claude-haiku-4-5'),
      messages: [
        {
          role: 'user',
          content: [
            isPdf
              ? { type: 'file' as const, data: file, mediaType: 'application/pdf' }
              : { type: 'image' as const, image: file },
            { type: 'text' as const, text: OCR_PROMPT },
          ],
        },
      ],
    });

    if (!text.trim()) {
      return Response.json({ error: 'Nie udało się odczytać tekstu z pliku.' }, { status: 422 });
    }
    return Response.json({ text: text.trim() });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'nieznany błąd';
    return Response.json({ error: `Błąd odczytu dokumentu: ${message}` }, { status: 500 });
  }
}
