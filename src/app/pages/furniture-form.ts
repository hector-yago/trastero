import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Furniture } from '../core/doc';
import { Store } from '../core/store';
import { t } from '../core/t';
import { MAX_CM, MAX_TEXT } from '../core/validate';

@Component({
  selector: 'app-furniture-form',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>{{ t('mueble.titulo') }}</h1>
    @if (furniture()) {
      <form [formGroup]="form" (ngSubmit)="save()">
        <label class="field">{{ t('mueble.nombre') }}<input formControlName="name" autocomplete="off" /></label>
        <div class="cols">
          <label class="field">{{ t('ficha.largo') }}<input type="number" inputmode="numeric" formControlName="w" /></label>
          <label class="field">{{ t('ficha.fondo') }}<input type="number" inputmode="numeric" formControlName="d" /></label>
          <label class="field">{{ t('ficha.alto') }}<input type="number" inputmode="numeric" formControlName="h" /></label>
        </div>
        @if (error()) { <p class="warn" role="alert">{{ error() }}</p> }
        <div class="row">
          <button type="submit" class="btn pri">{{ t('mueble.guardar') }}</button>
          <button type="button" class="btn danger" (click)="remove()">{{ t('mueble.eliminar') }}</button>
        </div>
      </form>
    } @else {
      <p role="alert">{{ t('mueble.noExiste') }}</p>
    }
  `,
})
export class FurnitureFormPage implements OnInit {
  readonly id = input.required<string>();

  protected readonly t = t;
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly size = [Validators.required, Validators.min(1), Validators.max(MAX_CM)];
  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(MAX_TEXT)]], w: [0, this.size], d: [0, this.size], h: [0, this.size],
  });
  protected readonly furniture = signal<Furniture | null>(null);
  protected readonly error = signal('');

  ngOnInit(): void {
    const f = this.store.doc()!.furniture.find((x) => x.id === this.id()) ?? null;
    this.furniture.set(f);
    if (f) this.form.reset({ name: f.name, ...f.size });
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      this.error.set(t('mueble.revisa'));
      return;
    }
    const v = this.form.getRawValue();
    const ok = await this.store.change((doc) => {
      const f = doc.furniture.find((x) => x.id === this.id());
      if (f) Object.assign(f, { name: v.name.trim(), size: { w: Math.round(v.w), d: Math.round(v.d), h: Math.round(v.h) } });
    }, t('mueble.guardado'));
    if (ok) await this.router.navigate(['/plano']);
  }

  protected async remove(): Promise<void> {
    const ok = await this.store.change((doc) => {
      doc.furniture = doc.furniture.filter((x) => x.id !== this.id());
    }, t('mueble.eliminado'));
    if (ok) {
      this.store.selected.set(null);
      await this.router.navigate(['/plano']);
    }
  }
}
