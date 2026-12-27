/** Copia de seguridad = ZIP con `export.json`. Lo importado se trata como dato no fiable. */
import { Doc } from './doc';
import { migrateDoc } from './migrations';
import { DocError } from './validate';
import { listZip, readEntry, writeZip } from './zip';

export const BACKUP_FORMAT = 'trastero-export';
export const DOC_ENTRY = 'export.json';

export interface ParsedBackup { doc: Doc; exportedAt: string }

export async function buildBackup(doc: Doc, appVersion: string, now = new Date()): Promise<Uint8Array> {
  const json = { format: BACKUP_FORMAT, appVersion, exportedAt: now.toISOString(), doc };
  return writeZip([{ name: DOC_ENTRY, data: new TextEncoder().encode(JSON.stringify(json)), deflate: true }]);
}

export async function parseBackup(bytes: Uint8Array): Promise<ParsedBackup> {
  const entry = listZip(bytes).find((e) => e.name === DOC_ENTRY);
  if (!entry) throw new DocError('format');
  let json: { format?: unknown; exportedAt?: unknown; doc?: unknown } | null;
  try {
    json = JSON.parse(new TextDecoder().decode(await readEntry(bytes, entry)));
  } catch (e) {
    if (e instanceof SyntaxError) throw new DocError('format');
    throw e;
  }
  if (json?.format !== BACKUP_FORMAT) throw new DocError('format');
  return { doc: migrateDoc(json.doc).doc, exportedAt: typeof json.exportedAt === 'string' ? json.exportedAt : '' };
}

/** ¿Toca avisar de que hace mucho que no se exporta? Solo si hay datos que perder. */
export function backupDue(doc: Doc, now = new Date(), days = 14): boolean {
  if (!doc.items.length) return false;
  const ref = Date.parse(doc.lastBackupAt || doc.createdAt);
  return Number.isNaN(ref) || now.getTime() - ref > days * 86_400_000;
}
