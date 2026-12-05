import { spawnSync } from 'node:child_process';
import { keychainAccount, keychainService, readResearchCredential } from '../server/credentials.js';

const option = process.argv[2];
if (option && !['--status', '--remove'].includes(option)) {
  console.error('Usage: npm run setup:research -- [--status|--remove]');
  process.exitCode = 1;
} else if (option === '--status') {
  const credential = await readResearchCredential();
  console.log(credential.apiKey ? `Research credential available (${credential.source}). No API request made.` : 'No usable research credential found. No API request made.');
} else if (process.platform !== 'darwin') {
  console.log('On this system, set OPENAI_API_KEY through your local secret manager before starting Oakspan. Do not paste it into chat or commit an env file. No API request made.');
  process.exitCode = 1;
} else if (!process.stdin.isTTY) {
  console.error('Run this command in your own interactive terminal. Secrets are never accepted as command-line arguments.');
  process.exitCode = 1;
} else if (option === '--remove') {
  const result = spawnSync('/usr/bin/security', ['delete-generic-password', '-a', keychainAccount, '-s', keychainService], { stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
  if (result.status === 0) console.log('Oakspan Keychain credential removed. Any OPENAI_API_KEY environment override is unchanged.');
} else {
  console.log('Create a dedicated OpenAI API project/key with billing enabled and a low provider-side budget alert. ChatGPT subscriptions do not include API credits.');
  console.log('Paste the API key at the macOS password prompt below. It will not echo, appear in process arguments, or be written to this repository.');
  console.log('This only stores the key. Research costs require a separate dashboard start or schedule authorization.');
  // With -w LAST, security reads a hidden password itself. Node never handles the secret.
  const result = spawnSync('/usr/bin/security', ['add-generic-password', '-U', '-a', keychainAccount, '-s', keychainService, '-T', '/usr/bin/security', '-w'], { stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
  if (result.status === 0) console.log('Saved to your macOS Keychain. In Operations, recheck the provider and explicitly start the bounded research run. No paid API request made.');
}
