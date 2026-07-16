import { supabase } from '@/lib/supabase';
import { splitIntoChunks } from '@/lib/chunking';
import { embedText } from '@/lib/embeddings';

export const maxDuration = 60;

// Lekcja 6, W2: dzieli dokument na fragmenty, liczy embedding dla każdego
// i zapisuje w Supabase (tabela `documents`, z W1). Fragmenty przetwarzane
// SEKWENCYJNIE (nie równolegle) — a odpowiedź to strumień NDJSON, żeby
// interfejs mógł pokazywać "Przetwarzam fragment X z Y..." na żywo.
export async function POST(req: Request) {
  let title: string;
  let content: string;
  try {
    const body = await req.json();
    title = body?.title;
    content = body?.content;
  } catch {
    return Response.json({ error: 'Nieprawidłowe body żądania.' }, { status: 400 });
  }

  if (!title || typeof title !== 'string' || !title.trim()) {
    return Response.json({ error: 'Podaj tytuł dokumentu.' }, { status: 400 });
  }
  if (!content || typeof content !== 'string' || !content.trim()) {
    return Response.json({ error: 'Podaj treść dokumentu.' }, { status: 400 });
  }

  const chunks = splitIntoChunks(content.trim());
  if (chunks.length === 0) {
    return Response.json({ error: 'Nie udało się podzielić dokumentu na fragmenty.' }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const trimmedTitle = title.trim();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(JSON.stringify(obj) + '\n'));

      let saved = 0;
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const embedding = embedText(chunk);
        const { error } = await supabase.from('documents').insert({
          title: trimmedTitle,
          content: chunk,
          embedding,
          metadata: { source: trimmedTitle, chunk_index: i, total_chunks: chunks.length },
        });

        if (error) {
          send({ type: 'error', index: i, total: chunks.length, message: error.message });
          break;
        }
        saved += 1;
        send({ type: 'progress', index: i + 1, total: chunks.length });
      }

      send({ type: 'done', success: saved === chunks.length, chunks_saved: saved, total: chunks.length });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' },
  });
}
