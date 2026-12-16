// Kept apart from validation.ts so the browser bundle does not include zod.
import { categories, periods, quickFilters, sorts, types } from './constants.ts';

export type Search = {
  location: string; category: '' | (typeof categories)[number]; type: '' | (typeof types)[number]; budget: string;
  quick: (typeof quickFilters)[number]; sort: (typeof sorts)[number]; period: '' | (typeof periods)[number];
};
export const emptySearch: Search = { location: '', category: '', type: '', budget: '', quick: 'all', sort: 'recommended', period: '' };

/** Reads a search back from an address in the browser. The server validates it again before using it. */
export function readSearch(query: string): Search {
  const params = new URLSearchParams(query);
  const pick = <T extends string>(key: keyof Search, allowed: readonly T[]) => allowed.find(v => v === params.get(key));
  const budget = params.get('budget') ?? '', location = (params.get('location') ?? '').trim();
  return {
    location: location.length <= 60 ? location : '', budget: /^\d{1,8}$/.test(budget) ? budget : '',
    category: pick('category', categories) ?? '', type: pick('type', types) ?? '', period: pick('period', periods) ?? '',
    quick: pick('quick', quickFilters) ?? 'all', sort: pick('sort', sorts) ?? 'recommended',
  };
}

/** Address of a page with this search in it. Default values are left out. */
export function searchHref(path: string, search: Partial<Search>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) if (value !== emptySearch[key as keyof Search]) query.set(key, value);
  return query.size ? `${path}?${query}` : path;
}
