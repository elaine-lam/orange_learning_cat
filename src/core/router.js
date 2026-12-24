// View registry. Views are registered by main.js, so nothing here depends on them.
import { app } from './store.js';
import { $, isEditing } from '../ui/dom.js';
import { updateHeader } from '../ui/shell.js';

const views = new Map();

export function registerViews(entries) {
  for (const [name, renderView] of Object.entries(entries)) views.set(name, renderView);
}

// background=true: data refreshed behind the scenes; keep an in-progress quiz and typed text intact.
export function render(background = false) {
  if (!app.session || $('app').hidden) return;
  const tab = app.view === 'quiz' ? 'practice' : app.view;
  document.querySelectorAll('[data-view]').forEach(button => {
    button.classList.toggle('selected', button.dataset.view === tab);
  });
  updateHeader();
  if (background && (app.view === 'quiz' || isEditing($('content')))) return;
  views.get(app.view)?.($('content'));
}

export function navigate(view) {
  app.view = view;
  render();
  window.scrollTo(0, 0);
}
