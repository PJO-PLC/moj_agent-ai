import Dashboard from '../components/Dashboard';

// Rozszerzenie Lekcji 4, W4 (praca domowa: "nowe miasto na dashboardzie"):
// dashboard dla Kapsztadu (Cape Town, RPA) — rand ZAR z NBP, święta ZA,
// pogoda z Open-Meteo i wszystkie szybkie akcje.
export default function CapeTownDashboardPage() {
  return (
    <Dashboard
      config={{
        city: { name: 'Cape Town', lat: -33.9249, lon: 18.4241 },
        currencies: ['ZAR', 'EUR', 'USD'],
        countryCode: 'ZA',
        countryLabel: '🇿🇦 RPA',
        timeZone: 'Africa/Johannesburg',
      }}
    />
  );
}
