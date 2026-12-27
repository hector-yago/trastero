import { Injectable, computed, signal } from '@angular/core';
import { APP_VERSION } from '../version';
import { ParsedBackup, buildBackup, parseBackup } from './backup';
import { Doc, newDoc } from './doc';
import { deliverFile } from './files';
import { layout } from './geometry';
import { migrateDoc } from './migrations';
import { search } from './search';
import { DocStorage, IdbStorage } from './storage';
import { t } from './t';

const KEEP_BACKUPS = 7;
const MAX_UNDO = 30;

export interface Toast { text: string; error: boolean; undo: boolean }

/** Estado compartido y único punto de escritura: cada cambio se aplica a una copia y solo se confirma si se guarda. */
@Injectable({ providedIn: 'root' })
export class Store {
  private storage: DocStorage = new IdbStorage();
  private readonly state = signal<Doc | null>(null);
  private queue: Promise<unknown> = Promise.resolve();
  private readonly history: Doc[] = [];
  private backupDay = '';
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  readonly doc = this.state.asReadonly();
  readonly loadError = signal('');
  readonly solids = computed(() => (this.doc() ? layout(this.doc()!) : new Map()));
  /** Texto buscado, compartido entre la pantalla Buscar y el plano. */
  readonly query = signal('');
  readonly found = computed(() => new Set(search(this.doc()?.items ?? [], this.query()).map((i) => i.id)));
  readonly toast = signal<Toast | null>(null);
  readonly persisted = signal<boolean | null>(null);
  /** Bulto o mueble seleccionado en el plano. */
  readonly selected = signal<string | null>(null);
  /** Bulto pendiente de «tocar destino». */
  readonly placing = signal<string | null>(null);

  useStorage(storage: DocStorage): void {
    this.storage = storage;
    this.state.set(null);
    this.history.length = 0;
    this.backupDay = '';
  }

  async load(): Promise<void> {
    try {
      const stored = await this.storage.load();
      if (!stored) {
        const fresh = newDoc();
        await this.storage.save(fresh);
        this.state.set(fresh);
      } else {
        const { doc, from, migrated } = migrateDoc(stored);
        if (migrated) {
          await this.autoBackup(`antes-de-migrar-v${from}`, stored);
          await this.storage.save(doc);
        }
        this.state.set(doc);
      }
      this.persisted.set((await navigator.storage?.persist?.()) ?? null);
    } catch (e) {
      this.loadError.set(this.message(e));
    }
  }

  /** Aplica un cambio. Devuelve false si no se pudo guardar (el documento queda como estaba). */
  change(mutate: (doc: Doc) => void, done = ''): Promise<boolean> {
    return this.run(async () => {
      const before = this.current();
      const next = structuredClone(before);
      mutate(next);
      await this.dailyBackup(before);
      await this.storage.save(next);
      this.history.push(before);
      if (this.history.length > MAX_UNDO) this.history.shift();
      this.state.set(next);
      // El «Deshacer» a la vista siempre corresponde al último cambio.
      if (done) this.notify(done, false, true);
      else this.toast.set(null);
    });
  }

  canUndo(): boolean {
    return this.history.length > 0;
  }

  undo(): Promise<boolean> {
    return this.run(async () => {
      const previous = this.history.at(-1);
      if (!previous) return;
      await this.storage.save(previous);
      this.history.pop();
      this.state.set(previous);
      this.toast.set(null);
    });
  }

  notify(text: string, error = false, undo = false): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ text, error, undo });
    if (!error) this.toastTimer = setTimeout(() => this.toast.set(null), 8000);
  }

  async exportBackup(): Promise<void> {
    await this.run(async () => {
      const now = new Date();
      const doc = { ...this.current(), lastBackupAt: now.toISOString() };
      const bytes = await buildBackup(doc, APP_VERSION, now);
      const name = `trastero-${now.toISOString().slice(0, 10)}.zip`;
      const delivery = await deliverFile(new File([bytes as BlobPart], name, { type: 'application/zip' }), name);
      if (!delivery) return;
      await this.storage.save(doc);
      this.state.set(doc);
      this.notify(t('ajustes.copia.hecha'));
    });
  }

  async readBackup(file: Blob): Promise<ParsedBackup | null> {
    try {
      return await parseBackup(new Uint8Array(await file.arrayBuffer()));
    } catch (e) {
      // Cualquier fallo al leer (ZIP dañado, JSON raro) es «no es una copia», salvo que sea más reciente.
      const newer = (e as { code?: unknown }).code === 'newer';
      this.notify(t(newer ? 'errores.masReciente' : 'errores.formato'), true);
      return null;
    }
  }

  /** Sustituye todos los datos, guardando antes una copia automática de lo actual. */
  replace(doc: Doc): Promise<boolean> {
    return this.run(async () => {
      await this.autoBackup('antes-de-restaurar', this.current());
      await this.storage.save(doc);
      this.history.length = 0;
      this.state.set(doc);
      this.notify(t('ajustes.copia.restaurada'));
    });
  }

  backupNames(): Promise<string[]> {
    return this.storage.backupNames();
  }

  async restoreAutoBackup(name: string): Promise<boolean> {
    try {
      return await this.replace(migrateDoc(await this.storage.getBackup(name)).doc);
    } catch (e) {
      this.notify(this.message(e), true);
      return false;
    }
  }

  private current(): Doc {
    const doc = this.doc();
    if (!doc) throw new Error('not loaded');
    return doc;
  }

  /** Serializa las escrituras para que dos operaciones seguidas no se pisen. */
  private run(task: () => Promise<void>): Promise<boolean> {
    const result = this.queue.then(task).then(
      () => true,
      (e: unknown) => {
        this.notify(this.message(e), true);
        return false;
      },
    );
    this.queue = result;
    return result;
  }

  private async dailyBackup(doc: Doc): Promise<void> {
    const day = new Date().toISOString().slice(0, 10);
    if (day === this.backupDay) return;
    const prefix = day.replaceAll('-', '');
    const names = await this.storage.backupNames();
    if (!names.some((n) => n.startsWith(prefix) && n.endsWith('-diaria'))) await this.autoBackup('diaria', doc);
    this.backupDay = day;
  }

  private async autoBackup(reason: string, doc: unknown): Promise<void> {
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
    await this.storage.putBackup(`${stamp}-${reason}`, doc);
    const names = await this.storage.backupNames();
    for (const old of names.slice(0, Math.max(names.length - KEEP_BACKUPS, 0))) await this.storage.deleteBackup(old);
  }

  private message(e: unknown): string {
    const code = (e as { code?: unknown })?.code;
    if (code === 'newer') return t('errores.masReciente');
    if (code === 'format') return t('errores.formato');
    return t('errores.general');
  }
}
