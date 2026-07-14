import Dashboard from './components/Dashboard';

// Lekcja 4, W4: Dashboard — centrum dowodzenia agenta (strona startowa).
// Cała logika w app/components/Dashboard.tsx — tu tylko konfiguracja Warszawy.
export default function DashboardPage() {
  return (
    <Dashboard
      config={{
        city: { name: 'Warszawa', lat: 52.2297, lon: 21.0122 },
        currencies: ['EUR', 'USD'],
        countryCode: 'PL',
        countryLabel: '🇵🇱 Polska',
        timeZone: 'Europe/Warsaw',
      }}
    />
  );
}
