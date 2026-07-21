'use client';

import { useChat } from '@ai-sdk/react';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';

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

// Lekcja 6, W4: linie "📎 Źródło: ..." wyciągamy z treści i renderujemy
// jako osobny, wyróżniony element pod odpowiedzią.
function splitSources(text: string): { body: string; sources: string[] } {
  const lines = text.split('\n');
  const sources = lines.filter((l) => l.trim().startsWith('📎'));
  const body = lines
    .filter((l) => !l.trim().startsWith('📎'))
    .join('\n')
    .trim();
  return { body, sources };
}

// Lekcja 5, W4: strona /history linkuje tu przez ?conversation=ID ("Kontynuuj
// rozmowę"). useSearchParams wymaga granicy Suspense w App Routerze.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <ChatPage />
    </Suspense>
  );
}

function ChatPage() {
  const searchParams = useSearchParams();
  const requestedConversationId = searchParams.get('conversation');

  // ── Lekcja 5, W3: identyfikacja użytkownika (do L7 bez logowania) ────────
  // UUID w localStorage + rekord w user_profiles (imię uzupełni agent toolem).
  const userIdRef = useRef<string | null>(null);
  const ensureUserId = (): string => {
    if (userIdRef.current) return userIdRef.current;
    let id = localStorage.getItem('user_id');
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem('user_id', id);
    }
    userIdRef.current = id;
    return id;
  };

  // ── Lekcja 5, W2: pamięć trwała — rozmowa żyje w Supabase, nie w RAM ─────
  const [historyLoading, setHistoryLoading] = useState(true);
  const convIdRef = useRef<string | null>(null);
  // Guard: gdy user wyśle 2 wiadomości zanim insert się skończy — jeden rekord
  const convPromiseRef = useRef<Promise<string | null> | null>(null);

  // Nowa rozmowa powstaje przy PIERWSZEJ wiadomości (tytuł = jej początek)
  const ensureConversation = (firstText: string): Promise<string | null> => {
    if (convIdRef.current) return Promise.resolve(convIdRef.current);
    if (!convPromiseRef.current) {
      convPromiseRef.current = (async () => {
        const { data, error } = await supabase
          .from('conversations')
          .insert({ title: firstText.slice(0, 50) })
          .select('id')
          .single();
        if (error || !data) return null;
        convIdRef.current = data.id as string;
        return data.id as string;
      })();
    }
    return convPromiseRef.current;
  };

  // Zapis wiadomości w tle (nie blokuje UI) + odświeżenie updated_at rozmowy
  const persistMessage = async (role: 'user' | 'assistant', content: string) => {
    if (!content.trim()) return;
    const conversationId = await ensureConversation(content);
    if (!conversationId) return;
    await supabase.from('messages').insert({ conversation_id: conversationId, role, content });
    await supabase
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', conversationId);
  };

  const { messages, sendMessage, status, setMessages, error } = useChat({
    // Odpowiedź agenta zapisujemy, gdy stream się zakończy
    onFinish: ({ message, isError }) => {
      if (!isError) void persistMessage('assistant', messageText(message));
    },
  });
  const [input, setInput] = useState('');
  const [model, setModel] = useState<ModelKey>('flash');
  const [msgModels, setMsgModels] = useState<Record<string, ModelKey>>({});
  const [showContext, setShowContext] = useState(true);
  const [copied, setCopied] = useState(false);
  const lastSentModelRef = useRef<ModelKey>('flash');
  const endRef = useRef<HTMLDivElement>(null);

  // Po odświeżeniu strony (F5): profil użytkownika + ostatnia aktywna rozmowa
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // W3: upewnij się, że użytkownik ma rekord w user_profiles
        const userId = ensureUserId();
        await supabase
          .from('user_profiles')
          .upsert({ id: userId }, { onConflict: 'id', ignoreDuplicates: true });

        // W4: "Kontynuuj rozmowę" z /history żąda konkretnego ID;
        // bez tego wczytujemy po prostu ostatnio aktywną rozmowę.
        const conv = requestedConversationId
          ? { id: requestedConversationId }
          : await supabase
              .from('conversations')
              .select('id')
              .order('updated_at', { ascending: false })
              .limit(1)
              .maybeSingle()
              .then((r) => r.data);
        if (!conv || cancelled) return;
        convIdRef.current = conv.id;
        const { data: msgs } = await supabase
          .from('messages')
          .select('id, role, content')
          .eq('conversation_id', conv.id)
          .order('created_at', { ascending: true });
        if (msgs && msgs.length > 0 && !cancelled) {
          setMessages(
            msgs.map((m) => ({
              id: m.id,
              role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
              parts: [{ type: 'text' as const, text: m.content ?? '' }],
            })),
          );
        }
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    // W3: userId w body — serwer dociąga profil i personalizuje prompt
    sendMessage({ text: trimmed }, { body: { model, userId: ensureUserId() } });
    // W2: zapis do Supabase w tle — UI nie czeka na bazę
    void persistMessage('user', trimmed);
    setInput('');
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    ask(input);
  };

  // W2: "+ Nowa rozmowa" — czyści chat i odpina conversation_id;
  // nowy rekord w conversations powstanie przy pierwszej wiadomości
  // (dzięki temu nie zostawiamy pustych rozmów w bazie).
  const newConversation = () => {
    setMessages([]);
    setMsgModels({});
    convIdRef.current = null;
    convPromiseRef.current = null;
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
      {/* Nagłówek: imię + rola + opis + nowa rozmowa (W2) */}
      <header
        style={{
          padding: '20px 4px 12px',
          borderBottom: '1px solid #333',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>
            ⚙️ Marcin — Automatyk PLC / SCADA
          </div>
          <div style={{ fontSize: 13, color: '#888', marginTop: 4 }}>
            Ekspert od automatyki przemysłowej. Zapytaj mnie o PLC Siemens (TIA Portal),
            SCADA / HMI (WinCC) lub sieci Profinet.
          </div>
        </div>
        <button
          type="button"
          onClick={newConversation}
          style={{
            background: '#1a1a2a',
            border: '1px solid #333',
            color: '#cfcfe0',
            borderRadius: 10,
            padding: '8px 14px',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          + Nowa rozmowa
        </button>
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
        {/* W2: spinner podczas wczytywania historii z Supabase */}
        {historyLoading && (
          <div style={{ marginTop: 24, textAlign: 'center', color: '#8a8aa0', fontSize: 14 }}>
            <span
              style={{
                display: 'inline-block',
                width: 16,
                height: 16,
                border: '2px solid #333',
                borderTopColor: '#7c3aed',
                borderRadius: '50%',
                marginRight: 8,
                verticalAlign: '-3px',
                animation: 'spin 0.8s linear infinite',
              }}
            />
            Wczytuję rozmowę z bazy…
          </div>
        )}

        {!historyLoading && messages.length === 0 && (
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
          const fullText = messageText(message);
          // W4: u agenta oddzielamy cytowane źródła od treści odpowiedzi
          const { body, sources } = isUser
            ? { body: fullText, sources: [] as string[] }
            : splitSources(fullText);
          const text = body;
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
              {/* W4: cytowane źródła z bazy wiedzy — wyróżnione pod odpowiedzią */}
              {sources.map((s, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: 12,
                    color: '#9a9ab5',
                    background: '#14141c',
                    border: '1px dashed #3a3a4a',
                    borderRadius: 8,
                    padding: '5px 10px',
                  }}
                >
                  {s.trim()}
                </div>
              ))}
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
            poprawny klucz <strong>ANTHROPIC_KEY</strong>, albo spróbuj ponownie za chwilę.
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
