import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const staging = mkdtempSync(resolve('.web-build-'));
const destination = resolve(process.env.WEB_ROOT || 'dist');
const index = join(staging, 'index.html');

try {
  const cli = require.resolve('expo/bin/cli');
  const result = spawnSync(process.execPath, [cli, 'export', '--platform', 'web', '--output-dir', staging], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`A exportação web terminou com código ${result.status ?? result.signal}.`);

  const html = readFileSync(index, 'utf8')
    .replace(/<html[^>]*>/, '<html lang="pt-BR">')
    .replace('</head>', '<meta name="theme-color" content="#09090b"><meta name="color-scheme" content="light dark"><meta name="description" content="Contas da casa, planos a dois."><style>html{background:#09090b}</style><link rel="icon" href="/app-192.png"><link rel="apple-touch-icon" href="/app-192.png"><link rel="manifest" href="/manifest.webmanifest"><link rel="stylesheet" href="/sliders.css"></head>');
  writeFileSync(index, html);

  mkdirSync(destination, { recursive: true });
  for (const entry of readdirSync(staging, { withFileTypes: true })) {
    if (entry.name === 'index.html') continue;
    const source = join(staging, entry.name);
    const target = join(destination, entry.name);
    if (entry.isDirectory()) cpSync(source, target, { recursive: true, force: false });
    else renameSync(source, target);
  }
  // Activate the page after the new bundles are ready. Older pages may still request their hashed bundles.
  renameSync(index, join(destination, 'index.html'));
} finally {
  rmSync(staging, { recursive: true, force: true });
}
