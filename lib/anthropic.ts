import { createAnthropic } from '@ai-sdk/anthropic';

// Jeden klucz Claude dla CAŁEJ aplikacji — w .env.local pod nazwą ANTHROPIC_KEY.
// (Domyślny provider czyta ANTHROPIC_API_KEY, więc mapujemy klucz jawnie.)
export const anthropic = createAnthropic({
  apiKey: process.env.ANTHROPIC_KEY ?? process.env.ANTHROPIC_API_KEY,
});
