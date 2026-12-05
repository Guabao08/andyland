export type ResearchProviderId = 'anthropic' | 'openai';

export const RESEARCH_PROVIDERS = {
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    model: 'claude-haiku-4-5-20251001',
    environmentKey: 'ANTHROPIC_API_KEY',
    keychainService: 'Oakspan Systems research / Anthropic',
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    model: 'gpt-5.4-mini-2026-03-17',
    environmentKey: 'OPENAI_API_KEY',
    keychainService: 'Oakspan Systems research / OpenAI',
  },
} as const;

export type ResearchProviderConfig = (typeof RESEARCH_PROVIDERS)[ResearchProviderId];
