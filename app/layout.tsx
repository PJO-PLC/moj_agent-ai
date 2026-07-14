import './globals.css';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Marcin — Automatyk PLC / SCADA',
  description:
    'Asystent AI — automatyka przemysłowa: PLC Siemens (TIA Portal), SCADA i HMI (WinCC)',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pl">
      <body>
        <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
          {/* Pasek nawigacji */}
          <nav
            style={{
              display: 'flex',
              gap: 8,
              padding: '10px 16px',
              borderBottom: '1px solid #333',
              background: '#0d0d12',
            }}
          >
            <Link
              href="/agent"
              style={{
                color: '#fff',
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: 700,
                padding: '4px 12px',
                borderRadius: 8,
                background: '#7c3aed',
              }}
            >
              🤖 Agent
            </Link>
            <Link
              href="/"
              style={{
                color: '#cfcfe0',
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: 8,
              }}
            >
              💬 Chat
            </Link>
            <Link
              href="/think"
              style={{
                color: '#cfcfe0',
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: 8,
              }}
            >
              🧠 Myślenie
            </Link>
            <Link
              href="/fewshot"
              style={{
                color: '#cfcfe0',
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: 8,
              }}
            >
              📚 Słownik
            </Link>
            <Link
              href="/format"
              style={{
                color: '#cfcfe0',
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: 8,
              }}
            >
              📐 Formater
            </Link>
            <Link
              href="/search"
              style={{
                color: '#cfcfe0',
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: 8,
              }}
            >
              🌐 Szukaj
            </Link>
            <Link
              href="/vision"
              style={{
                color: '#cfcfe0',
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: 8,
              }}
            >
              👁️ Vision
            </Link>
            <Link
              href="/generate"
              style={{
                color: '#cfcfe0',
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: 8,
              }}
            >
              🎨 Grafiki
            </Link>
          </nav>

          {/* Zawartość strony */}
          <div style={{ flex: 1, minHeight: 0 }}>{children}</div>
        </div>
      </body>
    </html>
  );
}
