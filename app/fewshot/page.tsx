'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useEffect, useRef, useState } from 'react';

// Przykładowe pojęcia — kliknięcie WPISUJE je do inputa
const CONCEPTS = [
  'Sztuczna inteligencja',
  'Agent AI',
  'Prompt',
  'Halucynacja AI',
  'RAG',
  'API',
];

function messageText(message: { parts: Array<{ type: string; text?: string }> }) {
  return message.parts
    .map((part) => (part.type === 'text' ? part.text ?? '' : ''))
    .join('');
}

export default function FewShotPage() {
  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({ api: '/api/fewshot' }),
  });
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const isLoading = status === 'submitted' || status === 'streaming';

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, status]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    sendMessage({ text: input });
    setInput('');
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
      {/* Nagłówek */}
      <header style={{ padding: '20px 4px 12px', borderBottom: '1px solid #333' }}>
        <div style={{ fontSize: 22, fontWeight: 700 }}>📚 Słownik AI</div>
        <div style={{ fontSize: 13, color: '#888', marginTop: 4 }}>
          Wyjaśniam trudne pojęcia prostym językiem.
        </div>
      </header>

      {/* Lista wiadomości */}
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
          <p style={{ color: '#777', textAlign: 'center', marginTop: 40 }}>
            Wpisz pojęcie lub kliknij jedno z przykładowych poniżej…
          </p>
        )}

        {messages.map((message) => {
          const isUser = message.role === 'user';
          const text = messageText(message);

          return (
            <div
              key={message.id}
              style={{
                alignSelf: isUser ? 'flex-end' : 'flex-start',
                maxWidth: '85%',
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
            Szukam w słowniku…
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
            ⚠️ Nie udało się uzyskać odpowiedzi.
            {error?.message ? (
              <div style={{ marginTop: 6, color: '#c98a8a', fontSize: 11 }}>
                Szczegóły: {error.message}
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
          padding: '10px 0 8px',
          borderTop: '1px solid #333',
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Wpisz pojęcie do wyjaśnienia..."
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
            background: isLoading || !input.trim() ? '#333' : '#0ea5e9',
            color: '#fff',
            border: 'none',
            borderRadius: 10,
            padding: '0 20px',
            fontSize: 15,
            fontWeight: 600,
            cursor: isLoading || !input.trim() ? 'not-allowed' : 'pointer',
          }}
        >
          Wyślij
        </button>
      </form>

      {/* Przykładowe pojęcia — wpisują tekst do inputa */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          padding: '4px 0 20px',
        }}
      >
        {CONCEPTS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setInput(c)}
            style={{
              background: '#1a1a2a',
              border: '1px solid #333',
              color: '#cfcfe0',
              borderRadius: 999,
              padding: '6px 12px',
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            {c}
          </button>
        ))}
      </div>
    </main>
  );
}
