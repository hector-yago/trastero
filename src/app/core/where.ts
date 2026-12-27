import { Doc, Item, findLevel } from './doc';
import { Solid } from './geometry';
import { t } from './t';

/** `AAAA-MM-DD` → `DD/MM/AAAA`. */
export const shortDate = (day: string): string => day.split('-').reverse().join('/');

/** «balda 2» o «hueco 1, balda 2», contando desde abajo y desde la izquierda. */
export function levelName(doc: Doc, levelId: string): string {
  const ref = findLevel(doc, levelId);
  if (!ref) return '';
  const params = { section: ref.sectionIndex + 1, level: ref.levelIndex + 1 };
  return t(ref.furniture.sections.length > 1 ? 'muebles.huecoBalda' : 'muebles.balda', params);
}

/** Texto de dónde está un bulto. */
export function whereIs(doc: Doc, item: Item, solids: Map<string, Solid>): string {
  if (item.outSince) return t('fuera.desde', { date: shortDate(item.outSince) });
  if (!item.place) return t('buscar.sinColocar');
  const ref = item.place.level ? findLevel(doc, item.place.level) : null;
  if (ref) return `${ref.furniture.name}, ${levelName(doc, item.place.level)}`;
  const z = solids.get(item.id)?.z ?? 0;
  return z ? t('buscar.colocado', { z }) : t('buscar.enSuelo');
}
