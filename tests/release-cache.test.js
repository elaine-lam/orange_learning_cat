import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
function setup(){
 const handlers={}; const calls=[];
 const scope='https://example.com/orange_learning_cat/';
 const cache={match:async key=>{calls.push(['match',typeof key==='string'?key:key.url]);return {version:'installed'};}};
 runInNewContext(source,{URL,self:{registration:{scope},addEventListener:(name,fn)=>handlers[name]=fn},caches:{open:async name=>{calls.push(['open',name]);return cache;}},fetch:async()=>{calls.push(['network']);return {version:'network'};}});
 return {scope,calls,request:async (path,mode)=>{let promise;handlers.fetch({request:{method:'GET',mode,url:new URL(path,scope).href},respondWith:p=>promise=p});return promise;}};
}
test('navigation and JS both come from the installed release',async()=>{const s=setup();assert.equal((await s.request('./?retry=1','navigate')).version,'installed');assert.equal((await s.request('./src/ui/shell.js','cors')).version,'installed');assert.equal(s.calls.filter(x=>x[0]==='network').length,0);const versions=s.calls.filter(x=>x[0]==='open').map(x=>x[1]);assert.equal(new Set(versions).size,1);});
test('cross-origin requests are not handled',async()=>{const s=setup();assert.equal(await s.request('https://api.example.com/data','cors'),undefined);assert.equal(s.calls.length,0);});
