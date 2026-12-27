import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Furniture, Section, dropOrphans, hasSections, newId } from '../core/doc';
import { Store } from '../core/store';
import { t } from '../core/t';
import { MAX_CM, MAX_TEXT } from '../core/validate';

@Component({
  selector: 'app-furniture-form',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './furniture-form.html',
  styles: `.level { display: flex; gap: 8px; margin-bottom: 8px; }`,
})
export class FurnitureFormPage implements OnInit {
  readonly id = input.required<string>();

  protected readonly t = t;
  protected readonly hasSections = hasSections;
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly size = [Validators.required, Validators.min(1), Validators.max(MAX_CM)];
  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(MAX_TEXT)]], w: [0, this.size], d: [0, this.size], h: [0, this.size],
    z: [0, [Validators.required, Validators.min(0), Validators.max(MAX_CM)]],
  });
  protected readonly furniture = signal<Furniture | null>(null);
  /** Copia editable; las baldas se guardan de abajo arriba y se muestran de arriba abajo. */
  protected readonly sections = signal<Section[]>([]);
  protected readonly error = signal('');

  ngOnInit(): void {
    const f = this.store.doc()!.furniture.find((x) => x.id === this.id()) ?? null;
    this.furniture.set(f);
    if (!f) return;
    this.form.reset({ name: f.name, ...f.size, z: f.z });
    this.sections.set(structuredClone(f.sections));
  }

  private edit(change: (sections: Section[]) => void): void {
    const next = structuredClone(this.sections());
    change(next);
    this.sections.set(next);
  }

  protected setWidth(section: number, value: string): void {
    this.edit((s) => (s[section].w = Number(value)));
  }

  protected setHeight(section: number, level: string, value: string): void {
    this.edit((s) => (s[section].levels.find((l) => l.id === level)!.h = Number(value)));
  }

  protected addLevel(section: number): void {
    this.edit((s) => s[section].levels.push({ id: newId(), h: 30 }));
  }

  protected removeLevel(section: number, level: string): void {
    this.edit((s) => (s[section].levels = s[section].levels.filter((l) => l.id !== level)));
  }

  protected addSection(): void {
    this.edit((s) => s.push({ id: newId(), w: 40, levels: [{ id: newId(), h: 50 }] }));
  }

  protected removeSection(index: number): void {
    this.edit((s) => s.splice(index, 1));
  }

  protected topDown(section: Section): { id: string; h: number; number: number }[] {
    return section.levels.map((l, i) => ({ ...l, number: i + 1 })).reverse();
  }

  protected async save(): Promise<void> {
    const v = this.form.getRawValue();
    const sections = this.sections().map((s) => ({ ...s, w: Math.round(s.w), levels: s.levels.map((l) => ({ ...l, h: Math.round(l.h) })) }));
    const valid = (n: number, min: number) => Number.isFinite(n) && n >= min && n <= MAX_CM;
    if (this.form.invalid || sections.some((s) => !valid(s.w, 10) || s.levels.some((l) => !valid(l.h, 5)))) {
      this.error.set(t('mueble.revisa'));
      return;
    }
    if (sections.reduce((sum, s) => sum + s.w, 0) > v.w || sections.some((s) => s.levels.reduce((sum, l) => sum + l.h, 0) > v.h)) {
      this.error.set(t('mueble.noCaben'));
      return;
    }
    const ok = await this.store.change((doc) => {
      const f = doc.furniture.find((x) => x.id === this.id());
      if (!f) return;
      Object.assign(f, { name: v.name.trim(), size: { w: Math.round(v.w), d: Math.round(v.d), h: Math.round(v.h) }, z: Math.round(v.z), sections });
      dropOrphans(doc);
    }, t('mueble.guardado'));
    if (ok) await this.router.navigate(['/plano']);
  }

  protected async remove(): Promise<void> {
    const ok = await this.store.change((doc) => {
      doc.furniture = doc.furniture.filter((x) => x.id !== this.id());
      dropOrphans(doc);
    }, t('mueble.eliminado'));
    if (ok) {
      this.store.selected.set(null);
      await this.router.navigate(['/plano']);
    }
  }
}
