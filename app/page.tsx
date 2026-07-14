'use client';

import { useChat } from '@ai-sdk/react';
import { useEffect, useRef, useState } from 'react';

// ── Lekcja 2, W1: przełącznik modeli AI (Claude / Anthropic) ─────────────
const MODELS = {
  flash: { label: 'Haiku', sub: 'szybki', emoji: '⚡', activeBg: '#2563eb', badgeBg: '#1e3a5f' },
  pro: { label: 'Opus', sub: 'zaawansowany', emoji: '🧠', activeBg: '#7c3aed', badgeBg: '#3a1e5f' },
} as const;

type ModelKey = keyof typeof MODELS;

// Przykładowe pytania z dziedziny agenta (ułatwiają start)
const EXAMPLES = [
  'Jak zrobić start/stop silnika w LAD na S7-1500?',
  'Czym różni się FB od FC w TIA Portal?',
  'Jak skonfigurować Profinet między dwoma PLC?',
  'Jak dodać alarm do wizualizacji w WinCC?',
];

function messageText(message: { parts: Array<{ type: string; text?: string }> }) {
  return message.parts
    .map((part) => (part.type === 'text' ? part.text ?? '' : ''))
    .join('');
}

export default function Page() {
  const { messages, sendMessage, status, setMessages, error } = useChat();
  const [input, setInput] = useState('');
  const [model, setModel] = useState<ModelKey>('flash');
  const [msgModels, setMsgModels] = useState<Record<string, ModelKey>>({});
  const [showContext, setShowContext] = useState(true);
  const [copied, setCopied] = useState(false);
  const lastSentModelRef = useRef<ModelKey>('flash');
  const endRef = useRef<HTMLDivElement>(null);

  const isLoading = status === 'submitted' || status === 'streaming';

  // Licznik wiadomości i przybliżony licznik tokenów (znaki / 4)
  const messageCount = messages.length;
  const charCount = messages.reduce((sum, m) => sum + messageText(m).length, 0);
  const tokenEstimate = Math.round(charCount / 4);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, status]);

  // Oznacz każdą odpowiedź AI modelem, którym została wygenerowana
  useEffect(() => {
    setMsgModels((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const m of messages) {
        if (m.role === 'assistant' && !next[m.id]) {
          next[m.id] = lastSentModelRef.current;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [messages]);

  const ask = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;
    lastSentModelRef.current = model;
    sendMessage({ text: trimmed }, { body: { model } });
    setInput('');
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    ask(input);
  };

  const newConversation = () => {
    setMessages([]);
    setMsgModels({});
  };

  const exportConversation = async () => {
    const text = messages
      .map((m) => `${m.role === 'user' ? 'User' : 'Agent'}: ${messageText(m)}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Skopiuj rozmowę ręcznie:', text);
    }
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
      {/* Nagłówek: imię + rola + opis */}
      <header style={{ padding: '20px 4px 12px', borderBottom: '1px solid #333' }}>
        <div style={{ fontSize: 22, fontWeight: 700 }}>
          ⚙️ Marcin — Automatyk PLC / SCADA
        </div>
        <div style={{ fontSize: 13, color: '#888', marginTop: 4 }}>
          Ekspert od automatyki przemysłowej. Zapytaj mnie o PLC Siemens (TIA Portal),
          SCADA / HMI (WinCC) lub sieci Profinet.
        </div>
      </header>

      {/* Panel: Kontekst rozmowy (zwijany) */}
      <div style={{ padding: '10px 4px', borderBottom: '1px solid #222' }}>
        <button
          type="button"
          onClick={() => setShowContext((v) => !v)}
          style={{
            background: 'none',
            border: 'none',
            color: '#aaa',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            padding: 0,
          }}
        >
          {showContext ? '▾' : '▸'} Kontekst rozmowy
        </button>

        {showContext && (
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 13, color: '#9a9aa8' }}>
              Wiadomości: <strong style={{ color: '#ededed' }}>{messageCount}</strong>{' '}
              | ~Tokeny: <strong style={{ color: '#ededed' }}>{tokenEstimate}</strong>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button
                type="button"
                onClick={exportConversation}
                disabled={messageCount === 0}
                style={{
                  background: '#1a1a2a',
                  border: '1px solid #333',
                  color: copied ? '#4ade80' : '#ccc',
                  borderRadius: 8,
                  padding: '6px 10px',
                  fontSize: 12,
                  cursor: messageCount === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                {copied ? '✓ Skopiowano!' : '📋 Eksportuj rozmowę'}
              </button>
              <button
                type="button"
                onClick={newConversation}
                disabled={messageCount === 0}
                style={{
                  background: '#1a1a2a',
                  border: '1px solid #333',
                  color: '#ccc',
                  borderRadius: 8,
                  padding: '6px 10px',
                  fontSize: 12,
                  cursor: messageCount === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                🗑 Nowa rozmowa
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Przełącznik modeli AI (nad czatem) */}
      <div style={{ display: 'flex', gap: 8, padding: '10px 0', borderBottom: '1px solid #222' }}>
        {(Object.keys(MODELS) as ModelKey[]).map((k) => {
          const active = model === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => setModel(k)}
              style={{
                flex: 1,
                background: active ? MODELS[k].activeBg : '#1a1a2a',
                color: active ? '#fff' : '#aaa',
                border: `1px solid ${active ? MODELS[k].activeBg : '#333'}`,
                borderRadius: 10,
                padding: '8px 10px',
                fontSize: 14,
                fontWeight: active ? 700 : 500,
                cursor: 'pointer',
              }}
            >
              {MODELS[k].emoji} {MODELS[k].label} ({MODELS[k].sub})
            </button>
          );
        })}
      </div>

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
          <div style={{ marginTop: 24, textAlign: 'center' }}>
            <p style={{ color: '#777', marginBottom: 16 }}>
              Napisz coś albo wybierz przykładowe pytanie:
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
          const usedModel = msgModels[message.id];

          return (
            <div
              key={message.id}
              style={{
                alignSelf: isUser ? 'flex-end' : 'flex-start',
                maxWidth: '85%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: isUser ? 'flex-end' : 'flex-start',
                gap: 4,
              }}
            >
              {/* Etykieta z użytym modelem — tylko przy odpowiedziach AI */}
              {!isUser && usedModel && (
                <span
                  style={{
                    fontSize: 11,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: MODELS[usedModel].badgeBg,
                    color: '#ddd',
                  }}
                >
                  {MODELS[usedModel].emoji} {MODELS[usedModel].label}
                </span>
              )}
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
            Myślę…
          </div>
        )}

        {/* Obsługa błędu (np. model Pro niedostępny na darmowym planie) */}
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
            ⚠️ Nie udało się uzyskać odpowiedzi. Sprawdź, czy w pliku <code>.env.local</code> jest
            poprawny klucz <strong>ANTHROPIC_API_KEY</strong>, albo spróbuj ponownie za chwilę.
            Możesz też przełączyć się na szybszy tryb <strong>⚡ Haiku</strong>.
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
          padding: '10px 0 20px',
          borderTop: '1px solid #333',
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Zadaj pytanie…"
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
            background: isLoading || !input.trim() ? '#333' : '#4a4aff',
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
    </main>
  );
}
