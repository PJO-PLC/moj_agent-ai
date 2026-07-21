'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// ═══════════════════════════════════════════════════════════════════════════
// Lekcja 6, W4: /knowledge — podgląd bazy wiedzy + wyszukiwarka BEZ agenta.
// Pozwala zweryfikować, czy RAG znajduje właściwe fragmenty, zanim
// porozmawiasz z agentem (ta sama logika co narzędzie searchKnowledge).
// ═══════════════════════════════════════════════════════════════════════════

type DocGroup = {
  title: string;
  chunks: { content: string; createdAt: string }[];
};

type SearchResult = {
  title: string;
  content: string;
  similarity: number;
  added_at: string | null;
};

export default function KnowledgePage() {
  const [groups, setGroups] = useState<DocGroup[] | null>(null);
  const [openTitle, setOpenTitle] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('documents')
        .select('title, content, created_at')
        .order('created_at', { ascending: true });
      const byTitle = new Map<string, DocGroup>();
      for (const row of data ?? []) {
        const t = row.title ?? '(bez tytułu)';
        if (!byTitle.has(t)) byTitle.set(t, { title: t, chunks: [] });
        byTitle.get(t)!.chunks.push({ content: row.content ?? '', createdAt: row.created_at });
      }
      setGroups([...byTitle.values()]);
    })();
  }, []);

  const totalChunks = groups?.reduce((sum, g) => sum + g.chunks.length, 0) ?? 0;

  const search = async () => {
    const q = query.trim();
    if (!q || searching) return;
    setSearching(true);
    setSearchError(null);
    setResults(null);
    try {
      const res = await fetch('/api/search-knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `Serwer zwrócił błąd ${res.status}.`);
      setResults(body.results ?? []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Błąd wyszukiwania.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <main style={{ height: '100%', overflowY: 'auto' }}>
      <div style={{ maxWidth: 760, margin: '0 auto', padding: '24px 16px 40px' }}>
        <header style={{ marginBottom: 6 }}>
          <div style={{ fontSize: 24, fontWeight: 800 }}>🔎 Twoja baza wiedzy</div>
          <div style={{ fontSize: 14, color: '#9a9ab5', marginTop: 4 }}>
            Podgląd fragmentów i test wyszukiwania — bez agenta
          </div>
        </header>

        {/* Status */}
        <div style={{ fontSize: 13, color: '#8fe8b0', marginBottom: 20 }}>
          {groups === null
            ? 'Ładuję…'
            : `${totalChunks} ${totalChunks === 1 ? 'fragment' : 'fragmentów'} z ${groups.length} ${groups.length === 1 ? 'dokumentu' : 'dokumentów'}`}
          {' · '}
          <Link href="/upload" style={{ color: '#7ab7ff', textDecoration: 'none' }}>
            + dodaj dokument
          </Link>
        </div>

        {/* Wyszukiwarka */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            search();
          }}
          style={{ display: 'flex', gap: 8, marginBottom: 12 }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Szukaj w bazie wiedzy..."
            style={{
              flex: 1,
              background: '#1a1a2a',
              border: '1px solid #333',
              borderRadius: 10,
              padding: '11px 14px',
              color: '#ededed',
              fontSize: 14,
              outline: 'none',
            }}
          />
          <button
            type="submit"
            disabled={searching || !query.trim()}
            style={{
              background: searching || !query.trim() ? '#333' : '#7c3aed',
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              padding: '0 18px',
              fontSize: 14,
              fontWeight: 700,
              cursor: searching || !query.trim() ? 'not-allowed' : 'pointer',
            }}
          >
            {searching ? '⏳' : '🔍 Szukaj'}
          </button>
        </form>

        {searchError && (
          <div style={{ color: '#ffb4b4', fontSize: 13, marginBottom: 12 }}>⚠️ {searchError}</div>
        )}

        {results !== null && (
          <div style={{ marginBottom: 28 }}>
            {results.length === 0 ? (
              <div
                style={{
                  border: '1px dashed #7a5a2a',
                  borderRadius: 10,
                  padding: '12px 14px',
                  color: '#e8c8a0',
                  fontSize: 13,
                }}
              >
                Brak pasujących fragmentów — agent powie „Nie mam tej informacji w bazie wiedzy".
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {results.map((r, i) => (
                  <div
                    key={i}
                    style={{
                      background: '#14141c',
                      border: '1px solid #2a2a3a',
                      borderLeft: '3px solid #7c3aed',
                      borderRadius: 10,
                      padding: '10px 14px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 10,
                        fontSize: 12,
                        color: '#9a9ab5',
                        marginBottom: 6,
                      }}
                    >
                      <span style={{ fontWeight: 700, color: '#dcdcf0' }}>📎 {r.title}</span>
                      <span>
                        similarity:{' '}
                        <strong style={{ color: r.similarity >= 0.2 ? '#8fe8b0' : '#f0c060' }}>
                          {r.similarity.toFixed(2)}
                        </strong>
                        {r.added_at ? ` · dodano ${r.added_at}` : ''}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                      {r.content}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Lista dokumentów z podglądem fragmentów */}
        <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Dokumenty</div>
        {groups !== null && groups.length === 0 && (
          <div style={{ color: '#8a8aa0', fontSize: 13 }}>
            Baza wiedzy jest pusta —{' '}
            <Link href="/upload" style={{ color: '#7ab7ff' }}>
              dodaj pierwszy dokument
            </Link>
            .
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {(groups ?? []).map((g) => {
            const open = openTitle === g.title;
            return (
              <div
                key={g.title}
                style={{ background: '#1a1a2a', border: '1px solid #333', borderRadius: 10 }}
              >
                <button
                  type="button"
                  onClick={() => setOpenTitle(open ? null : g.title)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    background: 'none',
                    border: 'none',
                    color: '#ededed',
                    padding: '11px 14px',
                    fontSize: 14,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <span style={{ fontWeight: 700 }}>
                    {open ? '▾' : '▸'} {g.title}
                  </span>
                  <span style={{ fontSize: 12, color: '#8a8aa0' }}>
                    {g.chunks.length} {g.chunks.length === 1 ? 'fragment' : 'fragmentów'}
                  </span>
                </button>
                {open && (
                  <div
                    style={{
                      borderTop: '1px solid #2a2a3a',
                      padding: '10px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    {g.chunks.map((c, i) => (
                      <div key={i} style={{ fontSize: 13, lineHeight: 1.55 }}>
                        <div style={{ fontSize: 11, color: '#77778f', marginBottom: 3 }}>
                          fragment {i + 1} ·{' '}
                          {new Intl.DateTimeFormat('pl-PL', { dateStyle: 'medium' }).format(
                            new Date(c.createdAt),
                          )}
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap', color: '#c8c8d8' }}>{c.content}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
