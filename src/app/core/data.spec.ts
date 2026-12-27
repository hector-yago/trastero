import { emptyRoom, item } from '../testing';
import { backupDue, buildBackup, parseBackup } from './backup';
import { DOC_VERSION, newDoc, nextNumber } from './doc';
import { migrateDoc } from './migrations';
import { matches, search } from './search';
import { t } from './t';
import { applyTheme, readTheme } from './theme';
import { sanitizeDoc } from './validate';
import { writeZip } from './zip';

describe('búsqueda', () => {
  const box = item(12, { name: 'Adornos', tags: ['Navidad'], contents: [{ name: 'Árbol pequeño', qty: 1, outSince: '' }], notes: 'frágil' });

  it('ignora tildes y mayúsculas y exige todas las palabras', () => {
    expect(matches(box, 'adornos navidad')).toBe(true);
    expect(matches(box, 'ARBOL fragil')).toBe(true);
    expect(matches(box, 'adornos playa')).toBe(false);
    expect(matches(box, '   ')).toBe(false);
  });

  it('busca por número', () => {
    expect(matches(box, '#12')).toBe(true);
    expect(matches(box, '12')).toBe(true);
    expect(matches(box, '#1')).toBe(false);
    expect(search([item(2, { name: 'ropa' }), item(1, { name: 'ropa' })], 'ropa').map((i) => i.number)).toEqual([1, 2]);
  });
});

describe('documento', () => {
  it('numera sin reutilizar', () => {
    const doc = emptyRoom([item(1), item(2)]);
    doc.items = [doc.items[0]];
    expect(nextNumber(doc)).toBe(3);
  });

  it('sanea datos dudosos sin perder bultos', () => {
    const raw = {
      version: 1, room: { w: 99999, door: { wall: 'techo' } }, furniture: [{ kind: 'x', size: null }],
      items: [{ id: 'a', number: 1 }, { id: 'a', number: 1, color: 'oro', tags: ['', 'ok'], contents: [{ name: '' }, { name: 'x', qty: -3 }], place: { x: -5 } }, {}],
    };
    const doc = sanitizeDoc(raw);
    expect(doc.room.w).toBe(2000);
    expect(doc.room.door.wall).toBe('south');
    expect(doc.furniture[0].kind).toBe('obstacle');
    expect(doc.items.map((i) => i.number)).toEqual([1, 2]);
    expect(doc.items[0].id).not.toBe(doc.items[1].id);
    expect(doc.items[1]).toMatchObject({ color: 'carton', tags: ['ok'], contents: [{ name: 'x', qty: 1, outSince: '' }], place: { x: 0, y: 0 } });
  });

  it('rechaza lo que no es un documento o es más reciente', () => {
    expect(() => sanitizeDoc(null)).toThrow('format');
    expect(() => sanitizeDoc({ ...newDoc(), version: DOC_VERSION + 1 })).toThrow('newer');
    expect(() => migrateDoc('x')).toThrow('format');
    expect(() => migrateDoc({ version: 9 })).toThrow('newer');
  });

  it('aplica las migraciones en orden sin tocar el original', () => {
    const raw = { ...newDoc(), items: [] };
    const next = DOC_VERSION + 1;
    const result = migrateDoc(raw, [{ to: next, up: (d) => { d['createdAt'] = 'migrado'; } }], next);
    expect(result).toMatchObject({ from: DOC_VERSION, migrated: true });
    expect(result.doc.createdAt).toBe('migrado');
    expect(raw.createdAt).not.toBe('migrado');
  });
});

describe('copia de seguridad', () => {
  it('va y vuelve', async () => {
    const doc = emptyRoom([item(1, { name: 'Ñandú' })]);
    const parsed = await parseBackup(await buildBackup(doc, '0.1.0', new Date('2026-12-27T10:00:00Z')));
    expect(parsed.doc.items).toEqual(doc.items);
    expect(parsed.exportedAt).toBe('2026-12-27T10:00:00.000Z');
  });

  it('rechaza ficheros ajenos', async () => {
    const zip = (name: string, text: string) => writeZip([{ name, data: new TextEncoder().encode(text) }]);
    await expect(parseBackup(new Uint8Array(10))).rejects.toThrow();
    await expect(parseBackup(await zip('otro.txt', 'x'))).rejects.toThrow('format');
    await expect(parseBackup(await zip('export.json', '{'))).rejects.toThrow('format');
    await expect(parseBackup(await zip('export.json', '{"format":"otra"}'))).rejects.toThrow('format');
  });

  it('avisa a los 14 días solo si hay bultos', () => {
    const now = new Date('2026-12-27T00:00:00Z');
    const doc = { ...emptyRoom([item(1)]), createdAt: '2026-12-01T00:00:00Z' };
    expect(backupDue(doc, now)).toBe(true);
    expect(backupDue({ ...doc, lastBackupAt: '2026-12-20T00:00:00Z' }, now)).toBe(false);
    expect(backupDue({ ...doc, items: [] }, now)).toBe(false);
  });
});

describe('textos y tema', () => {
  it('sustituye parámetros y devuelve la clave si falta', () => {
    expect(t('ficha.editar', { number: 4 })).toBe('Bulto 4');
    expect(t('no.existe')).toBe('no.existe');
  });

  it('guarda el tema elegido', () => {
    applyTheme('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(readTheme()).toBe('dark');
    applyTheme('system');
    expect(document.documentElement.dataset['theme']).toBeUndefined();
    expect(readTheme()).toBe('system');
  });
});
