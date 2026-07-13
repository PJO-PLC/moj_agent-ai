import { GoogleGenAI, Modality } from '@google/genai';

// Generowanie obrazów bywa wolne (5-15 s) — daj zapas czasu
export const maxDuration = 30;

// Model obrazowy z Google AI Studio (Nano Banana 2 Lite) — darmowy w free tier,
// ten sam klucz API co reszta agenta.
const IMAGE_MODEL = 'gemini-3.1-flash-lite-image';

const ai = new GoogleGenAI({
  apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
});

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
    const response = await ai.models.generateContent({
      model: IMAGE_MODEL,
      contents: prompt,
      config: {
        responseModalities: [Modality.TEXT, Modality.IMAGE],
      },
    });

    const parts = response.candidates?.[0]?.content?.parts ?? [];

    let image: string | null = null;
    let text = '';

    for (const part of parts) {
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType ?? 'image/png';
        image = `data:${mime};base64,${part.inlineData.data}`;
      } else if (part.text) {
        text += part.text;
      }
    }

    if (!image) {
      return Response.json(
        {
          error:
            'Model nie zwrócił obrazu. Spróbuj innego opisu lub ponów za chwilę.',
        },
        { status: 500 }
      );
    }

    return Response.json({ image, text: text.trim() });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'nieznany błąd';
    return Response.json(
      { error: `Błąd generowania obrazu: ${message}` },
      { status: 500 }
    );
  }
}
