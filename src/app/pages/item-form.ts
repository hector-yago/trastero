import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { pickImageFile } from '../core/photos';
import { COLORS, ColorKey, Content, ITEM_KINDS, Item, ItemKind, SHAPES, Shape, newId, nextNumber, nextSeq } from '../core/doc';
import { today } from '../core/out';
import { shortDate } from '../core/where';
import { Store } from '../core/store';
import { t } from '../core/t';
import { MAX_CM, MAX_NOTES, MAX_TEXT } from '../core/validate';
import { Ic } from '../shared/ic';
import { Photo } from '../shared/photo';

const PRESETS = [
  { label: t('ficha.pequena'), w: 40, d: 30, h: 25 },
  { label: t('ficha.mediana'), w: 50, d: 40, h: 35 },
  { label: t('ficha.grande'), w: 60, d: 45, h: 45 },
];

@Component({
  selector: 'app-item-form',
  imports: [ReactiveFormsModule, RouterLink, Ic, Photo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './item-form.html',
  styles: `
    .swatches { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .swatches button { width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--fg); font-weight: 700; font-size: 1.1rem; }
    .content { display: flex; gap: 4px; align-items: center; }
    .content > span:first-child { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .add { display: flex; gap: 8px; margin-bottom: 12px; }
    .add input { flex: 1; }
    .add input[type='number'] { flex: 0 0 72px; }
    .photos { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
    .photos > div { display: grid; gap: 4px; justify-items: center; }
    fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
    legend { color: var(--muted); font-size: 0.87rem; margin-bottom: 4px; }
  `,
})
export class ItemFormPage implements OnInit {
  /** Parámetro de ruta: identificador del bulto o `nuevo`. */
  readonly id = input.required<string>();
  /** `3d` si se llegó desde la vista 3D: al colocar se vuelve allí. */
  readonly volver = input<string>();

  protected readonly t = t;
  protected readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly kinds = ITEM_KINDS;
  protected readonly colors = COLORS;
  protected readonly shapes = SHAPES;
  protected readonly shape = signal<Shape>('box');
  protected readonly presets = PRESETS;

  private readonly size = [Validators.required, Validators.min(1), Validators.max(MAX_CM)];
  protected readonly form = this.fb.group({
    number: [1, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
    kind: ['box' as ItemKind],
    name: ['', Validators.maxLength(MAX_TEXT)],
    w: [50, this.size],
    d: [40, this.size],
    h: [35, this.size],
    notes: ['', Validators.maxLength(MAX_NOTES)],
  });
  protected readonly color = signal<ColorKey>('carton');
  protected readonly tags = signal<string[]>([]);
  protected readonly contents = signal<Content[]>([]);
  protected readonly photos = signal<string[]>([]);
  protected readonly outSince = signal('');
  protected readonly shortDate = shortDate;
  protected readonly busy = signal(false);
  protected pick = pickImageFile;
  protected readonly error = signal('');
  protected readonly existing = signal<Item | null>(null);
  protected readonly missing = signal(false);

  /** Etiquetas usadas en otros bultos, para no escribirlas dos veces. */
  protected readonly suggestions = computed(() =>
    [...new Set(this.store.doc()!.items.flatMap((i) => i.tags))].filter((tag) => !this.tags().includes(tag)).sort((a, b) => a.localeCompare(b, 'es')),
  );

  ngOnInit(): void {
    this.reset();
  }

  private reset(): void {
    const doc = this.store.doc()!;
    const item = doc.items.find((i) => i.id === this.id()) ?? null;
    this.existing.set(item);
    this.missing.set(!item && this.id() !== 'nuevo');
    this.color.set(item?.color ?? 'carton');
    this.shape.set(item?.shape ?? 'box');
    this.tags.set([...(item?.tags ?? [])]);
    this.contents.set((item?.contents ?? []).map((c) => ({ ...c })));
    this.photos.set([...(item?.photos ?? [])]);
    this.outSince.set(item?.outSince ?? '');
    this.error.set('');
    this.form.reset({
      number: item?.number ?? nextNumber(doc), kind: item?.kind ?? 'box', name: item?.name ?? '',
      w: item?.size.w ?? 50, d: item?.size.d ?? 40, h: item?.size.h ?? 35, notes: item?.notes ?? '',
    });
  }

  protected preset(p: { w: number; d: number; h: number }): void {
    this.form.patchValue({ w: p.w, d: p.d, h: p.h });
  }

  protected addTag(input: HTMLInputElement | string): void {
    const value = (typeof input === 'string' ? input : input.value).trim().slice(0, MAX_TEXT);
    if (value && !this.tags().some((tag) => tag.toLowerCase() === value.toLowerCase())) this.tags.update((tags) => [...tags, value]);
    if (typeof input !== 'string') input.value = '';
  }

  protected removeTag(tag: string): void {
    this.tags.update((tags) => tags.filter((x) => x !== tag));
  }

  protected addContent(name: HTMLInputElement, qty: HTMLInputElement): void {
    const value = name.value.trim().slice(0, MAX_TEXT);
    if (!value) return;
    const count = Math.min(Math.max(Math.round(Number(qty.value)) || 1, 1), 9999);
    this.contents.update((list) => [...list, { name: value, qty: count, outSince: '' }]);
    name.value = '';
    qty.value = '1';
    name.focus();
  }

  protected changeQty(index: number, delta: number): void {
    this.contents.update((list) => list.map((c, i) => (i === index ? { ...c, qty: Math.min(Math.max(c.qty + delta, 1), 9999) } : c)));
  }

  protected toggleContentOut(index: number): void {
    this.contents.update((list) => list.map((c, i) => (i === index ? { ...c, outSince: c.outSince ? '' : today() } : c)));
  }

  protected toggleOut(): void {
    this.outSince.set(this.outSince() ? '' : today());
  }

  protected removeContent(index: number): void {
    this.contents.update((list) => list.filter((_, i) => i !== index));
  }

  protected async addPhoto(): Promise<void> {
    const file = await this.pick();
    if (!file) return;
    this.busy.set(true);
    const id = await this.store.addPhoto(file);
    this.busy.set(false);
    if (id) this.photos.update((list) => [...list, id]);
  }

  protected removePhoto(id: string): void {
    this.photos.update((list) => list.filter((x) => x !== id));
  }

  /** Guarda y devuelve el id del bulto, o null si no se pudo. */
  private async persist(): Promise<string | null> {
    this.error.set('');
    // Lo redondo solo tiene diámetro.
    if (this.shape() === 'round') this.form.controls.d.setValue(this.form.controls.w.value);
    if (this.form.invalid) {
      this.error.set(t('ficha.revisa'));
      return null;
    }
    const v = this.form.getRawValue();
    const current = this.existing();
    if (this.store.doc()!.items.some((i) => i.number === v.number && i.id !== current?.id)) {
      this.error.set(t('ficha.numeroRepetido'));
      return null;
    }
    const id = current?.id ?? newId();
    const ok = await this.store.change((doc) => {
      const before = doc.items.find((i) => i.id === id);
      let place = before?.place ?? null;
      // Lo devuelto queda encima de lo que se haya puesto en su sitio mientras tanto.
      if (before?.outSince && !this.outSince() && place) place = { ...place, seq: nextSeq(doc) };
      const data: Item = {
        id, number: v.number, kind: v.kind, name: v.name.trim(), size: { w: Math.round(v.w), d: Math.round(this.shape() === 'round' ? v.w : v.d), h: Math.round(v.h) },
        shape: this.shape(),
        color: this.color(), tags: this.tags(), contents: this.contents(), notes: v.notes.trim(),
        photos: this.photos(), place, outSince: this.outSince(),
      };
      const index = doc.items.findIndex((i) => i.id === id);
      if (index < 0) doc.items.push(data);
      else doc.items[index] = data;
      doc.lastNumber = Math.max(doc.lastNumber, v.number);
    }, t('ficha.guardado', { number: v.number }));
    return ok ? id : null;
  }

  protected async save(): Promise<void> {
    if (await this.persist()) await this.router.navigate(['/bultos']);
  }

  protected async saveAndNew(): Promise<void> {
    if (!(await this.persist())) return;
    this.existing.set(null);
    this.color.set('carton');
    this.tags.set([]);
    this.contents.set([]);
    this.photos.set([]);
    this.outSince.set('');
    const { w, d, h, kind } = this.form.getRawValue();
    this.form.reset({ number: nextNumber(this.store.doc()!), kind, name: '', w, d, h, notes: '' });
    await this.router.navigate(['/bulto', 'nuevo'], { replaceUrl: true, queryParamsHandling: 'preserve' });
    window.scrollTo?.(0, 0);
  }

  protected async place(): Promise<void> {
    const id = await this.persist();
    if (!id) return;
    this.store.query.set('');
    this.store.selected.set(null);
    this.store.placing.set(id);
    await this.router.navigate([this.volver() === '3d' ? '/3d' : '/plano']);
  }

  protected async remove(): Promise<void> {
    const item = this.existing();
    if (!item) return;
    const ok = await this.store.change((doc) => {
      doc.items = doc.items.filter((i) => i.id !== item.id);
    }, t('ficha.eliminado', { number: item.number }));
    if (ok) await this.router.navigate(['/bultos']);
  }
}
