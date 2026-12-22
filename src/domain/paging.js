// Splits a list into pages. Pure.
// size 'all' puts everything on one page; an out-of-range page is clamped.
export function paginate(list, page, size) {
  const perPage = size === 'all' ? Math.max(list.length, 1) : Math.max(1, Number(size) || 20);
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  const current = Math.min(Math.max(1, Number(page) || 1), pages);
  const start = (current - 1) * perPage;
  const items = list.slice(start, start + perPage);
  return { items, page: current, pages, from: items.length ? start + 1 : 0, to: start + items.length };
}
