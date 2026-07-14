'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

// ═══════════════════════════════════════════════════════════════════════════
// Lekcja 4, W4 (+ rozszerzenie): konfigurowalny dashboard — centrum dowodzenia.
// Prawdziwe dane bezpośrednio z darmowych API (bez agenta = szybko):
// Open-Meteo (pogoda), NBP (kursy do PLN), Nager.Date (święta).
// Auto-refresh: pogoda co 15 min, kursy co godzinę + ręczne 🔄.
// Ten sam komponent obsługuje / (Warszawa) i /capetown (Kapsztad).
// ═══════════════════════════════════════════════════════════════════════════

export type DashboardConfig = {
  city: { name: string; lat: number; lon: number };
  /** 3-literowe kody walut z tabeli A NBP, np. ['EUR', 'USD'] */
  currencies: string[];
  /** 2-literowy kod kraju dla świąt (Nager.Date), np. 'PL', 'ZA' */
  countryCode: string;
  /** Etykieta kraju na karcie świąt, np. '🇵🇱 Polska', '🇿🇦 RPA' */
  countryLabel: string;
  /** Strefa czasowa lokalnego zegara, np. 'Europe/Warsaw' */
  timeZone: string;
};

// Kody pogodowe WMO → opis + emoji (skrócona mapa na potrzeby dashboardu)
const WEATHER: Record<number, [string, string]> = {
  0: ['bezchmurnie', '☀️'],
  1: ['przeważnie bezchmurnie', '🌤️'],
  2: ['częściowe zachmurzenie', '⛅'],
  3: ['pochmurno', '☁️'],
  45: ['mgła', '🌫️'],
  48: ['mgła', '🌫️'],
  51: ['mżawka', '🌦️'],
  53: ['mżawka', '🌦️'],
  55: ['mżawka', '🌧️'],
  61: ['lekki deszcz', '🌧️'],
  63: ['deszcz', '🌧️'],
  65: ['ulewa', '🌧️'],
  71: ['śnieg', '🌨️'],
  73: ['śnieg', '🌨️'],
  75: ['śnieg', '❄️'],
  80: ['przelotne opady', '🌦️'],
  81: ['przelotny deszcz', '🌧️'],
  82: ['ulewa', '⛈️'],
  95: ['burza', '⛈️'],
  96: ['burza z gradem', '⛈️'],
  99: ['burza z gradem', '⛈️'],
};

type Weather = {
  temperature: number;
  humidity: number;
  wind: number;
  code: number;
};
type Rate = { code: string; mid: number; prev: number | null; date: string };
type Holiday = { date: string; localName: string; name: string };

// Lekcja 4, W4: szybkie akcje — linki TYLKO do stron które istnieją
const ACTIONS = [
  { href: '/travel', label: '🌍 Zaplanuj podróż' },
  { href: '/react', label: '🔄 Agent ReAct' },
  { href: '/chat', label: '💬 Chat z agentem' },
  { href: '/think', label: '🧠 Tryb myślenia' },
  { href: '/generate', label: '🎨 Generator grafik' },
  { href: '/fewshot', label: '📚 Słownik AI' },
];

export default function Dashboard({ config }: { config: DashboardConfig }) {
  const { city, currencies, countryCode, countryLabel, timeZone } = config;

  const [weather, setWeather] = useState<Weather | null>(null);
  const [rates, setRates] = useState<Rate[] | null>(null);
  const [holidays, setHolidays] = useState<Holiday[] | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [updated, setUpdated] = useState<Record<string, string>>({});
  const [now, setNow] = useState(new Date());

  const timeNow = useCallback(
    () =>
      new Intl.DateTimeFormat('pl-PL', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone,
      }).format(new Date()),
    [timeZone],
  );

  const loadWeather = useCallback(async () => {
    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code`,
      );
      if (!res.ok) throw new Error(`Open-Meteo: ${res.status}`);
      const data = await res.json();
      setWeather({
        temperature: data.current.temperature_2m,
        humidity: data.current.relative_humidity_2m,
        wind: data.current.wind_speed_10m,
        code: data.current.weather_code,
      });
      setErrors((e) => ({ ...e, weather: '' }));
      setUpdated((u) => ({ ...u, weather: timeNow() }));
    } catch {
      setErrors((e) => ({ ...e, weather: 'Nie udało się pobrać pogody.' }));
    }
  }, [city.lat, city.lon, timeNow]);

  const loadRates = useCallback(async () => {
    try {
      const result: Rate[] = [];
      for (const code of currencies) {
        // last/2 → dzisiejszy i poprzedni kurs (strzałka trendu ↑/↓)
        const res = await fetch(
          `https://api.nbp.pl/api/exchangerates/rates/a/${code}/last/2/?format=json`,
        );
        if (!res.ok) throw new Error(`NBP: ${res.status}`);
        const data = await res.json();
        const list = data.rates as Array<{ mid: number; effectiveDate: string }>;
        const last = list[list.length - 1];
        const prev = list.length > 1 ? list[list.length - 2].mid : null;
        result.push({ code, mid: last.mid, prev, date: last.effectiveDate });
      }
      setRates(result);
      setErrors((e) => ({ ...e, rates: '' }));
      setUpdated((u) => ({ ...u, rates: timeNow() }));
    } catch {
      setErrors((e) => ({ ...e, rates: 'Nie udało się pobrać kursów NBP.' }));
    }
  }, [currencies, timeNow]);

  const loadHolidays = useCallback(async () => {
    try {
      const year = new Date().getFullYear();
      const res = await fetch(
        `https://date.nager.at/api/v3/publicholidays/${year}/${countryCode}`,
      );
      if (!res.ok) throw new Error(`Nager: ${res.status}`);
      const data = (await res.json()) as Array<{
        date: string;
        localName: string;
        name: string;
      }>;
      const today = new Date().toISOString().slice(0, 10);
      setHolidays(
        data
          .filter((h) => h.date >= today)
          .slice(0, 4)
          .map((h) => ({ date: h.date, localName: h.localName, name: h.name })),
      );
      setErrors((e) => ({ ...e, holidays: '' }));
      setUpdated((u) => ({ ...u, holidays: timeNow() }));
    } catch {
      setErrors((e) => ({ ...e, holidays: 'Nie udało się pobrać świąt.' }));
    }
  }, [countryCode, timeNow]);

  const loadAll = useCallback(() => {
    loadWeather();
    loadRates();
    loadHolidays();
  }, [loadWeather, loadRates, loadHolidays]);

  // Pierwsze ładowanie + auto-refresh (pogoda 15 min, kursy 60 min) + zegar
  useEffect(() => {
    loadAll();
    const weatherTimer = setInterval(loadWeather, 15 * 60 * 1000);
    const ratesTimer = setInterval(loadRates, 60 * 60 * 1000);
    const clock = setInterval(() => setNow(new Date()), 30 * 1000);
    return () => {
      clearInterval(weatherTimer);
      clearInterval(ratesTimer);
      clearInterval(clock);
    };
  }, [loadAll, loadWeather, loadRates]);

  const dateLabel = new Intl.DateTimeFormat('pl-PL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  }).format(now);

  const localTime = new Intl.DateTimeFormat('pl-PL', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(now);

  const [wDesc, wEmoji] = weather ? WEATHER[weather.code] ?? ['—', '🌡️'] : ['', ''];

  const nextHoliday = holidays?.[0];
  const daysToNext = nextHoliday
    ? Math.ceil((new Date(nextHoliday.date).getTime() - now.getTime()) / 86_400_000)
    : null;

  // Powitanie wg godziny LOKALNEJ dla miasta (nie komputera)
  const localHour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone }).format(now),
  );
  const greeting =
    localHour < 5
      ? '🌙 Dobranoc'
      : localHour < 12
        ? '🌅 Dzień dobry'
        : localHour < 18
          ? '☀️ Dzień dobry'
          : '🌆 Dobry wieczór';

  return (
    <main style={{ height: '100%', overflowY: 'auto' }}>
      <div style={{ maxWidth: 900, margin: '0 auto', padding: '24px 16px 40px' }}>
        {/* Nagłówek + ręczne odświeżanie */}
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 18,
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 24, fontWeight: 800 }}>
              {greeting}! <span style={{ fontWeight: 600 }}>— {city.name}</span>
            </div>
            <div style={{ fontSize: 14, color: '#9a9ab5', marginTop: 4 }}>
              Dziś: {dateLabel} · czas lokalny: {localTime} ({countryLabel})
            </div>
          </div>
          <button
            type="button"
            onClick={loadAll}
            title="Odśwież wszystkie dane"
            style={{
              background: '#1a1a24',
              border: '1px solid #333',
              color: '#ededed',
              borderRadius: 10,
              width: 40,
              height: 40,
              fontSize: 17,
              cursor: 'pointer',
            }}
          >
            🔄
          </button>
        </header>

        <div className="dash-grid">
          {/* ── Karta: pogoda ── */}
          <section className="dash-card dash-card-weather" style={{ animationDelay: '0ms' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#9ac8ff', marginBottom: 10 }}>
              🌤️ POGODA — {city.name}
            </div>
            {errors.weather ? (
              <div style={{ color: '#ffb4b4', fontSize: 13 }}>⚠️ {errors.weather}</div>
            ) : weather ? (
              <>
                <div style={{ fontSize: 34, fontWeight: 800 }}>
                  {wEmoji} {Math.round(weather.temperature)}°C
                </div>
                <div style={{ fontSize: 13, color: '#c8dcf5', marginTop: 6, lineHeight: 1.7 }}>
                  {wDesc}
                  <br />
                  Wiatr: {weather.wind} km/h · Wilgotność: {weather.humidity}%
                </div>
              </>
            ) : (
              <>
                <div className="skeleton" style={{ height: 40, width: '55%', marginBottom: 10 }} />
                <div className="skeleton" style={{ height: 14, width: '80%', marginBottom: 6 }} />
                <div className="skeleton" style={{ height: 14, width: '65%' }} />
              </>
            )}
            {updated.weather && (
              <div style={{ fontSize: 11, color: '#7a8aa5', marginTop: 10 }}>
                Ostatnia aktualizacja: {updated.weather} (Open-Meteo)
              </div>
            )}
          </section>

          {/* ── Karta: kursy walut ── */}
          <section className="dash-card dash-card-rates" style={{ animationDelay: '80ms' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#8fe8b0', marginBottom: 10 }}>
              💶 KURSY WALUT (NBP)
            </div>
            {errors.rates ? (
              <div style={{ color: '#ffb4b4', fontSize: 13 }}>⚠️ {errors.rates}</div>
            ) : rates ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {rates.map((r) => {
                  const diff = r.prev != null ? r.mid - r.prev : null;
                  return (
                    <div key={r.code} style={{ fontSize: 17, fontWeight: 700 }}>
                      {r.code}: {r.mid.toFixed(4)} PLN{' '}
                      {diff != null && (
                        <span
                          style={{
                            fontSize: 13,
                            color: diff >= 0 ? '#8fe8b0' : '#ff9a9a',
                          }}
                        >
                          {diff >= 0 ? '↑' : '↓'} {Math.abs(diff).toFixed(4)}
                        </span>
                      )}
                    </div>
                  );
                })}
                <div style={{ fontSize: 12, color: '#a5c8b5' }}>
                  Kurs z: {rates[0]?.date} (tabela A NBP)
                </div>
              </div>
            ) : (
              <>
                <div className="skeleton" style={{ height: 20, width: '70%', marginBottom: 8 }} />
                <div className="skeleton" style={{ height: 20, width: '70%', marginBottom: 8 }} />
                <div className="skeleton" style={{ height: 12, width: '50%' }} />
              </>
            )}
            {updated.rates && (
              <div style={{ fontSize: 11, color: '#7aa58a', marginTop: 10 }}>
                Ostatnia aktualizacja: {updated.rates}
              </div>
            )}
          </section>

          {/* ── Karta: nadchodzące święta ── */}
          <section className="dash-card dash-card-holidays" style={{ animationDelay: '160ms' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#ffce8a', marginBottom: 10 }}>
              📅 NADCHODZĄCE ŚWIĘTA ({countryLabel})
            </div>
            {errors.holidays ? (
              <div style={{ color: '#ffb4b4', fontSize: 13 }}>⚠️ {errors.holidays}</div>
            ) : holidays ? (
              holidays.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {holidays.map((h) => (
                    <div key={h.date} style={{ fontSize: 14 }}>
                      <strong>
                        {new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' }).format(
                          new Date(h.date),
                        )}
                      </strong>{' '}
                      — {h.localName}
                      {h.name !== h.localName && (
                        <span style={{ color: '#c8a880', fontSize: 12 }}> ({h.name})</span>
                      )}
                    </div>
                  ))}
                  {daysToNext != null && (
                    <div style={{ fontSize: 12, color: '#e8c8a0', marginTop: 4 }}>
                      Następne za: {daysToNext} {daysToNext === 1 ? 'dzień' : 'dni'}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ fontSize: 13, color: '#e8c8a0' }}>
                  Brak kolejnych świąt w tym roku.
                </div>
              )
            ) : (
              <>
                <div className="skeleton" style={{ height: 16, width: '85%', marginBottom: 8 }} />
                <div className="skeleton" style={{ height: 16, width: '75%', marginBottom: 8 }} />
                <div className="skeleton" style={{ height: 16, width: '80%' }} />
              </>
            )}
            {updated.holidays && (
              <div style={{ fontSize: 11, color: '#a5906a', marginTop: 10 }}>
                Ostatnia aktualizacja: {updated.holidays} (Nager.Date)
              </div>
            )}
          </section>

          {/* ── Karta: szybkie akcje ── */}
          <section className="dash-card dash-card-actions" style={{ animationDelay: '240ms' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#d8a8ff', marginBottom: 10 }}>
              🤖 SZYBKIE AKCJE
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {ACTIONS.map((a) => (
                <Link key={a.href} href={a.href} className="dash-action">
                  {a.label}
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
