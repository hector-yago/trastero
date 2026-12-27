import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FIXTURE_KINDS, FURNITURE_KINDS, Fixture, FixtureKind, FurnitureKind, Item, Room, WALLS, Wall, findLevel } from '../core/doc';
import { Drag, Point, toSvg } from '../core/drag';
import { Rect, Solid, blockers, furnitureSolid, overlaps, problems, snap } from '../core/geometry';
import { moveItem, rotate, snapAt } from '../core/placement';
import { addFixture, addFurniture, doorArc, doorBlockers, doorShape, moveDoor, moveFixture } from '../core/room';
import { Store } from '../core/store';
import { t } from '../core/t';
import { Elevation } from '../shared/elevation';
import { Ic } from '../shared/ic';

interface Shape extends Solid { item: Item; issues: string[] }

@Component({
  selector: 'app-plan',
  imports: [RouterLink, Ic, Elevation],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './plan.html',
  styleUrl: './plan.scss',
})
export class PlanPage {
  protected readonly t = t;
  protected readonly store = inject(Store);
  private readonly svg = viewChild<ElementRef<SVGSVGElement>>('plan');
  private readonly drag = new Drag();
  protected readonly walls = WALLS;
  protected readonly furnitureKinds = FURNITURE_KINDS;
  protected readonly fixtureKinds = FIXTURE_KINDS;
  /** Vista elegida: planta (null) o el alzado de una pared. */
  protected readonly wall = signal<Wall | null>(null);

  protected readonly doc = computed(() => this.store.doc()!);
  protected readonly room = computed(() => this.doc().room);
  /** El trastero y, si algo ha quedado fuera al cambiar medidas, también eso: nada desaparece de la vista. */
  protected readonly viewBox = computed(() => {
    const room = this.room();
    // La puerta que abre hacia fuera barre por fuera del trastero.
    const all: Rect[] = [{ x: 0, y: 0, ...room }, doorShape(room).swing, ...this.doc().furniture.map(furnitureSolid), ...this.store.solids().values()];
    const left = Math.min(...all.map((r) => r.x)) - 10;
    const top = Math.min(...all.map((r) => r.y)) - 10;
    const right = Math.max(...all.map((r) => r.x + r.w)) + 10;
    const bottom = Math.max(...all.map((r) => r.y + r.d)) + 10;
    return `${left} ${top} ${right - left} ${bottom - top}`;
  });
  protected readonly searching = computed(() => this.store.query().trim() !== '');

  private readonly floor = computed<Solid[]>(() => [...this.store.solids().values()].filter((s) => s.space === ''));

  /** Muebles que guardan algo de lo buscado. */
  private readonly foundIn = computed(() => {
    const doc = this.doc();
    const found = this.store.found();
    return new Set(doc.items.filter((i) => found.has(i.id) && i.place?.level && !i.outSince).map((i) => findLevel(doc, i.place!.level)!.furniture.id));
  });

  protected readonly furniture = computed(() => {
    const drag = this.drag.current();
    const doc = this.doc();
    const found = this.foundIn();
    return doc.furniture.map((f) => {
      const solid = furnitureSolid(f);
      const count = doc.items.filter((i) => !i.outSince && i.place?.level && findLevel(doc, i.place.level)?.furniture.id === f.id).length;
      const bad = problems(doc, solid).length > 0;
      return { ...solid, ...(drag?.id === f.id ? { x: drag.rect.x, y: drag.rect.y } : {}), f, bad, count, found: found.has(f.id) };
    });
  });

  /**
   * Bultos en el suelo, de abajo arriba. Al final se pintan los encontrados (para que no los tape otro)
   * y el arrastrado, en su posición provisional.
   */
  protected readonly shapes = computed<Shape[]>(() => {
    const drag = this.drag.current();
    const solids = this.store.solids();
    const found = this.store.found();
    return this.doc().items
      .filter((i) => solids.get(i.id)?.space === '')
      .map((item) => {
        const solid: Solid = solids.get(item.id)!;
        const moving = drag?.id === item.id;
        return { ...solid, ...(moving ? { x: drag.rect.x, y: drag.rect.y } : {}), item, issues: problems(this.doc(), solid) };
      })
      .sort((a, b) => Number(drag?.id === a.id) - Number(drag?.id === b.id) || Number(found.has(a.id)) - Number(found.has(b.id)) || a.z - b.z || a.item.place!.seq - b.item.place!.seq);
  });

  /** Contornos que se ven aunque el bulto esté debajo de otro. */
  protected readonly outlines = computed(() => {
    const selected = this.store.selected();
    const found = this.store.found();
    return [...this.furniture().map((s) => ({ ...s, found: s.found })), ...this.shapes().map((s) => ({ ...s, found: found.has(s.id) }))]
      .filter((s) => s.id === selected || s.found);
  });

  protected readonly unplaced = computed(() => this.doc().items.filter((i) => !i.place && !i.outSince).sort((a, b) => a.number - b.number));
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

  protected label(item: Item): string {
    return [`#${item.number}`, item.name, t('colores.' + item.color)].filter(Boolean).join(', ');
  }

  protected fontSize(s: Rect): number {
    return Math.max(8, Math.min(22, Math.min(s.w, s.d) * 0.45));
  }

  /** Puerta dibujada sobre su pared, con la hoja y su recorrido. */
  protected readonly door = computed(() => {
    const drag = this.drag.current();
    const doc = { ...this.doc(), room: structuredClone(this.room()) };
    if (drag?.id === 'door' && drag.moved) moveDoor(doc, drag.rect.x, drag.rect.y);
    const shape = doorShape(doc.room);
    return { ...shape, arc: doorArc(shape) };
  });

  protected readonly fixtures = computed(() => {
    const drag = this.drag.current();
    const doc = { ...this.doc(), fixtures: structuredClone(this.doc().fixtures) };
    if (drag?.moved) moveFixture(doc, drag.id, drag.rect.x, drag.rect.y);
    return doc.fixtures;
  });
  protected readonly selectedFixture = computed(() => this.doc().fixtures.find((f) => f.id === this.store.selected()) ?? null);
  protected readonly blockingDoor = computed(() => doorBlockers(this.doc(), this.store.solids()).length > 0);

  /** Coordenadas de pantalla → centímetros del plano. */
  protected toPlan(clientX: number, clientY: number): Point {
    return toSvg(this.svg()!.nativeElement, clientX, clientY);
  }

  protected down(event: PointerEvent): void {
    const point = this.toPlan(event.clientX, event.clientY);
    const placing = this.placingItem();
    if (placing) {
      void this.place(placing, point);
      return;
    }
    const id = (event.target as Element).closest('[data-id]')?.getAttribute('data-id');
    const rect = this.grabRect(id);
    if (!rect) {
      this.store.selected.set(null);
      return;
    }
    this.svg()!.nativeElement.setPointerCapture?.(event.pointerId);
    this.drag.start(id!, rect, point, event);
  }

  protected move(event: PointerEvent): void {
    const id = this.drag.current()?.id;
    // La puerta y los puntos se ajustan al soltarlos en su sitio (pared o rejilla).
    const free = id === 'door' || this.doc().fixtures.some((f) => f.id === id);
    this.drag.move(event, () => this.toPlan(event.clientX, event.clientY), (rect) => (free ? rect : snap(rect, this.room(), this.others(id!))));
  }

  protected async up(): Promise<void> {
    const drag = this.drag.current();
    if (!drag) return;
    this.store.selected.set(drag.id);
    if (drag.moved) await this.moveTo(drag.id, drag.rect.x, drag.rect.y);
    this.drag.current.set(null);
  }

  protected cancelDrag(): void {
    this.drag.current.set(null);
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
    void this.store.change((doc) => rotate(doc, id), t('plano.girado'));
  }

  protected unplace(id: string): void {
    this.store.selected.set(null);
    void this.store.change((doc) => {
      const item = doc.items.find((i) => i.id === id);
      if (item) item.place = null;
    }, t('plano.quitado'));
  }

  private grabRect(id: string | null | undefined): Rect | null {
    if (id === 'door') {
      const { hinge, free } = this.door();
      return { x: (hinge.x + free.x) / 2, y: (hinge.y + free.y) / 2, w: 0, d: 0 };
    }
    const fixture = this.doc().fixtures.find((f) => f.id === id);
    if (fixture) return { x: fixture.x, y: fixture.y, w: 0, d: 0 };
    const shape = [...this.shapes(), ...this.furniture()].find((s) => s.id === id);
    return shape ? { x: shape.x, y: shape.y, w: shape.w, d: shape.d } : null;
  }

  protected async add(kind: FurnitureKind): Promise<void> {
    let id = '';
    await this.store.change((doc) => (id = addFurniture(doc, kind, t('muebles.' + kind))), t('plano.anadido'));
    this.store.selected.set(id);
  }

  protected async addPoint(kind: FixtureKind): Promise<void> {
    let id = '';
    await this.store.change((doc) => (id = addFixture(doc, kind)), t('plano.anadido'));
    this.store.selected.set(id);
  }

  protected setDoor(change: Partial<Room['door']>): void {
    void this.store.change((doc) => Object.assign(doc.room.door, change), t('puerta.guardada'));
  }

  protected setDoorNumber(field: 'offset' | 'width' | 'height', value: string): void {
    const n = Math.round(Number(value));
    const min = field === 'offset' ? 0 : 40;
    if (value !== '' && Number.isFinite(n)) this.setDoor({ [field]: Math.min(Math.max(n, min), 2000) });
  }

  protected setHeight(fixture: Fixture, value: string): void {
    const z = Math.round(Number(value));
    if (value === '' || !Number.isFinite(z)) return;
    void this.store.change((doc) => {
      const target = doc.fixtures.find((f) => f.id === fixture.id);
      if (target) target.z = Math.min(Math.max(z, 0), doc.room.h);
    }, t('plano.movido'));
  }

  protected removeFixture(id: string): void {
    this.store.selected.set(null);
    void this.store.change((doc) => (doc.fixtures = doc.fixtures.filter((f) => f.id !== id)), t('plano.eliminado'));
  }

  private async place(item: Item, center: Point): Promise<void> {
    const at = snapAt(this.doc(), item.id, '', center.x, center.y);
    this.store.placing.set(null);
    this.store.selected.set(item.id);
    await this.moveTo(item.id, at.x, at.y);
  }

  private moveTo(id: string, x: number, y: number): Promise<boolean> {
    return this.store.change((doc) => {
      if (id === 'door') return moveDoor(doc, x, y);
      if (doc.fixtures.some((f) => f.id === id)) return moveFixture(doc, id, x, y);
      const furniture = doc.furniture.find((f) => f.id === id);
      if (furniture) Object.assign(furniture, { x, y });
      else moveItem(doc, id, '', x, y);
    }, t('plano.movido'));
  }

  private others(id: string): Rect[] {
    return [...this.doc().furniture.map(furnitureSolid), ...this.floor()].filter((s) => s.id !== id);
  }
}
