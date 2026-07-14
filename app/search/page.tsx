'use client';

import { useChat } from '@ai-sdk/react';
import { useEffect, useRef, useState } from 'react';

// PrzykÅ‚adowe pytania startowe â€” wymagajÄ… aktualnych danych z internetu
const EXAMPLES = [
  'Jakie sÄ… najnowsze wiadomoÅ›ci o sztucznej inteligencji?',
  'Ile kosztuje iPhone 16 Pro w Polsce?',
  'Kto wygraÅ‚ ostatni mecz reprezentacji Polski?',
  'Jakie filmy sÄ… teraz w kinach?',
];

type MessagePart = { type: string; text?: string; url?: string; title?: string };

function messageText(message: { parts: MessagePart[] }) {
  return message.parts
    .map((part) => (part.type === 'text' ? part.text ?? '' : ''))
    .join('');
}

function messageSources(message: { parts: MessagePart[] }) {
  return message.parts.filter((part) => part.type === 'source-url');
}

export default function SearchPage() {
  const { messages, sendMessage, status, error } = useChat();
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const isLoading = status === 'submitted' || status === 'streaming';

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, status]);

  const ask = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;
    sendMessage({ text: trimmed });
    setInput('');
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    ask(input);
  };

  return (
    <main
      style={{
        maxWidth: 800,
        margin: '0 auto',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        padding: '0 16px',
      }}
    >
      {/* NagÅ‚Ã³wek */}
      <header style={{ padding: '20px 4px 12px', borderBottom: '1px solid #333' }}>
        <div style={{ fontSize: 22, fontWeight: 700 }}>ðŸŒ Agent z wyszukiwarkÄ…</div>
        <div style={{ fontSize: 13, color: '#888', marginTop: 4 }}>
          PrzeszukujÄ™ prawdziwy internet i czytam strony.
        </div>
      </header>

      {/* Lista wiadomoÅ›ci */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px 0',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {messages.length === 0 && (
          <div style={{ marginTop: 24, textAlign: 'center' }}>
            <p style={{ color: '#777', marginBottom: 16 }}>
              Napisz coÅ› albo wybierz przykÅ‚adowe pytanie:
            </p>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                justifyContent: 'center',
              }}
            >
              {EXAMPLES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => ask(q)}
                  style={{
                    background: '#1a1a2a',
                    border: '1px solid #333',
                    color: '#cfcfe0',
                    borderRadius: 999,
                    padding: '8px 14px',
                    fontSize: 13,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) => {
          const isUser = message.role === 'user';
          const text = messageText(message);
          const sources = messageSources(message);

          return (
            <div
              key={message.id}
              style={{
                alignSelf: isUser ? 'flex-end' : 'flex-start',
                maxWidth: '85%',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div
                style={{
                  background: isUser ? '#2a2a3a' : '#1a1a2a',
                  border: isUser ? 'none' : '1px solid #333',
                  borderRadius: 14,
                  padding: '10px 14px',
                  whiteSpace: 'pre-wrap',
                  lineHeight: 1.5,
                }}
              >
                {text}
              </div>

              {/* Cytowane ÅºrÃ³dÅ‚a â€” klikalne linki */}
              {sources.length > 0 && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    padding: '4px 2px',
                  }}
                >
                  <span style={{ fontSize: 11, color: '#888' }}>ðŸ”— Å¹rÃ³dÅ‚a:</span>
                  {sources.map((s, i) => (
                    <a
                      key={s.url ?? i}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        fontSize: 12,
                        color: '#7ab7ff',
                        textDecoration: 'none',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: '100%',
                      }}
                    >
                      {s.title || s.url}
                    </a>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {isLoading && (
          <div
            style={{
              alignSelf: 'flex-start',
              maxWidth: '85%',
              background: '#1a1a2a',
              border: '1px solid #333',
              borderRadius: 14,
              padding: '10px 14px',
              color: '#999',
              fontStyle: 'italic',
            }}
          >
            ðŸ”Ž Szukamâ€¦
          </div>
        )}

        {status === 'error' && (
          <div
            style={{
              alignSelf: 'stretch',
              background: '#3a1a1a',
              border: '1px solid #7a2a2a',
              borderRadius: 12,
              padding: '10px 14px',
              color: '#ffb4b4',
              fontSize: 13,
            }}
          >
            âš ï¸ Nie udaÅ‚o siÄ™ uzyskaÄ‡ odpowiedzi. SprÃ³buj ponownie za chwilÄ™ â€” sprawdÅº teÅ¼, czy w{' '}
            <code>.env.local</code> jest poprawny klucz <strong>ANTHROPIC_KEY</strong>{' '}
            (wyszukiwanie dziaÅ‚a natywnie przez Claude).
            {error?.message ? (
              <div style={{ marginTop: 6, color: '#c98a8a', fontSize: 11 }}>
                SzczegÃ³Å‚y: {error.message}
              </div>
            ) : null}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Pole input + przycisk */}
      <form
        onSubmit={handleSubmit}
        style={{
          display: 'flex',
          gap: 8,
          padding: '10px 0 20px',
          borderTop: '1px solid #333',
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Zapytaj o cokolwiek aktualnego..."
          style={{
            flex: 1,
            background: '#1a1a2a',
            border: '1px solid #333',
            borderRadius: 10,
            padding: '12px 14px',
            color: '#ededed',
            fontSize: 15,
            outline: 'none',
          }}
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          style={{
            background: isLoading || !input.trim() ? '#333' : '#0891b2',
            color: '#fff',
            border: 'none',
            borderRadius: 10,
            padding: '0 20px',
            fontSize: 15,
            fontWeight: 600,
            cursor: isLoading || !input.trim() ? 'not-allowed' : 'pointer',
          }}
        >
          WyÅ›lij
        </button>
      </form>
    </main>
  );
}

