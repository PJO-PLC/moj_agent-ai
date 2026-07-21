import { searchKnowledgeBase } from '@/lib/tools';

// Lekcja 6, W4: wyszukiwarka bazy wiedzy BEZ agenta (strona /knowledge) —
// ta sama logika co narzędzie searchKnowledge, więc wynik testu 1:1
// odpowiada temu, co zobaczy agent.
export async function POST(req: Request) {
  let query: string;
  try {
    const body = await req.json();
    query = body?.query;
  } catch {
    return Response.json({ error: 'Nieprawidłowe body żądania.' }, { status: 400 });
  }

  if (!query || typeof query !== 'string' || !query.trim()) {
    return Response.json({ error: 'Podaj zapytanie (pole query).' }, { status: 400 });
  }

  const result = await searchKnowledgeBase(query.trim());
  if ('error' in result) {
    return Response.json(result, { status: 500 });
  }
  return Response.json(result);
}
