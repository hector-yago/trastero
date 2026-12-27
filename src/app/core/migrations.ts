/** Migraciones numeradas del documento (una por versión de esquema; una publicada no se edita). */
import { DOC_VERSION, Doc, FurnitureKind, Size, defaultSections } from './doc';
import { DocError, sanitizeDoc } from './validate';

export type RawDoc = Record<string, unknown> & { version: number };
export interface Migration { to: number; up(doc: RawDoc): void }
type Loose = Record<string, unknown>;
const rows = (v: unknown): Loose[] => (Array.isArray(v) ? v.filter((x): x is Loose => !!x && typeof x === 'object') : []);

export const MIGRATIONS: Migration[] = [
  {
    // Baldas en los muebles, bultos dentro de ellas y fotos.
    to: 2,
    up(doc) {
      for (const f of rows(doc['furniture'])) {
        const size = f['size'] as Size | undefined;
        if (size) f['sections'] ??= defaultSections(f['kind'] as FurnitureKind, size);
      }
      for (const i of rows(doc['items'])) {
        i['photos'] ??= [];
        if (i['place']) (i['place'] as Loose)['level'] ??= '';
      }
    },
  },
  {
    // Cosas fuera y temporadas.
    to: 3,
    up(doc) {
      doc['seasons'] ??= [];
      for (const i of rows(doc['items'])) {
        i['outSince'] ??= '';
        for (const c of rows(i['contents'])) c['outSince'] ??= '';
      }
    },
  },
  {
    // Puerta con sentido de apertura, vigas, luces, enchufes y bultos redondos.
    to: 4,
    up(doc) {
      const door = (doc['room'] as Loose | undefined)?.['door'] as Loose | undefined;
      if (door) {
        door['height'] ??= 200;
        door['hinge'] ??= 'left';
        door['opens'] ??= 'out';
      }
      doc['fixtures'] ??= [];
      for (const f of rows(doc['furniture'])) f['z'] ??= 0;
      for (const i of rows(doc['items'])) i['shape'] ??= 'box';
    },
  },
];

/** Lleva un documento a la versión actual y lo sanea. No modifica el original. */
export function migrateDoc(
  raw: unknown, migrations: Migration[] = MIGRATIONS, target: number = DOC_VERSION,
): { doc: Doc; from: number; migrated: boolean } {
  if (!raw || typeof raw !== 'object' || !Number.isInteger((raw as RawDoc).version)) throw new DocError('format');
  const copy = structuredClone(raw) as RawDoc;
  const from = copy.version;
  if (from > target) throw new DocError('newer');
  for (const m of [...migrations].sort((a, b) => a.to - b.to)) {
    if (m.to <= copy.version || m.to > target) continue;
    m.up(copy);
    copy.version = m.to;
  }
  // Ya migrado hasta `target`: el saneado comprueba la forma de la versión actual.
  return { doc: sanitizeDoc({ ...copy, version: DOC_VERSION }), from, migrated: from !== copy.version };
}
