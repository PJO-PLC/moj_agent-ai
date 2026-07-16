'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// ═══════════════════════════════════════════════════════════════════════════
// Lekcja 5, W4: podgląd pojedynczej rozmowy (read-only, chronologicznie).
// ═══════════════════════════════════════════════════════════════════════════

type ConversationMeta = { title: string | null; updated_at: string };
type MessageRow = { id: string; role: string; content: string; created_at: string };

function timeLabel(iso: string): string {
  return new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export default function ConversationPreviewPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [conversation, setConversation] = useState<ConversationMeta | null | undefined>(undefined);
  const [messages, setMessages] = useState<MessageRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: conv } = await supabase
        .from('conversations')
        .select('title, updated_at')
        .eq('id', id)
        .maybeSingle();
      if (cancelled) return;
      setConversation(conv ?? null);
      if (!conv) return;

      const { data: msgs } = await supabase
        .from('messages')
        .select('id, role, content, created_at')
        .eq('conversation_id', id)
        .order('created_at', { ascending: true });
      if (!cancelled) setMessages(msgs ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <main style={{ height: '100%', overflowY: 'auto' }}>
      <div style={{ maxWidth: 800, margin: '0 auto', padding: '24px 16px 40px' }}>
        <Link href="/history" style={{ fontSize: 13, color: '#8a8aa0', textDecoration: 'none' }}>
          ← Wróć do listy
        </Link>

        {conversation === undefined && (
          <div style={{ marginTop: 30, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="skeleton" style={{ height: 28, width: '60%' }} />
            <div className="skeleton" style={{ height: 60, borderRadius: 12 }} />
            <div className="skeleton" style={{ height: 60, borderRadius: 12, alignSelf: 'flex-end', width: '70%' }} />
          </div>
        )}

        {conversation === null && (
          <div style={{ marginTop: 30, color: '#9a9ab5' }}>Nie znaleziono tej rozmowy.</div>
        )}

        {conversation && (
          <>
            <header
              style={{
                marginTop: 14,
                marginBottom: 20,
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontSize: 21, fontWeight: 800 }}>
                  {conversation.title || '(bez tytułu)'}
                </div>
                <div style={{ fontSize: 12, color: '#8a8aa0', marginTop: 4 }}>
                  Ostatnia aktywność:{' '}
                  {new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeStyle: 'short' }).format(
                    new Date(conversation.updated_at),
                  )}
                </div>
              </div>
              <Link
                href={`/chat?conversation=${id}`}
                style={{
                  background: '#7c3aed',
                  color: '#fff',
                  textDecoration: 'none',
                  borderRadius: 10,
                  padding: '9px 16px',
                  fontSize: 13,
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                }}
              >
                🔄 Kontynuuj rozmowę
              </Link>
            </header>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {messages.map((m) => {
                const isUser = m.role === 'user';
                return (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: isUser ? 'flex-end' : 'flex-start',
                      maxWidth: '85%',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: isUser ? 'flex-end' : 'flex-start',
                      gap: 4,
                    }}
                  >
                    <div style={{ fontSize: 11, color: '#77778f' }}>
                      {isUser ? 'Ty' : 'Agent'} · {timeLabel(m.created_at)}
                    </div>
                    <div
                      style={{
                        background: isUser ? '#1e3a5f' : '#22222c',
                        border: isUser ? 'none' : '1px solid #333',
                        borderRadius: 14,
                        padding: '10px 14px',
                        whiteSpace: 'pre-wrap',
                        lineHeight: 1.5,
                      }}
                    >
                      {m.content}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
