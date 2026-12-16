import { ADMIN_PAGE_SIZE } from './constants.ts';

/** Keeps the requested page inside 1..pages, so an old or invented page number still shows rows. */
export function paginate(total: number, requested: number, size = ADMIN_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, requested), pages);
  return { total, pages, page, limit: size, offset: (page - 1) * size };
}

/** First, last and the pages around the current one; null is a gap. 1 … 4 5 6 … 12 */
export function pageNumbers(page: number, pages: number): (number | null)[] {
  const shown = [...new Set([1, page - 1, page, page + 1, pages])].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
  return shown.flatMap((n, i) => {
    const gap = i ? n - shown[i - 1] : 1;
    return gap === 1 ? [n] : gap === 2 ? [n - 1, n] : [null, n];
  });
}

/** Link to a table page. Default values are left out to keep the address short. */
export function tableHref(path: string, params: Record<string, string | number>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== '' && value !== 'all' && !(key === 'page' && value === 1)) query.set(key, String(value));
  return query.size ? `${path}?${query}` : path;
}
