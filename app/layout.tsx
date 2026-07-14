import './globals.css';
import type { Metadata } from 'next';
import Nav from './components/Nav';

export const metadata: Metadata = {
  title: 'Agent AI — centrum dowodzenia',
  description:
    'Agent AI z 10 narzędziami: dashboard z żywymi danymi, agent ReAct, asystent podróży, chat z personą (PLC/SCADA), vision i generator grafik.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pl">
      <body>
        {/* Lekcja 4, W4: sidebar (desktop) / hamburger (mobile) + treść */}
        <div className="app-shell">
          <Nav />
          <div className="app-content">{children}</div>
        </div>
      </body>
    </html>
  );
}
