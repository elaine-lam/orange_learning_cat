import test from 'node:test';
import assert from 'node:assert/strict';
import { bankDisplayName, bankCountLabel, bankDisplayLabel } from '../src/domain/questions.js';
const bank={title:'我的原有題庫 · 599 題'};
test('historical title displays actual loaded count and updates as questions are added',()=>{
 assert.equal(bankDisplayLabel(bank,Array(659)), '我的原有題庫 · 659 題');
 assert.equal(bankDisplayLabel(bank,Array(660)), '我的原有題庫 · 660 題');
 assert.equal(bank.title,'我的原有題庫 · 599 題');
});
test('not yet loaded is distinct from empty',()=>{
 assert.equal(bankCountLabel(undefined),'待同步');
 assert.equal(bankCountLabel([]),'0 題');
});
test('custom names are preserved',()=>{
 assert.equal(bankDisplayName({title:'N2 50 題'}),'N2 50 題');
 assert.equal(bankDisplayLabel({title:'匯入的自訂題目'},Array(3)),'匯入的自訂題目 · 3 題');
});
