/** Copia de seguridad = ZIP con `export.json` y `photos/`. Lo importado se trata como dato no fiable. */
import { Doc } from './doc';
import { migrateDoc } from './migrations';
import { StoredPhoto } from './storage';
import { DocError } from './validate';
import { ZipInput, listZip, readEntry, writeZip } from './zip';

export const BACKUP_FORMAT = 'trastero-export';
export const DOC_ENTRY = 'export.json';

const PHOTO_ENTRY = /^photos\/([0-9a-f-]{36})(-t)?\.jpg$/;

export type Photos = Map<string, StoredPhoto>;
export interface ParsedBackup { doc: Doc; exportedAt: string; photos: Photos }

const bytesOf = async (blob: Blob): Promise<Uint8Array> => new Uint8Array(await blob.arrayBuffer());

export async function buildBackup(doc: Doc, appVersion: string, now = new Date(), photos: Photos = new Map()): Promise<Uint8Array> {
  const json = { format: BACKUP_FORMAT, appVersion, exportedAt: now.toISOString(), doc };
  const entries: ZipInput[] = [{ name: DOC_ENTRY, data: new TextEncoder().encode(JSON.stringify(json)), deflate: true }];
  for (const [id, photo] of photos) {
    entries.push({ name: `photos/${id}.jpg`, data: await bytesOf(photo.full) });
    entries.push({ name: `photos/${id}-t.jpg`, data: await bytesOf(photo.thumb) });
  }
  return writeZip(entries);
}

export async function parseBackup(bytes: Uint8Array): Promise<ParsedBackup> {
  const entries = listZip(bytes);
  const entry = entries.find((e) => e.name === DOC_ENTRY);
  if (!entry) throw new DocError('format');
  let json: { format?: unknown; exportedAt?: unknown; doc?: unknown } | null;
  try {
    json = JSON.parse(new TextDecoder().decode(await readEntry(bytes, entry)));
  } catch (e) {
    if (e instanceof SyntaxError) throw new DocError('format');
    throw e;
  }
  if (json?.format !== BACKUP_FORMAT) throw new DocError('format');
  const doc = migrateDoc(json.doc).doc;
  const read = async (name: string): Promise<Blob | null> => {
    const found = entries.find((e) => e.name === name && PHOTO_ENTRY.test(name));
    return found ? new Blob([(await readEntry(bytes, found)) as BlobPart], { type: 'image/jpeg' }) : null;
  };
  const photos: Photos = new Map();
  for (const id of doc.items.flatMap((i) => i.photos)) {
    const full = await read(`photos/${id}.jpg`);
    if (full) photos.set(id, { full, thumb: (await read(`photos/${id}-t.jpg`)) ?? full });
  }
  return { doc, photos, exportedAt: typeof json.exportedAt === 'string' ? json.exportedAt : '' };
}

/** ¿Toca avisar de que hace mucho que no se exporta? Solo si hay datos que perder. */
export function backupDue(doc: Doc, now = new Date(), days = 14): boolean {
  if (!doc.items.length) return false;
  const ref = Date.parse(doc.lastBackupAt || doc.createdAt);
  return Number.isNaN(ref) || now.getTime() - ref > days * 86_400_000;
}
