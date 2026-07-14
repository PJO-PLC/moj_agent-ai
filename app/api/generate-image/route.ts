// Generowanie obrazów bywa wolne — daj zapas czasu
export const maxDuration = 60;

// UWAGA: modele Claude (Anthropic) NIE generują obrazów — potrafią je tylko
// analizować (patrz /vision). Do generowania grafiki używamy więc darmowego,
// niezależnego serwisu Pollinations (bez klucza API), server-side.
async function generateWithPollinations(prompt: string) {
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
    prompt
  )}?width=768&height=768&nologo=true`;

  const res = await fetch(url, { signal: AbortSignal.timeout(50000) });
  if (!res.ok) {
    throw new Error(`Pollinations zwrócił status ${res.status}.`);
  }

  const mime = res.headers.get('content-type') ?? 'image/jpeg';
  const buffer = Buffer.from(await res.arrayBuffer());
  const base64 = buffer.toString('base64');

  return {
    image: `data:${mime};base64,${base64}`,
    text: 'Wygenerowano darmowym modelem (Pollinations).',
  };
}

export async function POST(req: Request) {
  let prompt: string;
  try {
    const body = await req.json();
    prompt = body?.prompt;
  } catch {
    return Response.json({ error: 'Nieprawidłowe body żądania.' }, { status: 400 });
  }

  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    return Response.json(
      { error: 'Podaj opis obrazu (pole prompt).' },
      { status: 400 }
    );
  }

  try {
    const result = await generateWithPollinations(prompt.trim());
    return Response.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'nieznany błąd';
    return Response.json(
      { error: `Nie udało się wygenerować obrazu: ${message}` },
      { status: 500 }
    );
  }
}
