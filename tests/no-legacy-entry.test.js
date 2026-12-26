import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html=readFileSync(new URL('../index.html', import.meta.url),'utf8');
const shell=readFileSync(new URL('../src/ui/shell.js', import.meta.url),'utf8');
test('legacy entry remains invisible even when old JS sets hidden=false',()=>{
 assert.doesNotMatch(html,/href=["']\.\/legacy\.html/);
 assert.match(html,/<span id="legacy-link" hidden aria-hidden="true" style="display:none!important"><\/span>/);
 assert.match(shell,/if \(retired\) \{ retired.hidden = true; retired.removeAttribute\('href'\); \}/);
 assert.match(html,/data-view="banks"/);
});
