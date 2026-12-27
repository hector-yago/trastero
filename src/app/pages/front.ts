import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Item } from '../core/doc';
import { Drag, Point, toSvg } from '../core/drag';
import { blockers, issues, overlaps, snap } from '../core/geometry';
import { moveItem, rotate, snapAt } from '../core/placement';
import { Store } from '../core/store';
import { t } from '../core/t';
import { levelName } from '../core/where';
import { Ic } from '../shared/ic';

/** Una balda en el dibujo: `top` es su y en el SVG y `bottom` la de su suelo. */
interface Shelf { id: string; x: number; top: number; bottom: number; w: number; name: string }

/** Frente de un mueble: baldas y lo que hay en cada una. */
@Component({
  selector: 'app-front',
  imports: [RouterLink, Ic],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './front.html',
  styleUrl: './front.scss',
})
export class FrontPage {
  readonly id = input.required<string>();

  protected readonly t = t;
  protected readonly store = inject(Store);
  private readonly svg = viewChild<ElementRef<SVGSVGElement>>('front');
  private readonly drag = new Drag();

  protected readonly doc = computed(() => this.store.doc()!);
  protected readonly furniture = computed(() => this.doc().furniture.find((f) => f.id === this.id()) ?? null);
  protected readonly searching = computed(() => this.store.query().trim() !== '');

  protected readonly width = computed(() => {
    const f = this.furniture()!;
    return Math.max(f.size.w, f.sections.reduce((sum, s) => sum + s.w, 0));
  });
  protected readonly height = computed(() => {
    const f = this.furniture()!;
    return Math.max(f.size.h, ...f.sections.map((s) => s.levels.reduce((sum, l) => sum + l.h, 0)));
  });

  protected readonly shelves = computed<Shelf[]>(() => {
    const out: Shelf[] = [];
    let x = 0;
    for (const section of this.furniture()!.sections) {
      let bottom = this.height();
      for (const level of section.levels) {
        out.push({ id: level.id, x, bottom, top: bottom - level.h, w: section.w, name: levelName(this.doc(), level.id) });
        bottom -= level.h;
      }
      x += section.w;
    }
    return out;
  });

  protected readonly shapes = computed(() => {
    const drag = this.drag.current();
    const solids = this.store.solids();
    const found = this.store.found();
    const shelves = new Map(this.shelves().map((s) => [s.id, s]));
    return this.doc().items
      .filter((i) => solids.has(i.id) && shelves.has(i.place!.level))
      .map((item) => {
        const solid = solids.get(item.id)!;
        const shelf = shelves.get(solid.space)!;
        const moving = drag?.id === item.id ? drag.rect : null;
        return {
          ...solid, item, shelf,
          left: moving ? moving.x : shelf.x + solid.x,
          top: moving ? moving.y : shelf.bottom - solid.z - solid.h,
          issues: issues(solid, { w: shelf.w, d: this.furniture()!.size.d, h: shelf.bottom - shelf.top }),
          found: found.has(item.id),
        };
      })
      .sort((a, b) => Number(drag?.id === a.id) - Number(drag?.id === b.id) || Number(a.found) - Number(b.found) || a.z - b.z || a.item.place!.seq - b.item.place!.seq);
  });

  protected readonly placingItem = computed(() => this.doc().items.find((i) => i.id === this.store.placing()) ?? null);
  protected readonly unplaced = computed(() => this.doc().items.filter((i) => !i.place && !i.outSince).sort((a, b) => a.number - b.number));
  protected readonly selected = computed(() => this.shapes().find((s) => s.id === this.store.selected()) ?? null);
  protected readonly under = computed(() => {
    const me = this.selected();
    return me ? this.shapes().filter((s) => s.space === me.space && s.z < me.z && overlaps(s, me)) : [];
  });
  protected readonly blocking = computed(() => {
    const me = this.selected();
    if (!me) return '';
    const ids = new Set(blockers(this.store.solids(), me.id));
    return this.shapes().filter((s) => ids.has(s.id)).map((s) => '#' + s.item.number).join(', ');
  });

  protected fontSize(w: number, h: number): number {
    return Math.max(8, Math.min(20, Math.min(w, h) * 0.5));
  }

  protected toFront(clientX: number, clientY: number): Point {
    return toSvg(this.svg()!.nativeElement, clientX, clientY);
  }

  private shelfAt(p: Point): Shelf | undefined {
    return this.shelves().find((s) => p.x >= s.x && p.x < s.x + s.w && p.y >= s.top && p.y < s.bottom);
  }

  protected down(event: PointerEvent): void {
    const point = this.toFront(event.clientX, event.clientY);
    const placing = this.placingItem();
    if (placing) {
      const shelf = this.shelfAt(point);
      if (shelf) void this.place(placing, shelf, point.x - shelf.x);
      return;
    }
    const id = (event.target as Element).closest('[data-id]')?.getAttribute('data-id');
    const shape = this.shapes().find((s) => s.id === id);
    if (!shape) {
      this.store.selected.set(null);
      return;
    }
    this.svg()!.nativeElement.setPointerCapture?.(event.pointerId);
    this.drag.start(shape.id, { x: shape.left, y: shape.top, w: shape.w, d: shape.h }, point, event);
  }

  protected move(event: PointerEvent): void {
    // Mientras se arrastra, el bulto sigue al dedo; la balda se decide al soltar.
    this.drag.move(event, () => this.toFront(event.clientX, event.clientY), (rect) =>
      snap(rect, { w: this.width(), d: this.height() }, []));
  }

  protected async up(): Promise<void> {
    const drag = this.drag.current();
    if (!drag) return;
    this.store.selected.set(drag.id);
    const shelf = drag.moved ? this.shelfAt(drag.point) : undefined;
    if (shelf) {
      const item = this.doc().items.find((i) => i.id === drag.id)!;
      await this.place(item, shelf, drag.rect.x + drag.rect.w / 2 - shelf.x);
    }
    this.drag.current.set(null);
  }

  protected cancelDrag(): void {
    this.drag.current.set(null);
  }

  protected startPlacing(id: string): void {
    this.store.selected.set(null);
    this.store.placing.set(id);
  }

  private async place(item: Item, shelf: Shelf, center: number): Promise<void> {
    const at = snapAt(this.doc(), item.id, shelf.id, center, 0);
    this.store.placing.set(null);
    this.store.selected.set(item.id);
    await this.store.change((doc) => moveItem(doc, item.id, shelf.id, at.x, 0), t('plano.movido'));
  }

  /** Alternativa de teclado y VoiceOver a tocar la balda en el dibujo. */
  protected placeOn(shelfId: string): void {
    const item = this.placingItem();
    const shelf = this.shelves().find((s) => s.id === shelfId);
    if (item && shelf) void this.place(item, shelf, 0);
  }

  protected rotate(id: string): void {
    void this.store.change((doc) => rotate(doc, id), t('plano.girado'));
  }

  protected unplace(id: string): void {
    this.store.selected.set(null);
    void this.store.change((doc) => {
      const item = doc.items.find((i) => i.id === id);
      if (item) item.place = null;
    }, t('plano.quitado'));
  }
}
