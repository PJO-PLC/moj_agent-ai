'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

// ═══════════════════════════════════════════════════════════════════════════
// Lekcja 6, W2: /upload — baza wiedzy agenta (ingestia dokumentów do RAG).
// Wklejasz tekst → apka dzieli na fragmenty, liczy embedding (lokalnie,
// patrz lib/embeddings.ts) i zapisuje w Supabase (tabela documents z W1).
// ═══════════════════════════════════════════════════════════════════════════

type DocSummary = {
  title: string;
  chunks: number;
  createdAt: string;
};

type ProgressEvent =
  | { type: 'progress'; index: number; total: number }
  | { type: 'error'; index: number; total: number; message: string }
  | { type: 'done'; success: boolean; chunks_saved: number; total: number };

const EXAMPLES = [
  {
    label: '💰 Cennik',
    title: 'Cennik usług 2026',
    content: `CENNIK USŁUG 2026

Pakiet Basic: 99 zł/miesiąc
- 5 użytkowników
- 10 GB miejsca
- Wsparcie email

Pakiet Premium: 299 zł/miesiąc
- 25 użytkowników
- 100 GB miejsca
- Wsparcie email + telefon
- Priorytetowa obsługa

Pakiet VIP: 599 zł/miesiąc
- Nielimitowani użytkownicy
- 1 TB miejsca
- Wsparcie 24/7
- Dedykowany opiekun
- Szkolenie wdrożeniowe

Wszystkie pakiety z 14-dniowym okresem próbnym.
Faktura VAT wystawiana automatycznie.
Rezygnacja możliwa w dowolnym momencie.`,
  },
  {
    label: '❓ FAQ',
    title: 'FAQ',
    content: `Q: Jak mogę anulować subskrypcję? A: Wyślij email na support@firma.pl z prośbą o anulowanie — zrobimy to w 24h.
Q: Czy mogę zmienić pakiet w trakcie miesiąca? A: Tak, zmiana działa od razu, a różnicę rozliczamy proporcjonalnie.
Q: Czy oferujecie fakturę VAT? A: Tak, faktura generuje się automatycznie po każdej płatności.
Q: Jak długo trwa okres próbny? A: 14 dni, bez podawania karty płatniczej.
Q: Czy dane są bezpieczne? A: Tak, wszystkie dane szyfrujemy i przechowujemy na serwerach w UE.`,
  },
  {
    label: '📜 Regulamin',
    title: 'Regulamin',
    content: `§1. Postanowienia ogólne. 1.1 Niniejszy regulamin określa zasady korzystania z usługi. 1.2 Korzystanie z usługi oznacza akceptację regulaminu.
§2. Rejestracja. 2.1 Konto zakłada się przez formularz na stronie. 2.2 Użytkownik podaje prawdziwe dane.
§3. Płatności. 3.1 Opłaty pobierane są z góry, co miesiąc. 3.2 Brak płatności skutkuje zawieszeniem konta po 7 dniach.
§4. Reklamacje. 4.1 Reklamacje przyjmujemy przez email. 4.2 Czas rozpatrzenia to maksymalnie 14 dni roboczych.`,
  },
];

export default function UploadPage() {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [progress, setProgress] = useState<{ index: number; total: number } | null>(null);
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [docs, setDocs] = useState<DocSummary[] | null>(null);
  const [deletingTitle, setDeletingTitle] = useState<string | null>(null);

  // W2+: OCR — skan/zdjęcie/PDF czytany przez Claude, tekst wpada do textarea
  const [extracting, setExtracting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const extractFromFile = async (file: File) => {
    const isPdf = file.type === 'application/pdf';
    const isImage = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type);
    if (!isPdf && !isImage) {
      setErrorMessage('Obsługiwane formaty: PDF, PNG, JPG, GIF, WEBP.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setErrorMessage('Plik jest za duży (max 15 MB).');
      return;
    }

    setExtracting(true);
    setErrorMessage(null);
    setResultMessage(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error('Nie udało się wczytać pliku.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/extract-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file: dataUrl, mediaType: file.type }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `Serwer zwrócił błąd ${res.status}.`);

      setContent(body.text);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.(pdf|png|jpe?g|gif|webp)$/i, ''));
      }
      setResultMessage('📎 Tekst odczytany — przejrzyj poniżej i kliknij „Zapisz w bazie wiedzy".');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Nie udało się odczytać pliku.');
    } finally {
      setExtracting(false);
    }
  };

  const loadDocs = async () => {
    const { data, error } = await supabase
      .from('documents')
      .select('title, created_at')
      .order('created_at', { ascending: true });
    if (error || !data) {
      setDocs([]);
      return;
    }
    // Grupowanie po tytule (Supabase-js nie ma GROUP BY) — robimy to lokalnie
    const byTitle = new Map<string, { chunks: number; createdAt: string }>();
    for (const row of data) {
      const t = row.title ?? '(bez tytułu)';
      const existing = byTitle.get(t);
      if (existing) {
        existing.chunks += 1;
      } else {
        byTitle.set(t, { chunks: 1, createdAt: row.created_at });
      }
    }
    setDocs(
      [...byTitle.entries()].map(([t, v]) => ({ title: t, chunks: v.chunks, createdAt: v.createdAt })),
    );
  };

  useEffect(() => {
    loadDocs();
  }, []);

  const fillExample = (ex: (typeof EXAMPLES)[number]) => {
    setTitle(ex.title);
    setContent(ex.content);
    setResultMessage(null);
    setErrorMessage(null);
  };

  const save = async () => {
    if (!title.trim() || !content.trim() || saving) return;
    setSaving(true);
    setResultMessage(null);
    setErrorMessage(null);
    setProgress({ index: 0, total: 0 });

    try {
      const res = await fetch('/api/upload-knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), content: content.trim() }),
      });

      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Serwer zwrócił błąd ${res.status}.`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      // Stan Reacta aktualizuje się asynchronicznie — do decyzji "czy już
      // pokazaliśmy szczegółowy błąd" używamy lokalnej zmiennej, nie stanu.
      let sawDetailedError = false;

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as ProgressEvent;
          if (event.type === 'progress') {
            setProgress({ index: event.index, total: event.total });
          } else if (event.type === 'error') {
            sawDetailedError = true;
            setErrorMessage(`Błąd przy fragmencie ${event.index + 1}/${event.total}: ${event.message}`);
          } else if (event.type === 'done') {
            if (event.success) {
              setResultMessage(`✅ Zapisano ${event.chunks_saved} fragmentów!`);
              setTitle('');
              setContent('');
              void loadDocs();
            } else if (!sawDetailedError) {
              setErrorMessage(`Zapisano tylko ${event.chunks_saved} z ${event.total} fragmentów.`);
            }
          }
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Nie udało się zapisać dokumentu.');
    } finally {
      setSaving(false);
      setProgress(null);
    }
  };

  const deleteDoc = async (docTitle: string) => {
    if (!window.confirm(`Usunąć dokument "${docTitle}" wraz ze wszystkimi fragmentami?`)) return;
    setDeletingTitle(docTitle);
    await supabase.from('documents').delete().eq('title', docTitle);
    setDocs((prev) => (prev ? prev.filter((d) => d.title !== docTitle) : prev));
    setDeletingTitle(null);
  };

  return (
    <main style={{ height: '100%', overflowY: 'auto' }}>
      <div style={{ maxWidth: 760, margin: '0 auto', padding: '24px 16px 40px' }}>
        <header style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 24, fontWeight: 800 }}>📚 Baza wiedzy</div>
          <div style={{ fontSize: 14, color: '#9a9ab5', marginTop: 4 }}>
            Wklej tekst — agent będzie z niego korzystał
          </div>
        </header>

        {/* Przykładowe dokumenty + upload pliku (OCR przez Claude) */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
          {EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => fillExample(ex)}
              style={{
                background: '#1a1a2a',
                border: '1px solid #333',
                color: '#cfcfe0',
                borderRadius: 999,
                padding: '7px 14px',
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              {ex.label}
            </button>
          ))}
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/gif,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void extractFromFile(file);
              e.target.value = '';
            }}
            style={{ display: 'none' }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={extracting}
            style={{
              background: extracting ? '#333' : '#1e3a5f',
              border: '1px solid #2a5a8f',
              color: '#cfe4ff',
              borderRadius: 999,
              padding: '7px 14px',
              fontSize: 13,
              fontWeight: 600,
              cursor: extracting ? 'not-allowed' : 'pointer',
            }}
          >
            {extracting ? '⏳ Odczytuję tekst z pliku…' : '📎 Wgraj PDF / zdjęcie (OCR)'}
          </button>
        </div>

        {/* Formularz */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Np. Cennik 2026, FAQ, Regulamin firmy"
            style={{
              background: '#1a1a2a',
              border: '1px solid #333',
              borderRadius: 10,
              padding: '12px 14px',
              color: '#ededed',
              fontSize: 15,
              outline: 'none',
            }}
          />
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Wklej tutaj treść dokumentu..."
            style={{
              background: '#1a1a2a',
              border: '1px solid #333',
              borderRadius: 10,
              padding: '12px 14px',
              color: '#ededed',
              fontSize: 14,
              lineHeight: 1.5,
              outline: 'none',
              minHeight: 300,
              resize: 'vertical',
              fontFamily: 'inherit',
            }}
          />

          <button
            type="button"
            onClick={save}
            disabled={saving || !title.trim() || !content.trim()}
            style={{
              alignSelf: 'flex-start',
              background: saving || !title.trim() || !content.trim() ? '#333' : '#7c3aed',
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              padding: '10px 20px',
              fontSize: 14,
              fontWeight: 700,
              cursor: saving || !title.trim() || !content.trim() ? 'not-allowed' : 'pointer',
            }}
          >
            {saving ? '⏳ Przetwarzam…' : '📤 Zapisz w bazie wiedzy'}
          </button>

          {progress && (
            <div style={{ fontSize: 13, color: '#9a9ab5' }}>
              {progress.total > 0 ? (
                <>
                  <div
                    style={{
                      height: 8,
                      background: '#22222e',
                      borderRadius: 999,
                      overflow: 'hidden',
                      marginBottom: 6,
                    }}
                  >
                    <div
                      style={{
                        width: `${(progress.index / progress.total) * 100}%`,
                        height: '100%',
                        background: '#7c3aed',
                        transition: 'width 0.2s',
                      }}
                    />
                  </div>
                  Przetwarzam fragment {progress.index} z {progress.total}...
                </>
              ) : (
                'Dzielę dokument na fragmenty...'
              )}
            </div>
          )}

          {resultMessage && (
            <div style={{ color: '#8fe8b0', fontSize: 14, fontWeight: 600 }}>{resultMessage}</div>
          )}
          {errorMessage && (
            <div style={{ color: '#ffb4b4', fontSize: 13 }}>⚠️ {errorMessage}</div>
          )}
        </div>

        {/* Lista zapisanych dokumentów */}
        <div style={{ marginTop: 36 }}>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>
            Zapisane dokumenty {docs && docs.length > 0 ? `(${docs.length})` : ''}
          </div>

          {docs === null && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="skeleton" style={{ height: 50, borderRadius: 10 }} />
              <div className="skeleton" style={{ height: 50, borderRadius: 10 }} />
            </div>
          )}

          {docs !== null && docs.length === 0 && (
            <div style={{ color: '#8a8aa0', fontSize: 13 }}>
              Brak dokumentów w bazie wiedzy. Wklej pierwszy powyżej.
            </div>
          )}

          {docs !== null && docs.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {docs.map((d) => (
                <div
                  key={d.title}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    background: '#1a1a2a',
                    border: '1px solid #333',
                    borderRadius: 10,
                    padding: '10px 14px',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{d.title}</div>
                    <div style={{ fontSize: 12, color: '#8a8aa0', marginTop: 2 }}>
                      {d.chunks} {d.chunks === 1 ? 'fragment' : 'fragmentów'} · dodano{' '}
                      {new Intl.DateTimeFormat('pl-PL', { dateStyle: 'medium' }).format(new Date(d.createdAt))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteDoc(d.title)}
                    disabled={deletingTitle === d.title}
                    title="Usuń dokument"
                    style={{
                      background: 'none',
                      border: 'none',
                      fontSize: 16,
                      cursor: 'pointer',
                      padding: 6,
                      opacity: deletingTitle === d.title ? 0.5 : 1,
                    }}
                  >
                    {deletingTitle === d.title ? '…' : '🗑️'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
