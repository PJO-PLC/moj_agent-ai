import AgentChat from '../components/AgentChat';

// Lekcja 4, W1: strona agenta ReAct — cel → agent sam planuje i realizuje.
export default function ReactAgentPage() {
  return (
    <AgentChat
      api="/api/react"
      title="🔄 Agent ReAct — Autonomiczne rozumowanie"
      subtitle="Opisz cel → agent sam planuje i realizuje"
      placeholder="Opisz co chcesz osiągnąć..."
      scenariosHint="Wybierz złożony, wielokrokowy scenariusz albo opisz własny cel:"
      scenarios={[
        'Planuję weekend w Krakowie. Sprawdź pogodę, znajdź ciekawe miejsca w Wikipedii, i powiedz czy są jakieś święta w ten weekend',
        'Mam 5000 EUR do wydania. Przelicz na PLN, sprawdź ile to w dolarach, i zapisz wszystkie kursy w notatkach',
        'Porównaj pogodę w Warszawie, Berlinie i Paryżu. Które z tych miast ma dziś najlepszą pogodę?',
        'Ile dni do następnego święta w Polsce? Jaka będzie wtedy pogoda?',
      ]}
      maxSteps={5}
    />
  );
}
