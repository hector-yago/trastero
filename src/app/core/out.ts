/** Lo que está fuera del trastero y las temporadas. */
import { Doc, Item, Season, nextSeq } from './doc';

/** Fecha local de hoy `AAAA-MM-DD`. */
export function today(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export const isOut = (item: Item): boolean => !!item.outSince || item.contents.some((c) => c.outSince);

/** `content` es el índice en el contenido, o -1 si es el bulto entero. */
export interface OutEntry { item: Item; content: number; name: string; since: string }

/** Lo que está fuera, de lo más antiguo a lo más reciente. */
export function outList(doc: Doc): OutEntry[] {
  return doc.items
    .flatMap((item) => [
      ...(item.outSince ? [{ item, content: -1, name: item.name, since: item.outSince }] : []),
      ...item.contents.map((c, i) => ({ item, content: i, name: c.name, since: c.outSince })).filter((e) => e.since),
    ])
    .sort((a, b) => a.since.localeCompare(b.since) || a.item.number - b.item.number);
}

export function giveBack(doc: Doc, itemId: string, content: number): void {
  const item = doc.items.find((i) => i.id === itemId);
  if (!item) return;
  if (content >= 0) {
    if (item.contents[content]) item.contents[content].outSince = '';
    return;
  }
  item.outSince = '';
  // Vuelve a su sitio, encima de lo que se haya puesto allí mientras tanto.
  if (item.place) item.place.seq = nextSeq(doc);
}

/** ¿El mes está dentro de la temporada o es el anterior a que empiece? */
export function inSeason(season: Season, month: number): boolean {
  const start = season.from === 1 ? 12 : season.from - 1;
  return start <= season.to ? month >= start && month <= season.to : month >= start || month <= season.to;
}

export function activeSeasons(doc: Doc, now: Date): { tag: string; numbers: string }[] {
  const month = now.getMonth() + 1;
  return doc.seasons
    .filter((s) => inSeason(s, month))
    .map((s) => ({
      tag: s.tag,
      numbers: doc.items
        .filter((i) => i.tags.some((tag) => tag.toLowerCase() === s.tag.toLowerCase()))
        .map((i) => '#' + i.number)
        .join(', '),
    }))
    .filter((s) => s.numbers);
}
