'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// ═══════════════════════════════════════════════════════════════════════════
// Lekcja 5, W4: /history — lista wszystkich rozmów (jak sidebar w ChatGPT).
// ═══════════════════════════════════════════════════════════════════════════

type ConversationRow = {
  id: string;
  title: string | null;
  updated_at: string;
  messageCount: number;
  lastMessage: string | null;
};

// "2 godziny temu" / "wczoraj" / "15 czerwca 2026"
function relativeDate(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60_000);
  const hours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(diffMs / 86_400_000);

  if (minutes < 1) return 'przed chwilą';
  if (minutes < 60) return `${minutes} min temu`;
  if (hours < 24) return `${hours} ${hours === 1 ? 'godzinę' : hours < 5 ? 'godziny' : 'godzin'} temu`;
  if (days === 1) return 'wczoraj';
  if (days < 7) return `${days} dni temu`;
  return new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

export default function HistoryPage() {
  const [conversations, setConversations] = useState<ConversationRow[] | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = async () => {
    setConversations(null);
    const { data: convs, error } = await supabase
      .from('conversations')
      .select('id, title, updated_at')
      .order('updated_at', { ascending: false });

    if (error || !convs) {
      setConversations([]);
      return;
    }

    // Dla każdej rozmowy: liczba wiadomości + podgląd ostatniej
    const rows = await Promise.all(
      convs.map(async (c): Promise<ConversationRow> => {
        const { data: msgs, count } = await supabase
          .from('messages')
          .select('content', { count: 'exact' })
          .eq('conversation_id', c.id)
          .order('created_at', { ascending: false })
          .limit(1);
        return {
          id: c.id,
          title: c.title,
          updated_at: c.updated_at,
          messageCount: count ?? 0,
          lastMessage: msgs?.[0]?.content ?? null,
        };
      }),
    );
    setConversations(rows);
  };

  useEffect(() => {
    load();
  }, []);

  const deleteConversation = async (id: string) => {
    if (!window.confirm('Czy na pewno chcesz usunąć tę rozmowę? Tej operacji nie można cofnąć.')) {
      return;
    }
    setDeletingId(id);
    await supabase.from('messages').delete().eq('conversation_id', id);
    await supabase.from('conversations').delete().eq('id', id);
    setConversations((prev) => (prev ? prev.filter((c) => c.id !== id) : prev));
    setDeletingId(null);
    setToast('Rozmowa usunięta');
    setTimeout(() => setToast(null), 2500);
  };

  return (
    <main style={{ height: '100%', overflowY: 'auto' }}>
      <div style={{ maxWidth: 760, margin: '0 auto', padding: '24px 16px 40px' }}>
        <header style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 24, fontWeight: 800 }}>📜 Historia rozmów</div>
          <div style={{ fontSize: 14, color: '#9a9ab5', marginTop: 4 }}>
            Wszystkie Twoje rozmowy z agentem
          </div>
        </header>

        {conversations === null && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton" style={{ height: 76, borderRadius: 12 }} />
            ))}
          </div>
        )}

        {conversations !== null && conversations.length === 0 && (
          <div
            style={{
              textAlign: 'center',
              padding: '48px 16px',
              border: '1px dashed #333',
              borderRadius: 14,
              color: '#9a9ab5',
            }}
          >
            <div style={{ fontSize: 15, marginBottom: 14 }}>
              Nie masz jeszcze żadnych rozmów. Zacznij nową!
            </div>
            <Link
              href="/chat"
              style={{
                display: 'inline-block',
                background: '#7c3aed',
                color: '#fff',
                textDecoration: 'none',
                borderRadius: 10,
                padding: '10px 18px',
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              Rozpocznij rozmowę
            </Link>
          </div>
        )}

        {conversations !== null && conversations.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {conversations.map((c) => (
              <div key={c.id} className="history-card">
                <Link href={`/history/${c.id}`} className="history-card-link">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ fontWeight: 700, color: '#ededed', fontSize: 15 }}>
                      {c.title || '(bez tytułu)'}
                    </div>
                    <div style={{ fontSize: 12, color: '#8a8aa0', whiteSpace: 'nowrap' }}>
                      {relativeDate(c.updated_at)}
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: '#8a8aa0', marginTop: 4 }}>
                    {c.messageCount} {c.messageCount === 1 ? 'wiadomość' : 'wiadomości'}
                  </div>
                  {c.lastMessage && (
                    <div
                      style={{
                        fontSize: 13,
                        color: '#9a9ab0',
                        fontStyle: 'italic',
                        marginTop: 6,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {c.lastMessage.slice(0, 100)}
                    </div>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={() => deleteConversation(c.id)}
                  disabled={deletingId === c.id}
                  className="history-delete-btn"
                  title="Usuń rozmowę"
                >
                  {deletingId === c.id ? '…' : '🗑️'}
                </button>
              </div>
            ))}
          </div>
        )}

        {toast && <div className="history-toast">{toast}</div>}
      </div>
    </main>
  );
}
