// Sets the admin login: asks for an email and password, and saves the email and the password's hash in .env.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { hashPassword } from '../lib/password.ts';

if (!existsSync('.env')) { console.error('Copy .env.example to .env first.'); process.exit(1); }
if (!process.stdin.isTTY) { console.error('Run this in a terminal, so the password can be typed.'); process.exit(1); }
let hidden = false;
const output = new Writable({ write(chunk, _, done) { if (!hidden) process.stdout.write(chunk); done(); } });
const rl = createInterface({ input: process.stdin, output, terminal: true });
const ask = async question => (await rl.question(question)).trim();
async function askHidden(question) {
  process.stdout.write(question);
  hidden = true;
  const answer = await rl.question('');
  hidden = false;
  process.stdout.write('\n');
  return answer;
}

let env = readFileSync('.env', 'utf8');
const value = key => env.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1].trim() ?? '';
const set = (key, v) => { const line = new RegExp(`^${key}=.*$`, 'm'); env = line.test(env) ? env.replace(line, () => `${key}=${v}`) : `${env.trimEnd()}\n${key}=${v}\n`; };

const now = value('ADMIN_EMAILS');
const emails = (await ask(`Admin email${now ? ` [${now}]` : ''}: `)) || now;
if (!emails.split(',').every(e => /^[^\s@]+@[^\s@]+$/.test(e.trim()))) { console.error('That is not a valid email address. Nothing was changed.'); process.exit(1); }
const password = await askHidden('New password (at least 5 characters, hidden while you type): ');
if (password.length < 5 || password.length > 200) { console.error('Use 5 to 200 characters. Nothing was changed.'); process.exit(1); }
if (password !== await askHidden('Type it again: ')) { console.error('The passwords do not match. Nothing was changed.'); process.exit(1); }
rl.close();
set('ADMIN_EMAILS', emails); set('ADMIN_PASSWORD_HASH', await hashPassword(password));
writeFileSync('.env', env);
console.log('Saved. Restart the app to use it: docker compose up -d');
