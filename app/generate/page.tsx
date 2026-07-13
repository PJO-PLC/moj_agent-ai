'use client';

import { useState } from 'react';

// Klikalne przykłady promptów — inspiracja dla użytkownika
const EXAMPLES = [
  'Minimalistyczne logo kawiarni w stylu japońskim',
  'Post na Instagram: kawa latte art, ciepłe światło, widok z góry',
  'Kreacja reklamowa: wyprzedaż letnia -50%, nowoczesny design',
  'Ikona aplikacji: robot AI, gradient fioletowo-niebieski, flat design',
  'Infografika: 5 kroków do produktywności, pastelowe kolory',
  'Zdjęcie produktowe: elegancki zegarek na ciemnym tle',
];

export default function GeneratePage() {
  const [prompt, setPrompt] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    setIsLoading(true);
    setError(null);
    setImage(null);
    setComment('');

    try {
      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data?.error ?? 'Nie udało się wygenerować obrazu.');
        return;
      }

      setImage(data.image);
      setComment(data.text ?? '');
    } catch {
      setError('Błąd połączenia z serwerem. Spróbuj ponownie.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    generate(prompt);
  };

  const download = () => {
    if (!image) return;
    const a = document.createElement('a');
    a.href = image;
    a.download = 'ai-generated.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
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
        overflowY: 'auto',
      }}
    >
      {/* Nagłówek */}
      <header style={{ padding: '20px 4px 12px', borderBottom: '1px solid #333' }}>
        <div style={{ fontSize: 22, fontWeight: 700 }}>🎨 Generator grafik AI</div>
        <div style={{ fontSize: 13, color: '#888', marginTop: 4 }}>
          Opisz co chcesz — AI stworzy obraz w kilka sekund.
        </div>
      </header>

      {/* Pole opisu + przycisk */}
      <form onSubmit={handleSubmit} style={{ padding: '16px 0' }}>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Opisz obraz który chcesz wygenerować..."
          rows={3}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            background: '#1a1a2a',
            border: '1px solid #333',
            borderRadius: 10,
            padding: '12px 14px',
            color: '#ededed',
            fontSize: 15,
            outline: 'none',
            resize: 'vertical',
            fontFamily: 'inherit',
          }}
        />
        <button
          type="submit"
          disabled={isLoading || !prompt.trim()}
          style={{
            marginTop: 10,
            background: isLoading || !prompt.trim() ? '#333' : '#0891b2',
            color: '#fff',
            border: 'none',
            borderRadius: 10,
            padding: '10px 20px',
            fontSize: 15,
            fontWeight: 600,
            cursor: isLoading || !prompt.trim() ? 'not-allowed' : 'pointer',
          }}
        >
          🎨 Generuj
        </button>
      </form>

      {/* Klikalne przykłady */}
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 12, color: '#777', marginBottom: 8 }}>
          Przykłady — kliknij, aby użyć:
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setPrompt(ex);
                generate(ex);
              }}
              disabled={isLoading}
              style={{
                background: '#1a1a2a',
                border: '1px solid #333',
                color: '#cfcfe0',
                borderRadius: 999,
                padding: '7px 12px',
                fontSize: 12,
                cursor: isLoading ? 'not-allowed' : 'pointer',
                textAlign: 'left',
              }}
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {/* Stan ładowania — pulsujący placeholder */}
      {isLoading && (
        <div
          style={{
            marginTop: 8,
            height: 320,
            borderRadius: 14,
            border: '1px solid #333',
            background: '#14141f',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#8a8aa0',
            fontStyle: 'italic',
            animation: 'pulse 1.4s ease-in-out infinite',
          }}
        >
          Generuję… (5–15 sekund)
        </div>
      )}

      {/* Błąd */}
      {error && !isLoading && (
        <div
          style={{
            marginTop: 8,
            background: '#3a1a1a',
            border: '1px solid #7a2a2a',
            borderRadius: 12,
            padding: '10px 14px',
            color: '#ffb4b4',
            fontSize: 13,
          }}
        >
          ⚠️ {error}
        </div>
      )}

      {/* Wynik */}
      {image && !isLoading && (
        <div style={{ marginTop: 8, marginBottom: 24 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image}
            alt="Wygenerowany obraz"
            style={{
              width: '100%',
              borderRadius: 14,
              border: '1px solid #333',
              display: 'block',
            }}
          />
          {comment && (
            <p style={{ color: '#aaa', fontSize: 13, marginTop: 10, lineHeight: 1.5 }}>
              {comment}
            </p>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button
              type="button"
              onClick={download}
              style={{
                background: '#1f6f43',
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                padding: '9px 16px',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              💾 Pobierz
            </button>
            <button
              type="button"
              onClick={() => generate(prompt)}
              style={{
                background: '#2a2a3a',
                color: '#cfcfe0',
                border: '1px solid #333',
                borderRadius: 10,
                padding: '9px 16px',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              🔄 Ponownie
            </button>
          </div>
        </div>
      )}

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.55; }
        }
      `}</style>
    </main>
  );
}
