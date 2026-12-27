import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Item3d, Theme3d, View3d } from '../core/render3d';
import { scene } from '../core/scene';
import { Store } from '../core/store';
import { t } from '../core/t';
import { whereIs } from '../core/where';

/** Vista giratoria solo de consulta: lo buscado queda encendido y el resto, casi transparente. */
@Component({
  selector: 'app-view3d',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p><a class="btn" routerLink="/plano">{{ t('frente.volver') }}</a></p>
    <h1>{{ t('tresd.titulo') }}</h1>
    <label class="field">
      <span class="sr-only">{{ t('plano.buscar') }}</span>
      <input type="search" [placeholder]="t('plano.buscar')" [value]="store.query()" (input)="store.query.set($any($event.target).value)" />
    </label>
    @if (failed()) { <p class="warn" role="alert">{{ t('tresd.sinSoporte') }}</p> }
    <canvas #canvas [attr.aria-label]="t('tresd.etiqueta')" (pointerdown)="down($event)" (pointerup)="up($event)"></canvas>
    <p class="muted">{{ t('tresd.ayuda') }}</p>
    @if (picked(); as p) {
      <section class="card">
        <h2>#{{ p.item.number }} {{ p.item.name }}</h2>
        <p class="muted">{{ p.where }}</p>
        <a class="btn pri" [routerLink]="['/bulto', p.item.id]">{{ t('plano.ficha') }}</a>
      </section>
    }
  `,
  styles: `canvas { display: block; width: 100%; height: 55dvh; touch-action: none; border: 1px solid var(--border); border-radius: 14px; }`,
})
export class View3dPage implements AfterViewInit, OnDestroy {
  protected readonly t = t;
  protected readonly store = inject(Store);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly view = signal<View3d | null>(null);
  protected readonly failed = signal(false);
  private destroyed = false;
  private start = { x: 0, y: 0 };

  /** Sustituible en pruebas (sin WebGL). El motor 3D solo se descarga al entrar aquí. */
  protected create = async (canvas: HTMLCanvasElement): Promise<View3d> => (await import('../core/render3d')).createView(canvas);

  protected readonly boxes = computed<Item3d[]>(() => {
    const doc = this.store.doc()!;
    const found = this.store.found();
    const searching = this.store.query().trim() !== '';
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(name).trim() || 'gray';
    return scene(doc, this.store.solids()).map((box) => {
      const item = box.kind === 'item' ? doc.items.find((i) => i.id === box.id)! : null;
      return {
        ...box,
        fill: item ? color('--box-' + item.color) : '',
        ink: item ? color('--ink-' + item.color) : '',
        text: item ? String(item.number) : '',
        dim: searching && !!item && !found.has(box.id),
        found: found.has(box.id),
      };
    });
  });

  protected readonly picked = computed(() => {
    const doc = this.store.doc()!;
    const item = doc.items.find((i) => i.id === this.store.selected());
    return item ? { item, where: whereIs(doc, item, this.store.solids()) } : null;
  });

  constructor() {
    effect(() => this.view()?.update(this.store.doc()!.room, this.boxes(), this.theme()));
  }

  private theme(): Theme3d {
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(name).trim() || 'gray';
    return { floor: color('--surface-3'), line: color('--muted'), furniture: color('--muted'), accent: color('--accent') };
  }

  async ngAfterViewInit(): Promise<void> {
    try {
      const view = await this.create(this.canvas().nativeElement);
      if (this.destroyed) view.dispose();
      else this.view.set(view);
    } catch {
      this.failed.set(true);
    }
  }

  protected down(event: PointerEvent): void {
    this.start = { x: event.clientX, y: event.clientY };
  }

  protected up(event: PointerEvent): void {
    // Girar la vista no es tocar un bulto.
    if (Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y) > 6) return;
    this.store.selected.set(this.view()?.pick(event.clientX, event.clientY) ?? null);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.view()?.dispose();
  }
}
