import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { emptyRoom, item } from '../testing';
import { buildBackup } from './backup';
import { IdbStorage, MemoryStorage } from './storage';
import { Store } from './store';

describe('Store', () => {
  let store: Store;
  let storage: MemoryStorage;

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    store = TestBed.inject(Store);
    storage = new MemoryStorage();
    store.useStorage(storage);
    await store.load();
  });

  it('crea el documento inicial con estantería y armario', () => {
    expect(store.doc()!.furniture.map((f) => f.kind)).toEqual(['shelf', 'wardrobe']);
    expect(storage.saved).toEqual(store.doc());
  });

  it('guarda, deshace y hace copia diaria', async () => {
    expect(await store.change((d) => d.items.push(item(1)), 'Hecho')).toBe(true);
    expect(store.toast()).toMatchObject({ text: 'Hecho', undo: true });
    expect([...storage.backups.keys()][0]).toMatch(/-diaria$/);
    await store.undo();
    expect(store.doc()!.items).toEqual([]);
    expect(store.canUndo()).toBe(false);
    await store.undo();
  });

  it('si no se puede guardar, no cambia nada', async () => {
    storage.save = () => Promise.reject(new Error('lleno'));
    expect(await store.change((d) => d.items.push(item(1)))).toBe(false);
    expect(store.doc()!.items).toEqual([]);
    expect(store.toast()?.error).toBe(true);
  });

  it('sustituye los datos guardando antes los actuales y permite recuperarlos', async () => {
    await store.change((d) => d.items.push(item(1)));
    await store.replace(emptyRoom());
    expect(store.doc()!.items).toEqual([]);
    const name = (await store.backupNames()).find((n) => n.endsWith('antes-de-restaurar'))!;
    expect(await store.restoreAutoBackup(name)).toBe(true);
    expect(store.doc()!.items.length).toBe(1);
    expect(await store.restoreAutoBackup('no-existe')).toBe(false);
  });

  it('conserva solo 7 copias automáticas', async () => {
    for (let i = 0; i < 9; i++) storage.backups.set(`2020010100000${i}-diaria`, {});
    await store.replace(emptyRoom());
    expect(storage.backups.size).toBe(7);
  });

  it('lee copias y explica los errores', async () => {
    const bytes = await buildBackup(emptyRoom([item(2)]), '0.1.0');
    expect((await store.readBackup(new Blob([bytes as BlobPart])))!.doc.items.length).toBe(1);
    expect(await store.readBackup(new Blob(['nada']))).toBeNull();
    expect(store.toast()?.text).toContain('copia de seguridad');
  });

  it('exporta y apunta la fecha', async () => {
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => undefined;
    HTMLAnchorElement.prototype.click = () => undefined;
    await store.exportBackup();
    expect(store.doc()!.lastBackupAt).not.toBe('');
  });

  it('no pisa datos de una versión más reciente', async () => {
    storage.saved = { ...emptyRoom(), version: 99 };
    store.useStorage(storage);
    await store.load();
    expect(store.doc()).toBeNull();
    expect(store.loadError()).toContain('versión más reciente');
    expect((storage.saved as { version: number }).version).toBe(99);
  });

  it('funciona sobre IndexedDB', async () => {
    const idb = new IdbStorage();
    expect(await idb.load()).toBeNull();
    await idb.save(emptyRoom([item(1)]));
    expect(((await idb.load()) as { items: unknown[] }).items.length).toBe(1);
    await idb.putBackup('b', 1);
    expect(await idb.backupNames()).toEqual(['b']);
    expect(await idb.getBackup('b')).toBe(1);
    await idb.putPhoto('p', { full: new Blob(['a']), thumb: new Blob(['b']) });
    expect(await idb.photoIds()).toEqual(['p']);
    expect(await idb.getPhoto('p')).not.toBeNull();
    await idb.deletePhoto('p');
    expect(await idb.getPhoto('p')).toBeNull();
    await idb.deleteBackup('b');
    expect(await idb.getBackup('b')).toBeNull();
  });
});

describe('Store: fotos', () => {
  it('al arrancar borra solo las fotos que no usa ni el documento ni las copias', async () => {
    TestBed.configureTestingModule({});
    const store = TestBed.inject(Store);
    const storage = new MemoryStorage();
    const blob = new Blob(['x']);
    const [used, inBackup, orphan] = ['a', 'b', 'c'].map((c) => c.repeat(36));
    for (const id of [used, inBackup, orphan]) await storage.putPhoto(id, { full: blob, thumb: blob });
    storage.saved = emptyRoom([item(1, { photos: [used] })]);
    storage.backups.set('1-diaria', emptyRoom([item(1, { photos: [inBackup] })]));
    store.useStorage(storage);
    await store.load();
    expect((await storage.photoIds()).sort()).toEqual([used, inBackup]);
  });
});
