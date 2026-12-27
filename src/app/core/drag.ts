import { signal } from '@angular/core';
import { Rect } from './geometry';

/** Píxeles que hay que mover el dedo para que un toque se considere arrastre. */
const THRESHOLD = 6;

export interface Point { x: number; y: number }
export interface Dragging { id: string; rect: Rect; origin: Point; from: Point; point: Point; startX: number; startY: number; moved: boolean }

/** Estado de un arrastre sobre un plano SVG (planta o frente de un mueble). */
export class Drag {
  readonly current = signal<Dragging | null>(null);

  start(id: string, rect: Rect, point: Point, event: PointerEvent): void {
    this.current.set({
      id, rect, origin: { x: rect.x, y: rect.y }, from: point, point,
      startX: event.clientX, startY: event.clientY, moved: false,
    });
  }

  /** `place` ajusta la posición propuesta (rejilla, paredes…). */
  move(event: PointerEvent, point: () => Point, place: (rect: Rect) => Point): void {
    const drag = this.current();
    if (!drag) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < THRESHOLD) return;
    const to = point();
    const rect = { ...drag.rect, x: drag.origin.x + to.x - drag.from.x, y: drag.origin.y + to.y - drag.from.y };
    this.current.set({ ...drag, rect: { ...rect, ...place(rect) }, point: to, moved: true });
  }
}

/** Coordenadas de pantalla → unidades del `viewBox` (cm). */
export function toSvg(svg: SVGSVGElement, clientX: number, clientY: number): Point {
  const p = new DOMPoint(clientX, clientY).matrixTransform(svg.getScreenCTM()!.inverse());
  return { x: p.x, y: p.y };
}
