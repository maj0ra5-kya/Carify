// Pubblica Carify su Vercel: costruisce la PWA, la mette in push-server/public (pagine statiche)
// e pubblica il progetto Vercel, che contiene anche il server (account, sincronizzazione, notifiche, calendario).
// Uso: npm run deploy
import { execSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const server = join(root, 'push-server');

execSync('node pwa/build.mjs', { cwd: root, stdio: 'inherit' });
rmSync(join(server, 'public'), { recursive: true, force: true });
cpSync(join(root, 'web-build'), join(server, 'public'), { recursive: true });
rmSync(join(server, 'public', 'metadata.json'), { force: true });
execSync('npx vercel deploy --prod --yes', { cwd: server, stdio: 'inherit' });
console.log('\nCarify pubblicata: https://carifyapp.vercel.app');
