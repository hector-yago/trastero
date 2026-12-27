import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Doc, Furniture, Item, nextSeq } from '../core/doc';
import { Rect, Solid, blockers, footprint, furnitureSolid, issues, overlaps, snap } from '../core/geometry';
import { Store } from '../core/store';
import { t } from '../core/t';
import { Ic } from '../shared/ic';

/** Píxeles que hay que mover el dedo para que un toque se considere arrastre. */
const DRAG_THRESHOLD = 6;

interface Drag { id: string; rect: Rect; startX: number; startY: number; fromX: number; fromY: number; moved: boolean }
interface Shape extends Solid { item: Item; issues: string[] }

@Component({
  selector: 'app-plan',
  imports: [RouterLink, Ic],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './plan.html',
  styleUrl: './plan.scss',
})
export class PlanPage implements OnDestroy {
  protected readonly t = t;
  protected readonly store = inject(Store);
  private readonly svg = viewChild<ElementRef<SVGSVGElement>>('plan');
  private readonly drag = signal<Drag | null>(null);

  protected readonly doc = computed(() => this.store.doc()!);
  protected readonly room = computed(() => this.doc().room);
  /** El trastero y, si algo ha quedado fuera al cambiar medidas, también eso: nada desaparece de la vista. */
  protected readonly viewBox = computed(() => {
    const all: Rect[] = [{ x: 0, y: 0, ...this.room() }, ...this.doc().furniture.map(furnitureSolid), ...this.store.solids().values()];
    const right = Math.max(...all.map((r) => r.x + r.w));
    const bottom = Math.max(...all.map((r) => r.y + r.d));
    return `-8 -8 ${right + 16} ${bottom + 16}`;
  });
  protected readonly searching = computed(() => this.store.query().trim() !== '');

  protected readonly furniture = computed(() => {
    const drag = this.drag();
    return this.doc().furniture.map((f) => {
      const solid = furnitureSolid(f);
      const outside = issues(solid, this.room()).includes('outside');
      return { ...solid, ...(drag?.id === f.id ? { x: drag.rect.x, y: drag.rect.y } : {}), f, outside };
    });
  });

  /**
   * Bultos colocados, de abajo arriba. Al final se pintan los encontrados (para que no los tape otro)
   * y el arrastrado, en su posición provisional.
   */
  protected readonly shapes = computed<Shape[]>(() => {
    const drag = this.drag();
    const solids = this.store.solids();
    const found = this.store.found();
    return this.doc().items
      .filter((i) => solids.has(i.id))
      .map((item) => {
        const solid: Solid = solids.get(item.id)!;
        const moving = drag?.id === item.id;
        return { ...solid, ...(moving ? { x: drag.rect.x, y: drag.rect.y } : {}), item, issues: issues(solid, this.room()) };
      })
      .sort((a, b) => Number(drag?.id === a.id) - Number(drag?.id === b.id) || Number(found.has(a.id)) - Number(found.has(b.id)) || a.z - b.z || a.item.place!.seq - b.item.place!.seq);
  });

  /** Contornos que se ven aunque el bulto esté debajo de otro. */
  protected readonly outlines = computed(() => {
    const selected = this.store.selected();
    const found = this.store.found();
    return [...this.furniture(), ...this.shapes()]
      .filter((s) => s.id === selected || found.has(s.id))
      .map((s) => ({ ...s, found: found.has(s.id) }));
  });

  protected readonly unplaced = computed(() => this.doc().items.filter((i) => !i.place).sort((a, b) => a.number - b.number));
  protected readonly placingItem = computed(() => this.doc().items.find((i) => i.id === this.store.placing()) ?? null);

  protected readonly selectedItem = computed(() => this.shapes().find((s) => s.id === this.store.selected()) ?? null);
  protected readonly selectedFurniture = computed(() => this.doc().furniture.find((f) => f.id === this.store.selected()) ?? null);

  /** Bultos tapados por el seleccionado (para poder elegirlos). */
  protected readonly under = computed(() => {
    const me = this.selectedItem();
    return me ? this.shapes().filter((s) => s.z < me.z && overlaps(s, me)) : [];
  });

  protected readonly blocking = computed(() => {
    const me = this.selectedItem();
    if (!me) return '';
    const ids = new Set(blockers(this.store.solids(), me.id));
    return this.shapes().filter((s) => ids.has(s.id)).map((s) => '#' + s.item.number).join(', ');
  });

  ngOnDestroy(): void {
    this.store.placing.set(null);
  }

  protected label(item: Item): string {
    return [`#${item.number}`, item.name, t('colores.' + item.color)].filter(Boolean).join(', ');
  }

  protected fontSize(s: Rect): number {
    return Math.max(8, Math.min(22, Math.min(s.w, s.d) * 0.45));
  }

  /** Puerta dibujada sobre su pared. */
  protected readonly door = computed(() => {
    const { door, w, d } = this.room();
    const horizontal = door.wall === 'north' || door.wall === 'south';
    const length = horizontal ? w : d;
    const from = Math.min(door.offset, length);
    const to = Math.min(door.offset + door.width, length);
    const fixed = door.wall === 'north' || door.wall === 'west' ? 0 : horizontal ? d : w;
    return horizontal ? { x1: from, x2: to, y1: fixed, y2: fixed } : { x1: fixed, x2: fixed, y1: from, y2: to };
  });

  /** Coordenadas de pantalla → centímetros del plano. */
  protected toPlan(clientX: number, clientY: number): { x: number; y: number } {
    const matrix = this.svg()!.nativeElement.getScreenCTM()!.inverse();
    const p = new DOMPoint(clientX, clientY).matrixTransform(matrix);
    return { x: p.x, y: p.y };
  }

  protected down(event: PointerEvent): void {
    const point = this.toPlan(event.clientX, event.clientY);
    const placing = this.placingItem();
    if (placing) {
      void this.place(placing, point);
      return;
    }
    const id = (event.target as Element).closest('[data-id]')?.getAttribute('data-id');
    const shape = [...this.shapes(), ...this.furniture()].find((s) => s.id === id);
    if (!shape) {
      this.store.selected.set(null);
      return;
    }
    this.svg()!.nativeElement.setPointerCapture?.(event.pointerId);
    this.drag.set({
      id: shape.id, rect: { x: shape.x, y: shape.y, w: shape.w, d: shape.d },
      startX: event.clientX, startY: event.clientY, fromX: point.x, fromY: point.y, moved: false,
    });
  }

  protected move(event: PointerEvent): void {
    const drag = this.drag();
    if (!drag) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD) return;
    const point = this.toPlan(event.clientX, event.clientY);
    const origin = this.originOf(drag.id);
    const rect = { ...drag.rect, x: origin.x + point.x - drag.fromX, y: origin.y + point.y - drag.fromY };
    this.drag.set({ ...drag, rect: { ...rect, ...snap(rect, this.room(), this.others(drag.id)) }, moved: true });
  }

  protected async up(): Promise<void> {
    const drag = this.drag();
    if (!drag) return;
    this.store.selected.set(drag.id);
    if (drag.moved) await this.moveTo(drag.id, drag.rect.x, drag.rect.y);
    this.drag.set(null);
  }

  protected cancelDrag(): void {
    this.drag.set(null);
  }

  protected select(id: string): void {
    const placing = this.placingItem();
    if (!placing) this.store.selected.set(id);
  }

  protected startPlacing(id: string): void {
    this.store.selected.set(null);
    this.store.placing.set(id);
  }

  protected rotate(id: string): void {
    void this.store.change((doc) => {
      const target = doc.items.find((i) => i.id === id)?.place ?? doc.furniture.find((f) => f.id === id);
      const size = doc.items.find((i) => i.id === id)?.size ?? doc.furniture.find((f) => f.id === id)?.size;
      if (!target || !size) return;
      target.rotated = !target.rotated;
      const { w, d } = footprint(size, target.rotated);
      target.x = Math.max(0, Math.min(target.x, doc.room.w - w));
      target.y = Math.max(0, Math.min(target.y, doc.room.d - d));
    }, t('plano.girado'));
  }

  protected unplace(id: string): void {
    this.store.selected.set(null);
    void this.store.change((doc) => {
      const item = doc.items.find((i) => i.id === id);
      if (item) item.place = null;
    }, t('plano.quitado'));
  }

  private async place(item: Item, center: { x: number; y: number }): Promise<void> {
    const rotated = item.place?.rotated ?? false;
    const size = footprint(item.size, rotated);
    const rect = { x: center.x - size.w / 2, y: center.y - size.d / 2, ...size };
    const at = snap(rect, this.room(), this.others(item.id));
    this.store.placing.set(null);
    this.store.selected.set(item.id);
    await this.moveTo(item.id, at.x, at.y);
  }

  private moveTo(id: string, x: number, y: number): Promise<boolean> {
    return this.store.change((doc: Doc) => {
      const item = doc.items.find((i) => i.id === id);
      if (item) {
        item.place = { x, y, rotated: item.place?.rotated ?? false, seq: nextSeq(doc) };
        return;
      }
      const furniture = doc.furniture.find((f: Furniture) => f.id === id);
      if (furniture) Object.assign(furniture, { x, y });
    }, t('plano.movido'));
  }

  private originOf(id: string): { x: number; y: number } {
    return this.doc().items.find((i) => i.id === id)?.place ?? this.doc().furniture.find((f) => f.id === id)!;
  }

  private others(id: string): Rect[] {
    return [...this.doc().furniture.map(furnitureSolid), ...this.store.solids().values()].filter((s) => s.id !== id);
  }
}
