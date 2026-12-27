import { Doc } from './doc';

export interface StoredPhoto { full: Blob; thumb: Blob }

/** Dónde se guarda el documento. En la app es IndexedDB; en las pruebas, memoria. */
export interface DocStorage {
  load(): Promise<unknown>;
  save(doc: Doc): Promise<void>;
  /** Copias automáticas: nombre = `AAAAMMDDHHMMSS-motivo`. */
  putBackup(name: string, doc: unknown): Promise<void>;
  getBackup(name: string): Promise<unknown>;
  deleteBackup(name: string): Promise<void>;
  backupNames(): Promise<string[]>;
  putPhoto(id: string, photo: StoredPhoto): Promise<void>;
  getPhoto(id: string): Promise<StoredPhoto | null>;
  deletePhoto(id: string): Promise<void>;
  photoIds(): Promise<string[]>;
}

export class MemoryStorage implements DocStorage {
  saved: unknown = null;
  readonly backups = new Map<string, unknown>();
  async load(): Promise<unknown> {
    return structuredClone(this.saved);
  }
  async save(doc: Doc): Promise<void> {
    this.saved = structuredClone(doc);
  }
  async putBackup(name: string, doc: unknown): Promise<void> {
    this.backups.set(name, structuredClone(doc));
  }
  async getBackup(name: string): Promise<unknown> {
    return structuredClone(this.backups.get(name) ?? null);
  }
  async deleteBackup(name: string): Promise<void> {
    this.backups.delete(name);
  }
  async backupNames(): Promise<string[]> {
    return [...this.backups.keys()].sort();
  }
  readonly photos = new Map<string, StoredPhoto>();
  async putPhoto(id: string, photo: StoredPhoto): Promise<void> {
    this.photos.set(id, photo);
  }
  async getPhoto(id: string): Promise<StoredPhoto | null> {
    return this.photos.get(id) ?? null;
  }
  async deletePhoto(id: string): Promise<void> {
    this.photos.delete(id);
  }
  async photoIds(): Promise<string[]> {
    return [...this.photos.keys()];
  }
}

export const DB_NAME = 'trastero';
const DOC_STORE = 'doc';
const BACKUP_STORE = 'backups';
const PHOTO_STORE = 'photos';
const DOC_KEY = 'main';

const wrap = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB'));
  });

const done = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB'));
  });

export class IdbStorage implements DocStorage {
  private conn: Promise<IDBDatabase> | null = null;

  private db(): Promise<IDBDatabase> {
    this.conn ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 2);
      req.onupgradeneeded = () => {
        for (const name of [DOC_STORE, BACKUP_STORE, PHOTO_STORE]) {
          if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB'));
    });
    return this.conn;
  }

  private async read(store: string): Promise<IDBObjectStore> {
    return (await this.db()).transaction(store).objectStore(store);
  }

  private async write(store: string, action: (s: IDBObjectStore) => void): Promise<void> {
    const tx = (await this.db()).transaction(store, 'readwrite');
    action(tx.objectStore(store));
    await done(tx);
  }

  async load(): Promise<unknown> {
    return (await wrap<unknown>((await this.read(DOC_STORE)).get(DOC_KEY))) ?? null;
  }
  save(doc: Doc): Promise<void> {
    return this.write(DOC_STORE, (s) => s.put(doc, DOC_KEY));
  }
  putBackup(name: string, doc: unknown): Promise<void> {
    return this.write(BACKUP_STORE, (s) => s.put(doc, name));
  }
  async getBackup(name: string): Promise<unknown> {
    return (await wrap<unknown>((await this.read(BACKUP_STORE)).get(name))) ?? null;
  }
  deleteBackup(name: string): Promise<void> {
    return this.write(BACKUP_STORE, (s) => s.delete(name));
  }
  async backupNames(): Promise<string[]> {
    return (await wrap<IDBValidKey[]>((await this.read(BACKUP_STORE)).getAllKeys())).map(String).sort();
  }
  putPhoto(id: string, photo: StoredPhoto): Promise<void> {
    return this.write(PHOTO_STORE, (s) => s.put(photo, id));
  }
  async getPhoto(id: string): Promise<StoredPhoto | null> {
    return (await wrap<StoredPhoto | undefined>((await this.read(PHOTO_STORE)).get(id))) ?? null;
  }
  deletePhoto(id: string): Promise<void> {
    return this.write(PHOTO_STORE, (s) => s.delete(id));
  }
  async photoIds(): Promise<string[]> {
    return (await wrap<IDBValidKey[]>((await this.read(PHOTO_STORE)).getAllKeys())).map(String);
  }
}
