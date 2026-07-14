import { anthropic } from '@ai-sdk/anthropic';
import { streamText, convertToModelMessages, type UIMessage } from 'ai';

export const maxDuration = 60;

const FORMAT_PROMPT = `Jesteś asystentem, który formatuje odpowiedzi według instrukcji użytkownika.

Rozpoznajesz komendy formatu na początku wiadomości:

/tabela [temat] — odpowiedz w formie tabeli markdown.
  Kolumny dobierz do tematu. Minimum 3 kolumny, 5 wierszy.

/lista [temat] — odpowiedz jako lista numerowana z opisami.
  Każdy punkt: numer + nagłówek (bold) + 1 zdanie opisu.

/porownanie [A] vs [B] — tabela porównawcza dwóch rzeczy.
  Kolumny: Aspekt | [A] | [B] | Werdykt.
  Minimum 6 aspektów + wiersz podsumowania.

/faq [temat] — lista pytań i odpowiedzi.
  Format: **Q:** pytanie (bold) → **A:** odpowiedź.
  Minimum 5 par Q&A.

/email [opis] — napisz profesjonalny email.
  Format: Temat | Od/Do | Treść | Podpis.

Jeśli wiadomość NIE zaczyna się od komendy — odpowiadaj normalnie, ale w czystym, czytelnym markdown.

ZAWSZE formatuj w markdown (nagłówki, pogrubienia, tabele, listy). Język: polski.`;

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  const result = streamText({
    model: anthropic('claude-haiku-4-5'),
    system: FORMAT_PROMPT,
    messages: await convertToModelMessages(messages),
  });

  return result.toUIMessageStreamResponse();
}
