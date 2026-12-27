import { Item } from './doc';

/** Minúsculas y sin tildes, para comparar textos. */
export const normalize = (text: string): string =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/**
 * Todas las palabras deben aparecer en el número, nombre, etiquetas, contenido o notas.
 * `#12` busca exactamente el bulto número 12.
 */
export function matches(item: Item, query: string): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  const text = normalize([item.name, ...item.tags, ...item.contents.map((c) => c.name), item.notes].join(' \n '));
  return words.every((w) => (/^#\d+$/.test(w) ? Number(w.slice(1)) === item.number : text.includes(w) || String(item.number) === w));
}

export const search = (items: Item[], query: string): Item[] =>
  items.filter((i) => matches(i, query)).sort((a, b) => a.number - b.number);
