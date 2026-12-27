import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Item } from '../core/doc';
import { isOut, outList } from '../core/out';
import { Store } from '../core/store';
import { whereIs } from '../core/where';
import { t } from '../core/t';
import { Ic } from '../shared/ic';

type Filter = 'all' | 'unplaced' | 'placed' | 'out';

@Component({
  selector: 'app-items',
  imports: [RouterLink, Ic],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>{{ t('bultos.titulo', { count: all().length }) }}</h1>
    <div class="seg" role="group">
      @for (f of filters; track f.value) {
        <button type="button" [attr.aria-pressed]="filter() === f.value" (click)="filter.set(f.value)">{{ f.label }}</button>
      }
    </div>
    <p class="row">
      <a class="btn" routerLink="/fuera">{{ t('fuera.titulo') }} ({{ outCount() }})</a>
      <a class="btn" routerLink="/cabe">{{ t('cabe.titulo') }}</a>
      <a class="btn" routerLink="/etiquetas">{{ t('qr.etiquetas') }}</a>
    </p>
    @if (tags().length) {
      <div class="chips" role="group" [attr.aria-label]="t('bultos.filtroEtiquetas')">
        @for (tag of tags(); track tag) {
          <button type="button" class="chip" [attr.aria-pressed]="activeTag() === tag" (click)="toggle(tag)">{{ tag }}</button>
        }
      </div>
    }
    <ul class="list">
      @for (i of shown(); track i.id) {
        <li>
          <a class="entry" [routerLink]="['/bulto', i.id]">
            <span class="num" [style.background]="'var(--box-' + i.color + ')'" [style.color]="'var(--ink-' + i.color + ')'">{{ i.number }}</span>
            <span>
              <b>{{ i.name || t('tipos.' + i.kind) }}</b>
              <span class="muted">
                {{ where(i) }} · {{ t('colores.' + i.color) }} · {{ t('bultos.cosas', { count: i.contents.length }) }}
              </span>
              @for (tag of i.tags; track tag) { <span class="badge">{{ tag }}</span> }
            </span>
          </a>
        </li>
      } @empty {
        <li class="muted">{{ all().length ? t('bultos.nada') : t('bultos.vacio') }}</li>
      }
    </ul>
    <a class="fab" routerLink="/bulto/nuevo" [attr.aria-label]="t('bultos.nuevo')"><app-ic name="plus" /></a>
  `,
})
export class ItemsPage {
  protected readonly t = t;
  private readonly store = inject(Store);
  protected readonly filters: { value: Filter; label: string }[] = [
    { value: 'all', label: t('bultos.todos') },
    { value: 'unplaced', label: t('bultos.sinColocar') },
    { value: 'placed', label: t('bultos.colocados') },
    { value: 'out', label: t('bultos.fuera') },
  ];
  protected readonly filter = signal<Filter>('all');
  protected readonly activeTag = signal('');
  protected readonly all = computed(() => [...this.store.doc()!.items].sort((a, b) => a.number - b.number));
  protected readonly outCount = computed(() => outList(this.store.doc()!).length);
  protected readonly tags = computed(() => [...new Set(this.all().flatMap((i) => i.tags))].sort((a, b) => a.localeCompare(b, 'es')));
  protected readonly shown = computed(() =>
    this.all().filter(
      (i) => this.inFilter(i) && (!this.activeTag() || i.tags.includes(this.activeTag())),
    ),
  );

  private inFilter(item: Item): boolean {
    const filter = this.filter();
    if (filter === 'all') return true;
    if (filter === 'out') return isOut(item);
    return !item.outSince && (filter === 'placed') === !!item.place;
  }

  protected where(item: Item): string {
    return whereIs(this.store.doc()!, item, this.store.solids());
  }

  protected toggle(tag: string): void {
    this.activeTag.set(this.activeTag() === tag ? '' : tag);
  }
}
