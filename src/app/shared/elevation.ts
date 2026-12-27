import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Wall } from '../core/doc';
import { elevation } from '../core/elevation';
import { Store } from '../core/store';
import { t } from '../core/t';

/** Alzado de una pared: sirve para ver alturas; tocar un bulto lo selecciona. */
@Component({
  selector: 'app-elevation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    svg { display: block; width: 100%; max-height: 62dvh; margin-bottom: 12px; }
    .wall { fill: var(--surface); stroke: var(--fg); stroke-width: 4; }
    /* Translúcidos: un mueble más cercano no debe esconder las cajas de detrás. */
    .furniture rect { fill: var(--surface-3); fill-opacity: 0.55; stroke: var(--muted); stroke-width: 2; }
    .furniture text { fill: var(--fg); }
    .box rect { stroke: var(--fg); stroke-width: 1.2; }
    text { text-anchor: middle; dominant-baseline: central; font-weight: 700; pointer-events: none; }
    .dim { opacity: 0.25; }
    .outline { fill: none; stroke: var(--accent); stroke-width: 6; pointer-events: none; }
  `,
  template: `
    <svg [attr.viewBox]="'-8 -8 ' + (view().width + 16) + ' ' + (height() + 16)" [attr.aria-label]="t('plano.etiquetaAlzado')">
      <rect class="wall" x="0" y="0" [attr.width]="view().width" [attr.height]="height()" />
      @for (f of faces(); track f.id) {
        <g
          [attr.class]="(f.item ? 'box' : 'furniture') + (f.dim ? ' dim' : '')"
          role="button"
          tabindex="0"
          [attr.aria-label]="f.label"
          (click)="store.selected.set(f.id)"
          (keydown.enter)="store.selected.set(f.id)"
        >
          <rect [attr.x]="f.x" [attr.y]="height() - f.z - f.h" [attr.width]="f.w" [attr.height]="f.h" rx="2" [style.fill]="f.item ? 'var(--box-' + f.item.color + ')' : null" />
          <text [attr.x]="f.x + f.w / 2" [attr.y]="height() - f.z - f.h / 2" font-size="14" [style.fill]="f.item ? 'var(--ink-' + f.item.color + ')' : null">{{ f.text }}</text>
        </g>
      }
      @for (f of faces(); track f.id) {
        @if (f.marked) { <rect class="outline" [attr.x]="f.x" [attr.y]="height() - f.z - f.h" [attr.width]="f.w" [attr.height]="f.h" /> }
      }
    </svg>
  `,
})
export class Elevation {
  readonly wall = input.required<Wall>();
  protected readonly t = t;
  protected readonly store = inject(Store);
  protected readonly height = computed(() => this.store.doc()!.room.h);
  protected readonly view = computed(() => elevation(this.store.doc()!, this.store.solids(), this.wall()));
  protected readonly faces = computed(() => {
    const doc = this.store.doc()!;
    const found = this.store.found();
    const searching = this.store.query().trim() !== '';
    return this.view().faces.map((face) => {
      const item = doc.items.find((i) => i.id === face.id);
      const name = doc.furniture.find((f) => f.id === face.id)?.name ?? '';
      return {
        ...face,
        item,
        text: item ? String(item.number) : name,
        label: item ? `#${item.number} ${item.name}` : name,
        dim: searching && !found.has(face.id),
        marked: found.has(face.id) || this.store.selected() === face.id,
      };
    });
  });
}
