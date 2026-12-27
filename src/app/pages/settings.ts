import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ParsedBackup } from '../core/backup';
import { FURNITURE_KINDS, FurnitureKind, WALLS, Wall, defaultSections, newId } from '../core/doc';
import { pickFile } from '../core/files';
import { Store } from '../core/store';
import { t } from '../core/t';
import { THEMES, Theme, applyTheme, readTheme } from '../core/theme';
import { MAX_CM, MAX_TEXT } from '../core/validate';
import { APP_VERSION } from '../version';

const NEW_SIZE: Record<FurnitureKind, { w: number; d: number; h: number }> = {
  shelf: { w: 90, d: 40, h: 180 },
  wardrobe: { w: 100, d: 55, h: 200 },
  obstacle: { w: 30, d: 30, h: 250 },
};

const MONTHS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, name: new Date(2000, i, 1).toLocaleDateString('es-ES', { month: 'long' }) }));

const date = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-ES', { dateStyle: 'long' });
};

/** `AAAAMMDDHHMMSS-motivo` → texto legible. */
export const backupLabel = (name: string): string => {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})\d{2}-(.*)$/.exec(name);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]} UTC (${m[6].replaceAll('-', ' ')})` : name;
};

@Component({
  selector: 'app-settings',
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.html',
})
export class SettingsPage implements OnInit {
  protected readonly t = t;
  protected readonly store = inject(Store);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly walls = WALLS;
  protected readonly kinds = FURNITURE_KINDS;
  protected readonly themes = THEMES;
  protected readonly version = APP_VERSION;
  protected readonly backupLabel = backupLabel;
  protected pick = pickFile;

  private readonly side = [Validators.required, Validators.min(50), Validators.max(MAX_CM)];
  private readonly span = [Validators.required, Validators.min(0), Validators.max(MAX_CM)];
  protected readonly room = this.fb.group({
    w: [250, this.side], d: [200, this.side], h: [250, this.side], measured: [false],
    wall: ['south' as Wall], offset: [0, this.span], width: [80, this.span],
  });
  protected readonly theme = signal<Theme>(readTheme());
  protected readonly preview = signal<ParsedBackup | null>(null);
  protected readonly auto = signal<string[]>([]);
  protected readonly error = signal('');

  protected readonly furniture = computed(() => this.store.doc()!.furniture);
  protected readonly seasons = computed(() => this.store.doc()!.seasons);
  protected readonly months = MONTHS;
  protected readonly tags = computed(() => [...new Set(this.store.doc()!.items.flatMap((i) => i.tags))].sort((a, b) => a.localeCompare(b, 'es')));
  protected readonly lastBackup = computed(() => {
    const at = this.store.doc()!.lastBackupAt;
    return at ? t('ajustes.copia.ultima', { date: date(at) }) : t('ajustes.copia.ninguna');
  });
  protected readonly previewText = computed(() => {
    const p = this.preview();
    return p ? t('ajustes.copia.resumen', { date: date(p.exportedAt), count: p.doc.items.length }) : '';
  });
  protected readonly persistText = computed(() => {
    const p = this.store.persisted();
    return t('ajustes.datos.' + (p === true ? 'protegido' : p === false ? 'sinProteger' : 'desconocido'));
  });

  ngOnInit(): void {
    this.fill();
    void this.refreshAuto();
  }

  private fill(): void {
    const { door, ...room } = this.store.doc()!.room;
    this.room.reset({ ...room, ...door });
  }

  private async refreshAuto(): Promise<void> {
    this.auto.set((await this.store.backupNames()).reverse());
  }

  protected async saveRoom(): Promise<void> {
    this.error.set('');
    if (this.room.invalid) {
      this.error.set(t('ajustes.trastero.revisa'));
      return;
    }
    const v = this.room.getRawValue();
    await this.store.change((doc) => {
      doc.room = {
        w: Math.round(v.w), d: Math.round(v.d), h: Math.round(v.h), measured: v.measured,
        door: { wall: v.wall, offset: Math.round(v.offset), width: Math.round(v.width) },
      };
    }, t('ajustes.trastero.guardado'));
  }

  protected async addFurniture(kind: FurnitureKind): Promise<void> {
    await this.store.change((doc) => {
      const size = { ...NEW_SIZE[kind] };
      doc.furniture.push({ id: newId(), kind, name: t('muebles.' + kind), size, x: 0, y: 0, rotated: false, sections: defaultSections(kind, size) });
    });
  }

  protected async addSeason(tag: HTMLInputElement, from: string, to: string): Promise<void> {
    const name = tag.value.trim().slice(0, MAX_TEXT);
    if (!name) return;
    await this.store.change((doc) => {
      doc.seasons = [...doc.seasons.filter((s) => s.tag !== name), { tag: name, from: Number(from), to: Number(to) }];
    });
    tag.value = '';
  }

  protected async removeSeason(tag: string): Promise<void> {
    await this.store.change((doc) => (doc.seasons = doc.seasons.filter((s) => s.tag !== tag)), t('ajustes.temporadas.quitada'));
  }

  protected setTheme(theme: Theme): void {
    applyTheme(theme);
    this.theme.set(theme);
  }

  protected async createBackup(): Promise<void> {
    await this.store.exportBackup();
  }

  protected async chooseBackup(): Promise<void> {
    const file = await this.pick('.zip,application/zip');
    if (file) this.preview.set(await this.store.readBackup(file));
  }

  protected async restore(): Promise<void> {
    const p = this.preview();
    if (!p || !(await this.store.replace(p.doc, p.photos))) return;
    this.preview.set(null);
    this.fill();
    await this.refreshAuto();
  }

  protected async restoreAuto(name: string): Promise<void> {
    if (!window.confirm(t('ajustes.copia.confirmarAuto', { name: backupLabel(name) }))) return;
    if (await this.store.restoreAutoBackup(name)) {
      this.fill();
      await this.refreshAuto();
    }
  }
}
