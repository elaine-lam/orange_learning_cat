// Minimal DOM helpers.
export const $ = id => document.getElementById(id);

export const html = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

export function onClick(id, handler) {
  const element = $(id);
  if (element) element.onclick = handler;
}

const isChanged = field => field.matches('select')
  ? field.selectedIndex !== Math.max(0, [...field.options].findIndex(option => option.defaultSelected))
  : 'defaultValue' in field && field.value !== field.defaultValue;

// Does a form inside the container hold input that has not been submitted?
export const hasUnsavedForm = container =>
  [...container.querySelectorAll('form')].some(form => [...form.elements].some(isChanged));

// True while redrawing the container would take away a focused field or typed text.
export function isEditing(container) {
  const focused = document.activeElement;
  return Boolean(focused && container.contains(focused) && focused.matches('input, textarea, select'))
    || hasUnsavedForm(container);
}

export function message(text, isError = false) {
  const element = $('message');
  element.hidden = !text;
  element.classList.toggle('warn', isError);
  element.textContent = text || '';
}

// Show progress, success or error around an async user action.
export async function action(operation, successText = '已完成') {
  try {
    message('處理中…');
    await operation();
    message(successText);
  } catch (error) {
    message(error.message, true);
  }
}
