'use client';

import { useChat } from '@ai-sdk/react';
import { useEffect, useRef, useState } from 'react';

// Lekcja 3, W4: "Pełna moc" — agent z dostępem do WSZYSTKICH narzędzi.
// Endpoint: /api/chat (domyślny useChat), model: claude-haiku-4-5 (szybki).

const MODEL_NAME = 'claude-haiku-4-5';

// Panel "Moje narzędzia"
const TOOLS = [
  { emoji: '🧮', name: 'Kalkulator' },
  { emoji: '🕐', name: 'Data i czas' },
  { emoji: '🌐', name: 'Web Search (Claude)' },
  { emoji: '📄', name: 'Czytanie stron' },
  { emoji: '🌤️', name: 'Pogoda' },
  { emoji: '💶', name: 'Kursy NBP' },
  { emoji: '📅', name: 'Święta' },
  { emoji: '📖', name: 'Wikipedia' },
  { emoji: '📝', name: 'Notatki' },
  { emoji: '🎨', name: 'Generowanie obrazów' },
  { emoji: '👁️', name: 'Analiza obrazów' },
] as const;

// Klikalne scenariusze łączące wiele narzędzi
const SCENARIOS = [
  'Znajdź w internecie co robi firma Syntelligence i wygeneruj dla nich logo',
  'Przeczytaj stronę apple.com i opisz ich aktualną ofertę iPhone',
  'Ile to 23% VAT z 8500 PLN? Podaj kwotę netto i brutto',
  'Jakie są najnowsze wiadomości o AI? Wygeneruj grafikę do posta o tym',
  'Wyszukaj "best coffee shops Kraków" i streszcz wyniki',
];

// Emoji dla narzędzi w timeline
const TOOL_EMOJI: Record<string, string> = {
  calculator: '🧮',
  currentDateTime: '🕐',
  web_search: '🌐',
  readWebPage: '📄',
  getWeather: '🌤️',
  getExchangeRate: '💶',
  getHolidays: '📅',
  searchWikipedia: '📖',
  saveNote: '📝',
  getNotes: '🗂️',
  generateImage: '🎨',
};

const ACCEPTED = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const MAX_BYTES = 4 * 1024 * 1024; // 4 MB

/* eslint-disable @typescript-eslint/no-explicit-any */
type Part = {
  type: string;
  text?: string;
  url?: string;
  title?: string;
  mediaType?: string;
  filename?: string;
  state?: string;
  input?: any;
  output?: any;
  errorText?: string;
  toolName?: string;
};

function isToolPart(part: Part) {
  return part.type.startsWith('tool-') || part.type === 'dynamic-tool';
}

function toolName(part: Part) {
  return part.type === 'dynamic-tool' ? part.toolName ?? '?' : part.type.slice(5);
}

// Krótki, czytelny opis argumentów i wyniku narzędzia
function shortJson(value: unknown, max = 160) {
  if (value == null) return '';
  const s = typeof value === 'string' ? value : JSON.stringify(value);
  return s.length > max ? s.slice(0, max) + '…' : s;
}

// Lekcja 6, W4: linie "📎 Źródło: ..." renderujemy jako osobny badge
function splitSources(text: string): { body: string; sources: string[] } {
  const lines = text.split('\n');
  return {
    body: lines.filter((l) => !l.trim().startsWith('📎')).join('\n').trim(),
    sources: lines.filter((l) => l.trim().startsWith('📎')),
  };
}

function readImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ACCEPTED.includes(file.type)) {
      reject(new Error('Obsługiwane formaty: PNG, JPG, GIF, WEBP.'));
      return;
    }
    if (file.size > MAX_BYTES) {
      reject(new Error('Max 4MB. Zrób screenshot fragmentu.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Nie udało się wczytać pliku.'));
    reader.readAsDataURL(file);
  });
}

// Pobieranie wygenerowanego obrazu (fetch → blob; fallback: nowa karta)
async function downloadImage(url: string) {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'agent-obraz.jpg';
    a.click();
    URL.revokeObjectURL(a.href);
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

export default function AgentPage() {
  const { messages, sendMessage, status, error } = useChat();
  const [input, setInput] = useState('');
  const [image, setImage] = useState<{ url: string; mediaType: string; name: string } | null>(
    null,
  );
  const [localError, setLocalError] = useState<string | null>(null);
  // Licznik czasu: id ostatniej wiadomości usera → czas startu; wynik per wiadomość AI
  const startRef = useRef<number | null>(null);
  const [elapsed, setElapsed] = useState<Record<string, number>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const isLoading = status === 'submitted' || status === 'streaming';

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, status]);

  // Gdy odpowiedź się zakończy — zapisz czas dla ostatniej wiadomości AI
  useEffect(() => {
    if (status === 'ready' && startRef.current != null) {
      const last = [...messages].reverse().find((m) => m.role === 'assistant');
      if (last) {
        const seconds = (Date.now() - startRef.current) / 1000;
        setElapsed((prev) => ({ ...prev, [last.id]: seconds }));
      }
      startRef.current = null;
    }
  }, [status, messages]);

  const attachFile = async (file: File) => {
    try {
      const url = await readImageFile(file);
      setImage({ url, mediaType: file.type, name: file.name || 'obraz' });
      setLocalError(null);
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : 'Błąd wczytywania obrazu.');
    }
  };

  // Ctrl+V — screenshot ze schowka (z W3)
  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          attachFile(file);
        }
        return;
      }
    }
  };

  const send = (text: string) => {
    const trimmed = text.trim();
    if (isLoading || (!trimmed && !image)) return;
    startRef.current = Date.now();
    sendMessage({
      text: trimmed || 'Przeanalizuj ten obraz.',
      files: image
        ? [{ type: 'file' as const, mediaType: image.mediaType, url: image.url, filename: image.name }]
        : undefined,
    });
    setInput('');
    setImage(null);
    setLocalError(null);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    send(input);
  };

  return (
    <main
      onPaste={handlePaste}
      style={{
        maxWidth: 860,
        margin: '0 auto',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        padding: '0 16px',
      }}
    >
      {/* Nagłówek */}
      <header style={{ padding: '20px 4px 10px', borderBottom: '1px solid #333' }}>
        <div style={{ fontSize: 22, fontWeight: 700 }}>🤖 Agent AI — Pełna moc</div>
        <div style={{ fontSize: 13, color: '#888', marginTop: 4 }}>
          {TOOLS.length} narzędzi • autonomiczne decyzje • Ctrl+V wkleja screenshot
        </div>
      </header>

      {/* Panel "Moje narzędzia" */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 6,
          padding: '10px 0',
          borderBottom: '1px solid #222',
        }}
      >
        {TOOLS.map((t) => (
          <span
            key={t.name}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: '#12121a',
              border: '1px solid #2a2a3a',
              borderRadius: 999,
              padding: '4px 10px',
              fontSize: 12,
              color: '#cfcfe0',
            }}
          >
            {t.emoji} {t.name} <span style={{ color: '#4ade80' }}>✅</span>
          </span>
        ))}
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
          <div style={{ marginTop: 20, textAlign: 'center' }}>
            <p style={{ color: '#777', marginBottom: 14 }}>
              Wybierz scenariusz albo napisz własne zadanie — agent sam dobierze narzędzia:
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
              {SCENARIOS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => send(q)}
                  style={{
                    background: '#1a1a2a',
                    border: '1px solid #333',
                    color: '#cfcfe0',
                    borderRadius: 12,
                    padding: '10px 16px',
                    fontSize: 13,
                    cursor: 'pointer',
                    maxWidth: 560,
                    width: '100%',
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
          const parts = message.parts as Part[];
          const toolParts = parts.filter(isToolPart);
          const sources = parts.filter((p) => p.type === 'source-url');
          const images = parts.filter(
            (p) => p.type === 'file' && p.mediaType?.startsWith('image/'),
          );
          const secs = elapsed[message.id];

          return (
            <div
              key={message.id}
              style={{
                alignSelf: isUser ? 'flex-end' : 'stretch',
                maxWidth: isUser ? '85%' : '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: isUser ? 'flex-end' : 'stretch',
                gap: 8,
              }}
            >
              {/* Obrazy usera */}
              {images.map((img, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={(img.url ?? '') + i}
                  src={img.url}
                  alt={img.filename ?? 'obraz'}
                  style={{ maxWidth: 240, maxHeight: 240, borderRadius: 12, border: '1px solid #333' }}
                />
              ))}

              {/* Timeline narzędzi (tylko AI) */}
              {!isUser && toolParts.length > 0 && (
                <div
                  style={{
                    border: '1px solid #2a2a3a',
                    borderRadius: 14,
                    padding: '12px 14px',
                    background: '#101018',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ fontSize: 12, color: '#8a8aa0', fontWeight: 600 }}>
                    🤖 Agent wykonuje zadanie…
                  </div>
                  {toolParts.map((part, i) => {
                    const name = toolName(part);
                    const emoji = TOOL_EMOJI[name] ?? '🔧';
                    const running = part.state !== 'output-available' && part.state !== 'output-error';
                    const isImage = name === 'generateImage' && part.state === 'output-available';
                    return (
                      <div
                        key={i}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                          borderLeft: '2px solid #3a3a5a',
                          paddingLeft: 10,
                        }}
                      >
                        <div style={{ fontSize: 13, color: '#dcdcf0' }}>
                          <strong>
                            {['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'][i] ?? `${i + 1}.`} {emoji}{' '}
                            {name}
                          </strong>
                          {part.input ? (
                            <span style={{ color: '#8a8aa0' }}> ({shortJson(part.input, 90)})</span>
                          ) : null}
                          {running && (
                            <span style={{ color: '#f0c060', marginLeft: 6 }}>⏳ pracuję…</span>
                          )}
                        </div>
                        {part.state === 'output-error' && (
                          <div style={{ fontSize: 12, color: '#ffb4b4' }}>
                            ⚠️ {part.errorText ?? 'błąd narzędzia'}
                          </div>
                        )}
                        {isImage && part.output?.url ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={part.output.url}
                              alt={part.output.prompt ?? 'wygenerowany obraz'}
                              style={{
                                maxWidth: 340,
                                borderRadius: 12,
                                border: '1px solid #333',
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => downloadImage(part.output.url)}
                              style={{
                                alignSelf: 'flex-start',
                                background: '#1a1a2a',
                                border: '1px solid #333',
                                color: '#cfcfe0',
                                borderRadius: 8,
                                padding: '5px 10px',
                                fontSize: 12,
                                cursor: 'pointer',
                              }}
                            >
                              💾 Pobierz
                            </button>
                          </div>
                        ) : (
                          part.state === 'output-available' && (
                            <div style={{ fontSize: 12, color: '#9a9ab5' }}>
                              → {shortJson(part.output, 180)}
                            </div>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Tekst odpowiedzi / wiadomości (W4: źródła jako osobny badge) */}
              {parts
                .filter((p) => p.type === 'text' && p.text)
                .map((p, i) => {
                  const { body, sources } = isUser
                    ? { body: p.text ?? '', sources: [] as string[] }
                    : splitSources(p.text ?? '');
                  return (
                    <div
                      key={i}
                      style={{
                        alignSelf: isUser ? 'flex-end' : 'flex-start',
                        maxWidth: '85%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: isUser ? 'flex-end' : 'flex-start',
                        gap: 6,
                      }}
                    >
                      {body && (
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
                          {body}
                        </div>
                      )}
                      {sources.map((s, j) => (
                        <div
                          key={j}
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

              {/* Źródła (web_search) */}
              {sources.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontSize: 11, color: '#888' }}>🔗 Źródła:</span>
                  {sources.slice(0, 6).map((s, i) => (
                    <a
                      key={(s.url ?? '') + i}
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
                      }}
                    >
                      {s.title || s.url}
                    </a>
                  ))}
                </div>
              )}

              {/* Licznik narzędzi / czasu / modelu */}
              {!isUser && (toolParts.length > 0 || secs != null) && (
                <div style={{ fontSize: 11, color: '#77778f' }}>
                  Użyto {toolParts.length}{' '}
                  {toolParts.length === 1 ? 'narzędzia' : 'narzędzi'}
                  {secs != null ? ` | ${secs.toFixed(1)}s` : ''} | Model: {MODEL_NAME}
                </div>
              )}
            </div>
          );
        })}

        {isLoading && (
          <div
            style={{
              alignSelf: 'flex-start',
              background: '#1a1a2a',
              border: '1px solid #333',
              borderRadius: 14,
              padding: '10px 14px',
              color: '#999',
              fontStyle: 'italic',
            }}
          >
            🤖 Pracuję…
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
            ⚠️ Nie udało się wykonać zadania. Sprawdź, czy w <code>.env.local</code> jest poprawny
            klucz <strong>ANTHROPIC_KEY</strong>, i spróbuj ponownie.
            {error?.message ? (
              <div style={{ marginTop: 6, color: '#c98a8a', fontSize: 11 }}>
                Szczegóły: {error.message}
              </div>
            ) : null}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Podgląd wklejonego obrazu */}
      {image && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '10px 12px',
            border: '1px solid #333',
            borderRadius: 12,
            background: '#12121a',
            marginBottom: 8,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.url}
            alt={image.name}
            style={{ maxHeight: 100, maxWidth: 140, borderRadius: 8, border: '1px solid #333' }}
          />
          <div style={{ flex: 1, fontSize: 13, color: '#aaa' }}>
            📎 Screenshot — zadaj pytanie o ten obraz.
          </div>
          <button
            type="button"
            onClick={() => setImage(null)}
            title="Usuń obraz"
            style={{
              background: '#2a1a1a',
              border: '1px solid #7a2a2a',
              color: '#ffb4b4',
              borderRadius: 8,
              width: 30,
              height: 30,
              cursor: 'pointer',
              fontSize: 15,
            }}
          >
            ✕
          </button>
        </div>
      )}

      {localError && (
        <div style={{ color: '#ffb4b4', fontSize: 12, marginBottom: 8 }}>⚠️ {localError}</div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) attachFile(file);
          e.target.value = '';
        }}
        style={{ display: 'none' }}
      />

      {/* Pole input */}
      <form
        onSubmit={handleSubmit}
        style={{
          display: 'flex',
          gap: 8,
          padding: '10px 0 20px',
          borderTop: '1px solid #333',
        }}
      >
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Wgraj obraz"
          style={{
            background: '#1a1a2a',
            border: '1px solid #333',
            color: '#cfcfe0',
            borderRadius: 10,
            padding: '0 14px',
            fontSize: 18,
            cursor: 'pointer',
          }}
        >
          📎
        </button>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onPaste={handlePaste}
          placeholder="Zadaj złożone zadanie — agent sam dobierze narzędzia…"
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
          disabled={isLoading || (!input.trim() && !image)}
          style={{
            background: isLoading || (!input.trim() && !image) ? '#333' : '#7c3aed',
            color: '#fff',
            border: 'none',
            borderRadius: 10,
            padding: '0 20px',
            fontSize: 15,
            fontWeight: 600,
            cursor: isLoading || (!input.trim() && !image) ? 'not-allowed' : 'pointer',
          }}
        >
          Wyślij
        </button>
      </form>
    </main>
  );
}
