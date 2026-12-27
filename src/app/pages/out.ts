import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OutEntry, giveBack, outList } from '../core/out';
import { Store } from '../core/store';
import { t } from '../core/t';
import { shortDate } from '../core/where';

@Component({
  selector: 'app-out',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p><a class="btn" routerLink="/bultos">{{ t('ficha.volver') }}</a></p>
    <h1>{{ t('fuera.titulo') }}</h1>
    <ul class="list">
      @for (e of entries(); track e.item.id + ':' + e.content) {
        <li class="row card">
          <a [routerLink]="['/bulto', e.item.id]">
            <b>{{ e.content < 0 ? '#' + e.item.number + ' ' + e.item.name : e.name }}</b>
          </a>
          <span class="muted">
            {{ e.content < 0 ? t('fuera.bulto') : t('fuera.de', { number: e.item.number, name: e.item.name }) }} · {{ t('fuera.desde', { date: shortDate(e.since) }) }}
          </span>
          <button type="button" class="btn" (click)="back(e)">{{ t('fuera.devuelto') }}</button>
        </li>
      } @empty {
        <li class="muted">{{ t('fuera.nada') }}</li>
      }
    </ul>
  `,
  styles: `li.card { margin: 0; justify-content: space-between; } li a { display: inline-flex; align-items: center; min-height: 44px; min-width: 44px; }`,
})
export class OutPage {
  protected readonly t = t;
  protected readonly shortDate = shortDate;
  private readonly store = inject(Store);
  protected readonly entries = computed(() => outList(this.store.doc()!));

  protected back(entry: OutEntry): void {
    void this.store.change((doc) => giveBack(doc, entry.item.id, entry.content), t('fuera.hecho'));
  }
}
