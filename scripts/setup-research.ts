import { spawnSync } from 'node:child_process';
import { keychainAccount, keychainService, readResearchCredential, researchProvider } from '../server/credentials.js';

const option = process.argv[2];
if (process.argv.length > 3 || (option !== undefined && !['--status', '--remove'].includes(option))) {
  console.error('Usage: npm run setup:research -- [--status|--remove]');
  process.exitCode = 1;
} else if (option === '--status') {
  const credential = await readResearchCredential();
  console.log(credential.apiKey
    ? `${researchProvider.name} research credential available (${credential.source}; environment override: ${researchProvider.environmentKey}). No API request made.`
    : `No usable ${researchProvider.name} research credential found (${researchProvider.environmentKey} or its dedicated Keychain entry). No API request made.`);
} else if (process.platform !== 'darwin') {
  console.log(`On this system, set ${researchProvider.environmentKey} for ${researchProvider.name} through your local secret manager before starting Oakspan. Do not paste it into chat or commit an env file. No API request made.`);
  process.exitCode = 1;
} else if (!process.stdin.isTTY) {
  console.error('Run this command in your own interactive terminal. Secrets are never accepted as command-line arguments.');
  process.exitCode = 1;
} else if (option === '--remove') {
  const result = spawnSync('/usr/bin/security', ['delete-generic-password', '-a', keychainAccount, '-s', keychainService], { stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
  if (result.status === 0) console.log(`${researchProvider.name} research Keychain credential removed. Any ${researchProvider.environmentKey} environment override is unchanged. No API request made.`);
} else {
  console.log(`Selected research provider: ${researchProvider.name}; environment override: ${researchProvider.environmentKey}. OpenAI requires OAKSPAN_RESEARCH_PROVIDER=openai.`);
  console.log(researchProvider.id === 'anthropic'
    ? 'Use an Anthropic API key with API credits and a low provider-side budget alert.'
    : 'Create a dedicated OpenAI API project/key with billing enabled and a low provider-side budget alert. ChatGPT subscriptions do not include API credits.');
  console.log('Paste the API key at the macOS password prompt below. It will not echo, appear in process arguments, or be written to this repository.');
  console.log('This only stores the key. Research costs require a separate dashboard start or schedule authorization.');
  // With -w LAST, security reads a hidden password itself. Node never handles the secret.
  const result = spawnSync('/usr/bin/security', ['add-generic-password', '-U', '-a', keychainAccount, '-s', keychainService, '-T', '/usr/bin/security', '-w'], { stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
  if (result.status === 0) console.log(`Saved the ${researchProvider.name} research credential to your macOS Keychain. The ${researchProvider.environmentKey} environment override still takes precedence. In the Research lab, recheck the provider and explicitly start the bounded research run. No paid API request made.`);
}
