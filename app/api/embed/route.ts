import { embedText } from '@/lib/embeddings';

// Lekcja 6, W2: endpoint generujący embedding dla dowolnego tekstu.
// Liczony lokalnie (patrz lib/embeddings.ts) — brak sieci, brak zewnętrznego klucza.
export async function POST(req: Request) {
  let text: string;
  try {
    const body = await req.json();
    text = body?.text;
  } catch {
    return Response.json({ error: 'Nieprawidłowe body żądania.' }, { status: 400 });
  }

  if (!text || typeof text !== 'string' || !text.trim()) {
    return Response.json({ error: 'Podaj tekst do zembedowania (pole text).' }, { status: 400 });
  }

  return Response.json({ embedding: embedText(text) });
}
