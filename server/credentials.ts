import { execFile } from 'node:child_process';
import { userInfo } from 'node:os';
import { promisify } from 'node:util';
import { RESEARCH_PROVIDERS } from '../shared/research-provider.js';
import type { ResearchProviderConfig } from '../shared/research-provider.js';

const execute = promisify(execFile);
export function selectResearchProvider(value: string | undefined): ResearchProviderConfig {
  if (value === undefined || value === 'anthropic') return RESEARCH_PROVIDERS.anthropic;
  if (value === 'openai') return RESEARCH_PROVIDERS.openai;
  throw new Error('OAKSPAN_RESEARCH_PROVIDER must be anthropic or openai. OpenAI requires explicit selection.');
}

export const researchProvider = selectResearchProvider(process.env.OAKSPAN_RESEARCH_PROVIDER);
export const keychainService = researchProvider.keychainService;
export const keychainAccount = userInfo().username;
export type ResearchCredential = { apiKey: string | null; source: 'environment' | 'keychain' | 'none' };

const keyFormats = {
  anthropic: /^sk-ant-[A-Za-z0-9_-]{16,512}$/u,
  openai: /^sk-(?!ant-)[A-Za-z0-9_-]{16,512}$/u,
};

function usableKey(value: string | undefined, provider: ResearchProviderConfig): string | null {
  const key = value?.trim();
  return key && keyFormats[provider.id].test(key) ? key : null;
}

// Never return this object from an HTTP route or include subprocess errors in logs.
export async function readResearchCredential(provider: ResearchProviderConfig = researchProvider): Promise<ResearchCredential> {
  if (process.env[provider.environmentKey] !== undefined) {
    const apiKey = usableKey(process.env[provider.environmentKey], provider);
    return { apiKey, source: apiKey ? 'environment' : 'none' };
  }
  if (process.platform !== 'darwin' || process.env.OAKSPAN_DISABLE_KEYCHAIN === '1') {
    return { apiKey: null, source: 'none' };
  }
  try {
    const result = await execute('/usr/bin/security', ['find-generic-password', '-a', keychainAccount, '-s', provider.keychainService, '-w'], {
      encoding: 'utf8', timeout: 10_000, maxBuffer: 2048,
    });
    const apiKey = usableKey(result.stdout, provider);
    return { apiKey, source: apiKey ? 'keychain' : 'none' };
  } catch {
    // A missing/locked Keychain is not an invitation to fall back to plaintext storage.
    return { apiKey: null, source: 'none' };
  }
}
