/**
 * Migraciones numeradas del documento (una por versión de esquema; una publicada no se edita).
 * Todavía no hay ninguna: la versión 1 es la inicial.
 */
import { DOC_VERSION, Doc } from './doc';
import { DocError, sanitizeDoc } from './validate';

export type RawDoc = Record<string, unknown> & { version: number };
export interface Migration { to: number; up(doc: RawDoc): void }
export const MIGRATIONS: Migration[] = [];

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
