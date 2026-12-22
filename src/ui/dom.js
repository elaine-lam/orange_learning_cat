// Minimal DOM helpers.
export const $ = id => document.getElementById(id);

export const html = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

export function onClick(id, handler) {
  const element = $(id);
  if (element) element.onclick = handler;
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
