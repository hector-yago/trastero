import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Size } from '../core/doc';
import { Spot, findSpots, furnitureOf } from '../core/fit';
import { moveItem } from '../core/placement';
import { footprint } from '../core/geometry';
import { Store } from '../core/store';
import { t } from '../core/t';
import { MAX_CM } from '../core/validate';
import { levelName } from '../core/where';

@Component({
  selector: 'app-fit',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p><a class="btn" routerLink="/plano">{{ t('frente.volver') }}</a></p>
    <h1>{{ t('cabe.titulo') }}</h1>
    <p class="muted">{{ t('cabe.nota') }}</p>
    <label class="field">{{ t('cabe.bulto') }}
      <select (change)="choose($any($event.target).value)">
        <option value="">{{ t('cabe.medidas') }}</option>
        @for (i of items(); track i.id) { <option [value]="i.id" [selected]="i.id === itemId()">#{{ i.number }} {{ i.name }}</option> }
      </select>
    </label>
    <div class="cols">
      <label class="field">{{ t('ficha.largo') }}<input #w type="number" inputmode="numeric" [value]="size().w" [disabled]="!!itemId()" /></label>
      <label class="field">{{ t('ficha.fondo') }}<input #d type="number" inputmode="numeric" [value]="size().d" [disabled]="!!itemId()" /></label>
      <label class="field">{{ t('ficha.alto') }}<input #h type="number" inputmode="numeric" [value]="size().h" [disabled]="!!itemId()" /></label>
    </div>
    <p><button type="button" class="btn pri" (click)="search(w.value, d.value, h.value)">{{ t('cabe.buscar') }}</button></p>

    @if (spots(); as list) {
      <ul class="list" aria-live="polite">
        @for (s of list; track $index) {
          <li class="card">
            <p>{{ describe(s) }}</p>
            @if (itemId()) { <button type="button" class="btn" (click)="place(s)">{{ t('cabe.colocar') }}</button> }
          </li>
        } @empty {
          <li class="muted">{{ t('cabe.nada') }}</li>
        }
      </ul>
    }
  `,
  styles: `li.card { margin: 0; } li p { margin: 0 0 8px; }`,
})
export class FitPage {
  protected readonly t = t;
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  protected readonly items = computed(() => [...this.store.doc()!.items].sort((a, b) => Number(!!a.place) - Number(!!b.place) || a.number - b.number));
  protected readonly itemId = signal('');
  protected readonly size = signal<Size>({ w: 50, d: 40, h: 35 });
  protected readonly spots = signal<Spot[] | null>(null);

  protected choose(id: string): void {
    this.itemId.set(id);
    const item = this.store.doc()!.items.find((i) => i.id === id);
    if (item) this.size.set(item.size);
    this.spots.set(null);
  }

  protected search(w: string, d: string, h: string): void {
    const side = (v: string) => Math.min(Math.max(Math.round(Number(v)) || 1, 1), MAX_CM);
    if (!this.itemId()) this.size.set({ w: side(w), d: side(d), h: side(h) });
    this.spots.set(findSpots(this.store.doc()!, this.size(), this.itemId()));
  }

  protected describe(spot: Spot): string {
    const doc = this.store.doc()!;
    const size = footprint(this.size(), spot.rotated);
    const side = (at: number, length: number, total: number, start: string, end: string) =>
      at === 0 ? t('cabe.pegado.' + start) : at + length === total ? t('cabe.pegado.' + end) : t('cabe.desde.' + start, { cm: at });
    const where = spot.level
      ? `${furnitureOf(doc, spot.level)}, ${levelName(doc, spot.level)}`
      : t('cabe.suelo', { x: side(spot.x, size.w, doc.room.w, 'izquierda', 'derecha'), y: side(spot.y, size.d, doc.room.d, 'arriba', 'abajo') });
    return [where, spot.on ? t('cabe.encima', { name: spot.on }) : '', spot.rotated ? t('cabe.girado') : ''].filter(Boolean).join(' · ');
  }

  protected async place(spot: Spot): Promise<void> {
    const id = this.itemId();
    const ok = await this.store.change((doc) => {
      moveItem(doc, id, spot.level, spot.x, spot.y);
      doc.items.find((i) => i.id === id)!.place!.rotated = spot.rotated;
    }, t('cabe.colocado'));
    if (!ok) return;
    this.store.query.set('');
    this.store.selected.set(id);
    const furniture = this.store.doc()!.furniture.find((f) => f.sections.some((s) => s.levels.some((l) => l.id === spot.level)));
    await this.router.navigate(furniture ? ['/mueble', furniture.id] : ['/plano']);
  }
}
