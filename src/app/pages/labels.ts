import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { deliverFile } from '../core/files';
import { labelSheet, qrPath, qrText } from '../core/qr';
import { Store } from '../core/store';
import { t } from '../core/t';

@Component({
  selector: 'app-labels',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="no-print">
      <p><a class="btn" routerLink="/bultos">{{ t('ficha.volver') }}</a></p>
      <h1>{{ t('qr.etiquetas') }}</h1>
      <p class="muted">{{ t('qr.nota') }}</p>
      <p class="row">
        <button type="button" class="btn" (click)="excluded.set(none)">{{ t('qr.todos') }}</button>
        <button type="button" class="btn" (click)="excludeAll()">{{ t('qr.ninguno') }}</button>
        <button type="button" class="btn pri" [disabled]="!chosen().length" (click)="print()">{{ t('qr.imprimir') }}</button>
        <button type="button" class="btn" [disabled]="!chosen().length" (click)="share()">{{ t('qr.imagen') }}</button>
      </p>
    </div>
    <ul class="sheet">
      @for (l of labels(); track l.id) {
        <li [class.no-print]="excluded().has(l.id)">
          <svg [attr.viewBox]="'-2 -2 ' + (l.qr.size + 4) + ' ' + (l.qr.size + 4)" role="img" [attr.aria-label]="t('qr.codigoDe', { number: l.number })">
            <rect class="bg" x="-2" y="-2" [attr.width]="l.qr.size + 4" [attr.height]="l.qr.size + 4" />
            <path [attr.d]="l.qr.path" />
          </svg>
          <b>#{{ l.number }}</b>
          <span>{{ l.name }}</span>
          <label class="check no-print">
            <input type="checkbox" [checked]="!excluded().has(l.id)" [attr.aria-label]="t('qr.incluir', { number: l.number })" (change)="toggle(l.id)" />
          </label>
        </li>
      } @empty {
        <li class="muted">{{ t('qr.ninguna') }}</li>
      }
    </ul>
  `,
  styles: `
    .sheet { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; list-style: none; padding: 0; }
    li { display: grid; justify-items: center; text-align: center; gap: 2px; padding: 8px; border: 1px dashed var(--muted); border-radius: 8px; overflow-wrap: anywhere; break-inside: avoid; }
    svg { width: 100%; max-width: 140px; }
    /* Blanco y negro fijos: así se lee el código también con el tema oscuro. */
    .bg { fill: white; }
    path { fill: black; }
  `,
})
export class LabelsPage {
  protected readonly t = t;
  private readonly store = inject(Store);
  protected readonly none = new Set<string>();
  protected readonly excluded = signal(this.none);
  protected readonly labels = computed(() =>
    [...this.store.doc()!.items]
      .sort((a, b) => a.number - b.number)
      .map((i) => ({ id: i.id, number: i.number, name: i.name, qr: qrPath(qrText(i.id)) })),
  );
  protected readonly chosen = computed(() => this.labels().filter((l) => !this.excluded().has(l.id)));

  protected toggle(id: string): void {
    const next = new Set(this.excluded());
    if (!next.delete(id)) next.add(id);
    this.excluded.set(next);
  }

  protected excludeAll(): void {
    this.excluded.set(new Set(this.labels().map((l) => l.id)));
  }

  protected print(): void {
    window.print();
  }

  protected async share(): Promise<void> {
    try {
      const png = await labelSheet(this.chosen().map((l) => ({ number: l.number, name: l.name, text: qrText(l.id) })));
      await deliverFile(new File([png], 'etiquetas-trastero.png', { type: 'image/png' }), t('qr.etiquetas'));
    } catch {
      this.store.notify(t('errores.general'), true);
    }
  }
}
