/**
 * Build the single deployed JS bundle from readable, feature-based source files.
 * No third-party dependencies: node scripts/build.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const sourceFiles = [
  '01-state.js',
  '02-auth.js',
  '03-sync.js',
  '04-ui.js',
  '05-practice.js',
  '06-diagnostic.js',
  '07-banks.js',
  '08-progress-settings.js',
  '09-startup.js'
];
const source = sourceFiles.map(file => readFileSync(join(projectRoot, 'src', 'app', file), 'utf8').trimEnd()).join('\n\n');
const bundle = `/** Auto-built from src/app; edit source modules, not this file. */\n'use strict';\n(() => {\n${source}\n})();\n`;
writeFileSync(join(projectRoot, 'assets', 'js', 'app.js'), bundle);
console.log(`Built assets/js/app.js from ${sourceFiles.length} source modules.`);
