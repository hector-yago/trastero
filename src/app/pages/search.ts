import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Item, findLevel } from '../core/doc';
import { blockers } from '../core/geometry';
import { search } from '../core/search';
import { Store } from '../core/store';
import { whereIs } from '../core/where';
import { t } from '../core/t';

@Component({
  selector: 'app-search',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>{{ t('buscar.titulo') }}</h1>
    <label class="field">{{ t('buscar.campo') }}
      <input type="search" [placeholder]="t('buscar.ejemplo')" [value]="store.query()" (input)="store.query.set($any($event.target).value)" />
    </label>
    <p class="muted">{{ t('buscar.ayuda') }}</p>
    <p><a class="btn" routerLink="/escanear">{{ t('qr.escanear') }}</a></p>
    <ul class="list" aria-live="polite">
      @for (r of results(); track r.item.id) {
        <li class="card">
          <a class="entry" [routerLink]="['/bulto', r.item.id]">
            <span class="num" [style.background]="'var(--box-' + r.item.color + ')'" [style.color]="'var(--ink-' + r.item.color + ')'">{{ r.item.number }}</span>
            <span><b>{{ r.item.name || t('tipos.' + r.item.kind) }}</b><span class="muted">{{ r.where }}</span></span>
          </a>
          @if (r.above) { <p>{{ t('buscar.encima', { list: r.above }) }}</p> }
          @if (r.item.place && !r.item.outSince) { <button type="button" class="btn pri" (click)="show(r.item)">{{ t('buscar.verPlano') }}</button> }
        </li>
      } @empty {
        @if (store.query().trim()) { <li class="muted">{{ t('buscar.nada', { query: store.query() }) }}</li> }
      }
    </ul>
  `,
  styles: `li.card { margin: 0; display: grid; gap: 8px; } li.card p { margin: 0; }`,
})
export class SearchPage {
  protected readonly t = t;
  protected readonly store = inject(Store);
  private readonly router = inject(Router);

  protected readonly results = computed(() => {
    const doc = this.store.doc()!;
    const solids = this.store.solids();
    return search(doc.items, this.store.query()).map((item) => {
      const ids = new Set(blockers(solids, item.id));
      return {
        item,
        where: whereIs(doc, item, solids),
        above: doc.items.filter((i) => ids.has(i.id)).map((i) => '#' + i.number).join(', '),
      };
    });
  });

  protected show(item: Item): void {
    this.store.placing.set(null);
    this.store.selected.set(item.id);
    const ref = item.place?.level ? findLevel(this.store.doc()!, item.place.level) : null;
    void this.router.navigate(ref ? ['/mueble', ref.furniture.id] : ['/plano']);
  }
}
