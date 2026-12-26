// The frame around every view: header, status tags and navigation visibility.
import { app } from '../core/store.js';
import { $ } from './dom.js';

export function updateHeader() {
  const level = app.data.levelProfile?.result?.estimated;
  const declared = app.data.levelProfile?.declared;
  $('connectivity').textContent = navigator.onLine ? '線上' : '離線';
  $('header-level').textContent = level
    ? `暫定程度 ${level}`
    : declared && declared !== 'unknown' ? `自評 ${declared}` : '程度待評估';
}

export function showShell() {
  $('login').hidden = true;
  $('app').hidden = false;
  $('logout').hidden = false;
  $('identity').textContent = app.data.profile?.role === 'owner' ? '管理員' : '學習會員';
  // A previously cached HTML shell may still contain the retired anchor.
  const retired = $('legacy-link');
  if (retired) { retired.hidden = true; retired.removeAttribute('href'); }
}

// Also closes an account that was opened from the cache before the server refused it.
export function showLogin() {
  $('app').hidden = true;
  $('content').innerHTML = '';
  $('login').hidden = false;
}
