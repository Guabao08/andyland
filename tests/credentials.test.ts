import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { RESEARCH_PROVIDERS } from '../shared/research-provider.js';
import type * as CredentialModule from '../server/credentials.js';

const originalEnvironment = process.env;
let credentials: typeof CredentialModule;
const anthropicKey = `sk-ant-api03-${'a'.repeat(80)}_AA`;
const openaiKey = `sk-proj-${'b'.repeat(80)}`;

before(async () => {
  // Replace the environment instead of reading or copying any real API keys.
  process.env = { OAKSPAN_DISABLE_KEYCHAIN: '1' };
  // This module-loading test cannot use a static import: provider selection must see only the isolated environment.
  credentials = await import('../server/credentials.js');
});

beforeEach(() => {
  process.env = { OAKSPAN_DISABLE_KEYCHAIN: '1' };
});

after(() => {
  process.env = originalEnvironment;
});

test('Anthropic is the default and OpenAI requires explicit selection', () => {
  assert.equal(credentials.selectResearchProvider(undefined), RESEARCH_PROVIDERS.anthropic);
  assert.equal(credentials.selectResearchProvider('anthropic'), RESEARCH_PROVIDERS.anthropic);
  assert.equal(credentials.selectResearchProvider('openai'), RESEARCH_PROVIDERS.openai);
  assert.equal(credentials.researchProvider, RESEARCH_PROVIDERS.anthropic);
  assert.equal(credentials.keychainService, RESEARCH_PROVIDERS.anthropic.keychainService);
});

test('invalid provider selection fails clearly without echoing the supplied value', () => {
  for (const value of ['', 'auto', 'OPENAI', ' openai ', anthropicKey]) {
    assert.throws(() => credentials.selectResearchProvider(value), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /OAKSPAN_RESEARCH_PROVIDER must be anthropic or openai/u);
      if (value) assert.equal(error.message.includes(value), false);
      return true;
    });
  }
});

test('an existing OpenAI key cannot configure default Anthropic research', async () => {
  process.env.OPENAI_API_KEY = openaiKey;
  assert.deepEqual(await credentials.readResearchCredential(), { apiKey: null, source: 'none' });
});

test('both available keys stay isolated to the selected provider', async () => {
  process.env.ANTHROPIC_API_KEY = anthropicKey;
  process.env.OPENAI_API_KEY = openaiKey;
  assert.deepEqual(await credentials.readResearchCredential(), { apiKey: anthropicKey, source: 'environment' });
  assert.deepEqual(await credentials.readResearchCredential(credentials.selectResearchProvider('anthropic')), { apiKey: anthropicKey, source: 'environment' });
  assert.deepEqual(await credentials.readResearchCredential(credentials.selectResearchProvider('openai')), { apiKey: openaiKey, source: 'environment' });
});

test('a missing selected key never falls back to the other provider', async () => {
  for (const provider of Object.values(RESEARCH_PROVIDERS)) {
    process.env = { OAKSPAN_DISABLE_KEYCHAIN: '1' };
    const other = provider.id === 'anthropic' ? RESEARCH_PROVIDERS.openai : RESEARCH_PROVIDERS.anthropic;
    process.env[other.environmentKey] = other.id === 'anthropic' ? anthropicKey : openaiKey;
    assert.deepEqual(await credentials.readResearchCredential(provider), { apiKey: null, source: 'none' });
  }
});

test('an empty or malformed selected environment key blocks other available keys', async () => {
  process.env.ANTHROPIC_API_KEY = anthropicKey;
  process.env.OPENAI_API_KEY = openaiKey;
  for (const provider of Object.values(RESEARCH_PROVIDERS)) {
    for (const invalid of ['', '   ', 'invalid-key', 'sk-short']) {
      process.env[provider.environmentKey] = invalid;
      assert.deepEqual(await credentials.readResearchCredential(provider), { apiKey: null, source: 'none' });
    }
    process.env[provider.environmentKey] = provider.id === 'anthropic' ? anthropicKey : openaiKey;
  }
});

test('normal Anthropic and existing OpenAI key formats are trimmed and sourced from the environment', async () => {
  for (const [provider, keys] of [
    [RESEARCH_PROVIDERS.anthropic, [anthropicKey, `sk-ant-${'c'.repeat(32)}`]],
    [RESEARCH_PROVIDERS.openai, [openaiKey, `sk-${'d'.repeat(32)}`, `sk-svcacct-${'e'.repeat(64)}`]],
  ] as const) {
    for (const key of keys) {
      process.env[provider.environmentKey] = `  ${key}\n`;
      assert.deepEqual(await credentials.readResearchCredential(provider), { apiKey: key, source: 'environment' });
    }
  }
});

test('malformed and other-provider keys are rejected without returning secret material', async () => {
  for (const [provider, invalidKeys] of [
    [RESEARCH_PROVIDERS.anthropic, [openaiKey, 'sk-ant-short', `sk-ant-${'x'.repeat(513)}`, `${anthropicKey}!`, `sk-ant-${'x'.repeat(20)}\nsecret`]],
    [RESEARCH_PROVIDERS.openai, [anthropicKey, 'sk-short', `sk-${'x'.repeat(513)}`, `${openaiKey}!`, `sk-${'x'.repeat(20)}\nsecret`]],
  ] as const) {
    for (const key of invalidKeys) {
      process.env[provider.environmentKey] = key;
      assert.deepEqual(await credentials.readResearchCredential(provider), { apiKey: null, source: 'none' });
    }
  }
});
