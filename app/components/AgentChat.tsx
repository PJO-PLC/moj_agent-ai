'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// ═══════════════════════════════════════════════════════════════════════════
// Lekcja 4: wspólny czat agenta ReAct — używany przez /react i /travel.
// W1 część D: kolorowe sekcje 🧠 / ⚡ / 👁️ / ✅ + progress bar.
// W3: panel "Diagnostyka" (kroki, narzędzia, błędy, czas, status).
// ═══════════════════════════════════════════════════════════════════════════

const TOOL_EMOJI: Record<string, string> = {
  calculator: '🧮',
  currentDateTime: '🕐',
  getWeather: '🌤️',
  getExchangeRate: '💶',
  getHolidays: '📅',
  searchWikipedia: '📖',
  saveNote: '📝',
  getNotes: '🗂️',
  readWebPage: '📄',
  web_search: '🌐',
  generateImage: '🎨',
};

/* eslint-disable @typescript-eslint/no-explicit-any */
type Part = {
  type: string;
  text?: string;
  url?: string;
  title?: string;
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

function shortJson(value: unknown, max = 160) {
  if (value == null) return '';
  const s = typeof value === 'string' ? value : JSON.stringify(value);
  return s.length > max ? s.slice(0, max) + '…' : s;
}

// W3: narzędzie "zgłosiło błąd", gdy zwróciło { error } albo samo rzuciło
function toolError(part: Part): string | null {
  if (part.state === 'output-error') return part.errorText ?? 'błąd narzędzia';
  if (part.state === 'output-available' && part.output && typeof part.output === 'object' && 'error' in part.output) {
    return String(part.output.error);
  }
  return null;
}

// W1 część D: styl sekcji markdown wg emoji w nagłówku
function sectionStyle(block: string): React.CSSProperties {
  const head = block.slice(0, 60);
  if (head.includes('🧠')) {
    return { background: '#1a1a3a', border: '1px solid #4a6aff' };
  }
  if (head.includes('👁️') || head.includes('👁')) {
    return { background: '#2a1a0a', border: '1px solid #ff9a3a' };
  }
  if (head.includes('✅')) {
    return { background: '#0a2a0a', border: '1px solid #3adf6a' };
  }
  return { background: '#14141c', border: '1px solid #2a2a3a' };
}

// Dzieli tekst odpowiedzi na bloki po nagłówkach markdown (### / ##)
function splitSections(text: string): string[] {
  return text.split(/\n(?=#{2,3}\s)/).filter((b) => b.trim().length > 0);
}

export type AgentChatProps = {
  api: string;
  title: string;
  subtitle: string;
  placeholder: string;
  scenarios: string[];
  scenariosHint: string;
  maxSteps: number;
};

export default function AgentChat({
  api,
  title,
  subtitle,
  placeholder,
  scenarios,
  scenariosHint,
  maxSteps,
}: AgentChatProps) {
  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({ api }),
  });
  const [input, setInput] = useState('');
  const [seconds, setSeconds] = useState(0);
  const startRef = useRef<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const isLoading = status === 'submitted' || status === 'streaming';

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, status]);

  // W3: timer od wysłania do zakończenia (tyka na żywo)
  useEffect(() => {
    if (!isLoading) return;
    const id = setInterval(() => {
      if (startRef.current != null) {
        setSeconds((Date.now() - startRef.current) / 1000);
      }
    }, 100);
    return () => clearInterval(id);
  }, [isLoading]);

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;
    startRef.current = Date.now();
    setSeconds(0);
    sendMessage({ text: trimmed });
    setInput('');
  };

  // ── W3: diagnostyka ostatniej odpowiedzi agenta ──────────────────────────
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const lastToolParts = ((lastAssistant?.parts as Part[]) ?? []).filter(isToolPart);
  const stepCount = Math.min(lastToolParts.length, maxSteps);
  const toolCounts = lastToolParts.reduce<Record<string, number>>((acc, p) => {
    const n = toolName(p);
    acc[n] = (acc[n] ?? 0) + 1;
    return acc;
  }, {});
  const toolErrors = lastToolParts
    .map((p) => ({ name: toolName(p), input: p.input, error: toolError(p) }))
    .filter((e): e is { name: string; input: any; error: string } => e.error != null);
  const stepColor = stepCount <= 3 ? '#3adf6a' : stepCount === 4 ? '#f0c060' : '#ff5a5a';
  const diagStatus = isLoading
    ? '⏳ W trakcie...'
    : lastToolParts.length >= maxSteps
      ? '⚠️ Limit kroków'
      : lastAssistant
        ? '✅ Zadanie ukończone'
        : '— czekam na zadanie';

  return (
    <main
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
        <div style={{ fontSize: 22, fontWeight: 700 }}>{title}</div>
        <div style={{ fontSize: 13, color: '#888', marginTop: 4 }}>{subtitle}</div>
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
          <div style={{ marginTop: 20, textAlign: 'center' }}>
            <p style={{ color: '#777', marginBottom: 14 }}>{scenariosHint}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
              {scenarios.map((q) => (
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
                    maxWidth: 620,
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
          const sources = parts.filter((p) => p.type === 'source-url');
          const messageToolParts = parts.filter(isToolPart);
          const isLast = message.id === lastAssistant?.id;

          if (isUser) {
            return (
              <div
                key={message.id}
                style={{
                  alignSelf: 'flex-end',
                  maxWidth: '85%',
                  background: '#2a2a3a',
                  borderRadius: 14,
                  padding: '10px 14px',
                  whiteSpace: 'pre-wrap',
                  lineHeight: 1.5,
                }}
              >
                {parts.filter((p) => p.type === 'text').map((p) => p.text).join('')}
              </div>
            );
          }

          // W1 część D: progress bar kroków nad odpowiedzią
          const msgSteps = Math.min(messageToolParts.length, maxSteps);
          let toolIndex = 0;

          return (
            <div
              key={message.id}
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              {messageToolParts.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      flex: 1,
                      height: 6,
                      background: '#22222e',
                      borderRadius: 999,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${(msgSteps / maxSteps) * 100}%`,
                        height: '100%',
                        background: isLast ? stepColor : '#3adf6a',
                        transition: 'width 0.3s',
                      }}
                    />
                  </div>
                  <span style={{ fontSize: 12, color: '#8a8aa0', whiteSpace: 'nowrap' }}>
                    Krok {msgSteps} z {maxSteps}
                  </span>
                </div>
              )}

              {/* Części w oryginalnej kolejności: tekst (sekcje) i narzędzia */}
              {parts.map((part, i) => {
                if (part.type === 'text' && part.text) {
                  return splitSections(part.text).map((block, j) => (
                    <div
                      key={`${i}-${j}`}
                      className="md"
                      style={{
                        ...sectionStyle(block),
                        borderRadius: 12,
                        padding: '10px 14px',
                        lineHeight: 1.55,
                        fontSize: 14,
                      }}
                    >
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{block}</ReactMarkdown>
                    </div>
                  ));
                }

                if (isToolPart(part)) {
                  toolIndex += 1;
                  const name = toolName(part);
                  const emoji = TOOL_EMOJI[name] ?? '🔧';
                  const running = part.state !== 'output-available' && part.state !== 'output-error';
                  const err = toolError(part);
                  const isImage = name === 'generateImage' && part.state === 'output-available' && part.output?.url;
                  return (
                    <div
                      key={i}
                      style={{
                        border: `1px solid ${err ? '#7a2a2a' : '#2a2a4a'}`,
                        borderLeft: `3px solid ${err ? '#ff5a5a' : '#7c6aff'}`,
                        borderRadius: 12,
                        padding: '9px 13px',
                        background: err ? '#1c0f0f' : '#101020',
                        fontSize: 13,
                      }}
                    >
                      <div style={{ color: '#dcdcf0' }}>
                        <strong>
                          ⚡ {['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'][toolIndex - 1] ?? `${toolIndex}.`}{' '}
                          {emoji} {name}
                        </strong>
                        {part.input ? (
                          <span style={{ color: '#8a8aa0' }}> ({shortJson(part.input, 90)})</span>
                        ) : null}
                        {running && <span style={{ color: '#f0c060', marginLeft: 6 }}>⏳ pracuję…</span>}
                      </div>
                      {err ? (
                        <div style={{ marginTop: 4, color: '#ffb4b4' }}>🔴 {err}</div>
                      ) : isImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={part.output.url}
                          alt={part.output.prompt ?? 'wygenerowany obraz'}
                          style={{ marginTop: 6, maxWidth: 340, borderRadius: 10, border: '1px solid #333' }}
                        />
                      ) : (
                        part.state === 'output-available' && (
                          <div style={{ marginTop: 4, color: '#9a9ab5', fontSize: 12 }}>
                            → {shortJson(part.output, 200)}
                          </div>
                        )
                      )}
                    </div>
                  );
                }

                return null;
              })}

              {/* Źródła web_search */}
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
            🤖 Agent pracuje…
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

      {/* ── W3: panel Diagnostyka ─────────────────────────────────────────── */}
      <div
        style={{
          border: '1px solid #2a2a3a',
          borderRadius: 12,
          padding: '10px 14px',
          background: '#0f0f16',
          marginBottom: 8,
          fontSize: 12,
          color: '#9a9ab5',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <div style={{ fontWeight: 700, color: '#cfcfe0' }}>🛡️ Diagnostyka</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 64 }}>Kroki:</span>
          <div style={{ flex: 1, maxWidth: 220, height: 8, background: '#22222e', borderRadius: 999, overflow: 'hidden' }}>
            <div
              style={{
                width: `${(stepCount / maxSteps) * 100}%`,
                height: '100%',
                background: stepColor,
                transition: 'width 0.3s',
              }}
            />
          </div>
          <span>
            {stepCount}/{maxSteps}
          </span>
        </div>
        <div>
          Narzędzia:{' '}
          {Object.keys(toolCounts).length > 0
            ? Object.entries(toolCounts)
                .map(([n, c]) => `${n}(${c})`)
                .join(', ')
            : '—'}
        </div>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
          <span>
            Błędy:{' '}
            <span style={{ color: toolErrors.length > 0 ? '#ff8a8a' : '#3adf6a' }}>{toolErrors.length}</span>
          </span>
          <span>Czas: {seconds.toFixed(1)}s</span>
          <span>Status: {diagStatus}</span>
        </div>
        {toolErrors.map((e, i) => (
          <div key={i} style={{ color: '#ffb4b4' }}>
            🔴 {e.name}({shortJson(e.input, 40)}) — {e.error}
          </div>
        ))}
      </div>

      {/* Pole input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        style={{ display: 'flex', gap: 8, padding: '0 0 20px' }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={placeholder}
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
            background: isLoading || !input.trim() ? '#333' : '#7c3aed',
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
