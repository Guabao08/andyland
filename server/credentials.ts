import { execFile } from 'node:child_process';
import { userInfo } from 'node:os';
import { promisify } from 'node:util';

const execute = promisify(execFile);
export const keychainService = 'Oakspan Systems research / OpenAI';
export const keychainAccount = userInfo().username;
export type ResearchCredential = { apiKey: string | null; source: 'environment' | 'keychain' | 'none' };

function usableKey(value: string | undefined): string | null {
  const key = value?.trim();
  return key && /^sk-[A-Za-z0-9_-]{16,512}$/u.test(key) ? key : null;
}

// Never return this object from an HTTP route or include subprocess errors in logs.
export async function readResearchCredential(): Promise<ResearchCredential> {
  if (process.env.OPENAI_API_KEY !== undefined) {
    const apiKey = usableKey(process.env.OPENAI_API_KEY);
    return { apiKey, source: apiKey ? 'environment' : 'none' };
  }
  if (process.platform !== 'darwin' || process.env.OAKSPAN_DISABLE_KEYCHAIN === '1') {
    return { apiKey: null, source: 'none' };
  }
  try {
    const result = await execute('/usr/bin/security', ['find-generic-password', '-a', keychainAccount, '-s', keychainService, '-w'], {
      encoding: 'utf8', timeout: 10_000, maxBuffer: 2048,
    });
    const apiKey = usableKey(result.stdout);
    return { apiKey, source: apiKey ? 'keychain' : 'none' };
  } catch {
    // A missing/locked Keychain is not an invitation to fall back to plaintext storage.
    return { apiKey: null, source: 'none' };
  }
}
