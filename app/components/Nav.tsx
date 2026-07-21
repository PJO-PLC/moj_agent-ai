'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

// Lekcja 4, W4: nawigacja — sidebar na desktopie, hamburger na telefonie,
// aktywna strona podświetlona, Dashboard (🏠) na górze.

const LINKS = [
  { href: '/', label: '🏠 Dashboard' },
  { href: '/capetown', label: '🇿🇦 Cape Town' },
  { href: '/chat', label: '💬 Chat' },
  { href: '/history', label: '📜 Historia' },
  { href: '/upload', label: '📚 Baza wiedzy' },
  { href: '/knowledge', label: '🔎 Wiedza — podgląd' },
  { href: '/react', label: '🔄 ReAct' },
  { href: '/travel', label: '✈️ Podróże' },
  { href: '/agent', label: '🤖 Agent' },
  { href: '/think', label: '🧠 Myślenie' },
  { href: '/fewshot', label: '📚 Słownik' },
  { href: '/format', label: '📐 Formater' },
  { href: '/search', label: '🌐 Szukaj' },
  { href: '/vision', label: '👁️ Vision' },
  { href: '/generate', label: '🎨 Grafiki' },
];

function NavLinks({ onClick }: { onClick?: () => void }) {
  const pathname = usePathname();
  return (
    <>
      {LINKS.map((l) => {
        const active = pathname === l.href;
        return (
          <Link
            key={l.href}
            href={l.href}
            onClick={onClick}
            className={`nav-link${active ? ' nav-link-active' : ''}`}
          >
            {l.label}
          </Link>
        );
      })}
    </>
  );
}

export default function Nav() {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Sidebar — tylko desktop */}
      <aside className="sidebar">
        <div className="sidebar-brand">⚙️ Agent AI</div>
        <NavLinks />
      </aside>

      {/* Górny pasek z hamburgerem — tylko mobile */}
      <div className="mobile-topbar">
        <button
          type="button"
          className="hamburger"
          aria-label="Menu"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? '✕' : '☰'}
        </button>
        <span style={{ fontWeight: 700, fontSize: 15 }}>⚙️ Agent AI</span>
      </div>
      {open && (
        <div className="mobile-menu">
          <NavLinks onClick={() => setOpen(false)} />
        </div>
      )}
    </>
  );
}
