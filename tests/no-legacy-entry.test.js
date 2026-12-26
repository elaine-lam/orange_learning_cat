import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html=readFileSync(new URL('../index.html', import.meta.url),'utf8');
const shell=readFileSync(new URL('../src/ui/shell.js', import.meta.url),'utf8');
test('main entry has no legacy link or stale shell lookup',()=>{
 assert.doesNotMatch(html,/legacy-link|href=["']\.\/legacy\.html/);
 assert.doesNotMatch(shell,/legacy-link/);
 assert.match(html,/data-view="banks"/);
});
