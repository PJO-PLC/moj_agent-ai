'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useEffect, useRef, useState } from 'react';

// Lekcja 3, W3: analiza obrazÃ³w â€” Ctrl+V, upload, drag & drop.

const EXAMPLES = [
  'Co widzisz na tym obrazie?',
  'WyciÄ…gnij caÅ‚y tekst z tego screena',
  'Opisz to w 3 zdaniach',
  'Jakie kolory dominujÄ…? Podaj kody HEX',
  'Napisz opis sprzedaÅ¼owy na Allegro',
];

const ACCEPTED = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const MAX_BYTES = 4 * 1024 * 1024; // 4 MB

type Part = { type: string; text?: string; url?: string; mediaType?: string; filename?: string };

function messageText(message: { parts: Part[] }) {
  return message.parts
    .map((part) => (part.type === 'text' ? part.text ?? '' : ''))
    .join('');
}

function messageImages(message: { parts: Part[] }) {
  return message.parts.filter(
    (part) => part.type === 'file' && part.mediaType?.startsWith('image/'),
  );
}

// Wczytuje plik obrazu jako data URL (base64) i waliduje typ + rozmiar.
function readImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ACCEPTED.includes(file.type)) {
      reject(new Error('ObsÅ‚ugiwane formaty: PNG, JPG, GIF, WEBP.'));
      return;
    }
    if (file.size > MAX_BYTES) {
      reject(new Error('Max 4MB. ZrÃ³b screenshot fragmentu.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Nie udaÅ‚o siÄ™ wczytaÄ‡ pliku.'));
    reader.readAsDataURL(file);
  });
}

export default function VisionPage() {
  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({ api: '/api/vision' }),
  });

  const [input, setInput] = useState('');
  // Wklejony / wgrany obraz oczekujÄ…cy na wysÅ‚anie (data URL + metadane)
  const [image, setImage] = useState<{ url: string; mediaType: string; name: string } | null>(
    null,
  );
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const isLoading = status === 'submitted' || status === 'streaming';

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, status]);

  const attachFile = async (file: File) => {
    try {
      const url = await readImageFile(file);
      setImage({ url, mediaType: file.type, name: file.name || 'obraz' });
      setLocalError(null);
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : 'BÅ‚Ä…d wczytywania obrazu.');
    }
  };

  // 1) Ctrl+V â€” screenshot ze schowka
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

  // 2) Upload z przycisku
  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) attachFile(file);
    e.target.value = '';
  };

  // 3) Drag & drop
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) attachFile(file);
  };

  const send = (text: string) => {
    const trimmed = text.trim();
    if (isLoading) return;
    // wymagamy albo tekstu, albo obrazu (obraz sam teÅ¼ ma sens)
    if (!trimmed && !image) return;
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

  const hasMessages = messages.length > 0;

  return (
    <main
      onPaste={handlePaste}
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragging) setDragging(true);
      }}
      onDragLeave={(e) => {
        // tylko gdy naprawdÄ™ opuszczamy gÅ‚Ã³wny obszar
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={handleDrop}
      style={{
        position: 'relative',
        maxWidth: 800,
        margin: '0 auto',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        padding: '0 16px',
      }}
    >
      {/* Overlay drag & drop */}
      {dragging && (
        <div
          style={{
            position: 'absolute',
            inset: 8,
            zIndex: 20,
            border: '2px dashed #0891b2',
            borderRadius: 16,
            background: 'rgba(8, 145, 178, 0.12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 20,
            fontWeight: 700,
            color: '#7fd7e8',
            pointerEvents: 'none',
          }}
        >
          ðŸ–±ï¸ UpuÅ›Ä‡ obraz
        </div>
      )}

      {/* NagÅ‚Ã³wek */}
      <header style={{ padding: '20px 4px 12px', borderBottom: '1px solid #333' }}>
        <div style={{ fontSize: 22, fontWeight: 700 }}>ðŸ‘ï¸ Agent Vision</div>
        <div style={{ fontSize: 13, color: '#888', marginTop: 4 }}>
          Wklej screenshot (Ctrl+V), wrzuÄ‡ plik lub przeciÄ…gnij obraz.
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
        {/* DuÅ¼a strefa startowa (przed pierwszÄ… wiadomoÅ›ciÄ…) */}
        {!hasMessages && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            style={{
              margin: '16px 0',
              padding: '36px 20px',
              border: '2px dashed #333',
              borderRadius: 16,
              background: '#12121a',
              color: '#cfcfe0',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              alignItems: 'center',
            }}
          >
            <div style={{ fontSize: 15 }}>ðŸ“¸ <strong>Ctrl+V</strong> â€” wklej screenshot</div>
            <div style={{ fontSize: 15 }}>ðŸ“ <strong>Kliknij</strong> â€” wybierz plik</div>
            <div style={{ fontSize: 15 }}>ðŸ–±ï¸ <strong>PrzeciÄ…gnij</strong> â€” upuÅ›Ä‡ obraz</div>
            <div style={{ fontSize: 12, color: '#777', marginTop: 6 }}>
              PNG Â· JPG Â· GIF Â· WEBP, max 4MB
            </div>
          </button>
        )}

        {messages.map((message) => {
          const isUser = message.role === 'user';
          const text = messageText(message);
          const images = messageImages(message);

          return (
            <div
              key={message.id}
              style={{
                alignSelf: isUser ? 'flex-end' : 'flex-start',
                maxWidth: '85%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: isUser ? 'flex-end' : 'flex-start',
                gap: 6,
              }}
            >
              {images.map((img, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={(img.url ?? '') + i}
                  src={img.url}
                  alt={img.filename ?? 'obraz'}
                  style={{
                    maxWidth: 260,
                    maxHeight: 260,
                    borderRadius: 12,
                    border: '1px solid #333',
                  }}
                />
              ))}
              {text && (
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
              )}
            </div>
          );
        })}

        {/* Po wrzuceniu obrazu, przed wysÅ‚aniem â€” przykÅ‚adowe pytania */}
        {image && !isLoading && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignSelf: 'stretch' }}>
            {EXAMPLES.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => send(q)}
                style={{
                  background: '#1a1a2a',
                  border: '1px solid #333',
                  color: '#cfcfe0',
                  borderRadius: 999,
                  padding: '8px 14px',
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                {q}
              </button>
            ))}
          </div>
        )}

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
            ðŸ‘ï¸ AnalizujÄ™ obrazâ€¦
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
            âš ï¸ Nie udaÅ‚o siÄ™ przeanalizowaÄ‡ obrazu. SprÃ³buj ponownie za chwilÄ™ (sprawdÅº teÅ¼, czy
            w <code>.env.local</code> jest poprawny klucz ANTHROPIC_KEY).
            {error?.message ? (
              <div style={{ marginTop: 6, color: '#c98a8a', fontSize: 11 }}>
                SzczegÃ³Å‚y: {error.message}
              </div>
            ) : null}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* PodglÄ…d wklejonego/wgranego obrazu nad polem tekstowym */}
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
            style={{ maxHeight: 120, maxWidth: 160, borderRadius: 8, border: '1px solid #333' }}
          />
          <div style={{ flex: 1, fontSize: 13, color: '#aaa' }}>
            ðŸ“Ž Obraz gotowy â€” zadaj pytanie o ten obraz.
          </div>
          <button
            type="button"
            onClick={() => setImage(null)}
            title="UsuÅ„ obraz"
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
            âœ•
          </button>
        </div>
      )}

      {localError && (
        <div style={{ color: '#ffb4b4', fontSize: 12, marginBottom: 8 }}>âš ï¸ {localError}</div>
      )}

      {/* Ukryty input pliku */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        onChange={handleFileInput}
        style={{ display: 'none' }}
      />

      {/* Pole input + przyciski */}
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
          ðŸ“Ž
        </button>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onPaste={handlePaste}
          placeholder={image ? 'Zadaj pytanie o obrazâ€¦' : 'Wklej obraz (Ctrl+V) lub napiszâ€¦'}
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
            background: isLoading || (!input.trim() && !image) ? '#333' : '#0891b2',
            color: '#fff',
            border: 'none',
            borderRadius: 10,
            padding: '0 20px',
            fontSize: 15,
            fontWeight: 600,
            cursor: isLoading || (!input.trim() && !image) ? 'not-allowed' : 'pointer',
          }}
        >
          WyÅ›lij
        </button>
      </form>
    </main>
  );
}

