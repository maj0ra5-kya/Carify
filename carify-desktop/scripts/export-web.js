// Esporta l'app Expo (../carify-app) per il web e la copia in ./web
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const app = path.resolve(__dirname, '..', '..', 'carify-app');
const out = path.resolve(__dirname, '..', 'web');
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';

execSync(`${npx} expo export --platform web --output-dir "${out}" --clear`, { cwd: app, stdio: 'inherit', shell: true });
console.log(`\nApp web esportata in ${out}`);
