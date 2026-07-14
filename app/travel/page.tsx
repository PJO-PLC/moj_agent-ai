import AgentChat from '../components/AgentChat';

// Lekcja 4, W2: asystent podróży — prawdziwy scenariusz biznesowy.
export default function TravelPage() {
  return (
    <AgentChat
      api="/api/travel"
      title="✈️ Asystent podróży AI"
      subtitle="Powiedz dokąd jedziesz — agent zaplanuje wszystko"
      placeholder="Np. Lecę do Barcelony na weekend..."
      scenariosHint="Wybierz scenariusz albo opisz własną podróż:"
      scenarios={[
        'Planuję weekend w Berlinie. Budżet: 2000 PLN',
        'Lecę do Paryża na tydzień w sierpniu',
        'Wycieczka do Pragi z rodziną na 3 dni',
        'Podróż służbowa do Londynu w przyszłym tygodniu',
        'Porównaj Barcelonę i Lizbonę na wakacje',
      ]}
      maxSteps={10}
    />
  );
}
