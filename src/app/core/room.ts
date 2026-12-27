/** Elementos del trastero que no son bultos: muebles nuevos, puerta, luces y enchufes. */
import { Doc, Fixture, FixtureKind, FurnitureKind, Room, Size, Wall, defaultSections, newId } from './doc';
import { findSpots } from './fit';
import { GRID, Rect, Solid, furnitureSolid, overlaps } from './geometry';

const SIZES: Record<FurnitureKind, (room: Room) => Size> = {
  shelf: () => ({ w: 90, d: 40, h: 180 }),
  wardrobe: () => ({ w: 100, d: 55, h: 200 }),
  table: () => ({ w: 120, d: 60, h: 75 }),
  obstacle: (room) => ({ w: 20, d: 20, h: room.h }),
  beam: (room) => ({ w: room.w, d: 20, h: 30 }),
};

const clamp = (v: number, max: number): number => Math.min(Math.max(v, 0), Math.max(max, 0));
const toGrid = (v: number): number => Math.round(v / GRID) * GRID;

/**
 * Añade un mueble, pilar o viga y devuelve su identificador. Lo que apoya en el suelo va a un hueco
 * libre, para no dejar subido encima lo que ya estaba; si no lo hay, o cuelga, va al centro.
 */
export function addFurniture(doc: Doc, kind: FurnitureKind, name: string): string {
  const size = SIZES[kind](doc.room);
  const id = newId();
  const free = kind === 'beam' ? undefined : findSpots(doc, size, '', 100).find((s) => !s.level && !s.z);
  doc.furniture.push({
    id, kind, name, size, rotated: free?.rotated ?? false, sections: defaultSections(kind, size),
    x: free?.x ?? clamp(toGrid((doc.room.w - size.w) / 2), doc.room.w - size.w),
    y: free?.y ?? clamp(toGrid((doc.room.d - size.d) / 2), doc.room.d - size.d),
    z: kind === 'beam' ? Math.max(doc.room.h - size.h, 0) : 0,
  });
  return id;
}

/** La pared más cercana a un punto de planta. */
export function nearestWall(room: Room, x: number, y: number): Wall {
  const gaps: [Wall, number][] = [['north', y], ['south', room.d - y], ['west', x], ['east', room.w - x]];
  return gaps.sort((a, b) => a[1] - b[1])[0][0];
}

/** Lleva la puerta a la pared más cercana, centrada donde está el dedo. */
export function moveDoor(doc: Doc, x: number, y: number): void {
  const door = doc.room.door;
  door.wall = nearestWall(doc.room, x, y);
  const horizontal = door.wall === 'north' || door.wall === 'south';
  door.offset = clamp(toGrid((horizontal ? x : y) - door.width / 2), (horizontal ? doc.room.w : doc.room.d) - door.width);
}

export interface Point { x: number; y: number }
export interface DoorShape {
  /** Extremos del hueco: `hinge` es el de las bisagras. */
  hinge: Point; free: Point;
  /** Punta de la hoja abierta 90°. */
  leaf: Point;
  /** Cuadrado que barre la hoja. */
  swing: Rect;
}

export function doorShape(room: Room): DoorShape {
  const { wall, offset, width, hinge, opens } = room.door;
  const horizontal = wall === 'north' || wall === 'south';
  const length = horizontal ? room.w : room.d;
  const from = Math.min(offset, length);
  const to = Math.min(offset + width, length);
  const fixed = wall === 'north' || wall === 'west' ? 0 : horizontal ? room.d : room.w;
  const at = (along: number): Point => (horizontal ? { x: along, y: fixed } : { x: fixed, y: along });
  // Mirando la puerta desde dentro, la izquierda es el extremo inicial en las paredes de arriba y derecha.
  const startIsHinge = (wall === 'north' || wall === 'east') === (hinge === 'left');
  const h = at(startIsHinge ? from : to);
  const free = at(startIsHinge ? to : from);
  const turn = (wall === 'north' || wall === 'west' ? 1 : -1) * (opens === 'in' ? 1 : -1) * (to - from);
  const leaf = horizontal ? { x: h.x, y: h.y + turn } : { x: h.x + turn, y: h.y };
  const xs = [h.x, free.x, leaf.x];
  const ys = [h.y, free.y, leaf.y];
  const swing = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), d: Math.max(...ys) - Math.min(...ys) };
  return { hinge: h, free, leaf, swing };
}

/** Recorrido de la hoja, para pintarlo en el plano. */
export function doorArc({ hinge, free, leaf }: DoorShape): string {
  const radius = Math.hypot(free.x - hinge.x, free.y - hinge.y);
  const clockwise = (free.x - hinge.x) * (leaf.y - hinge.y) - (free.y - hinge.y) * (leaf.x - hinge.x) > 0;
  return `M${free.x} ${free.y}A${radius} ${radius} 0 0 ${clockwise ? 1 : 0} ${leaf.x} ${leaf.y}`;
}

/** Bultos y muebles que no dejan abrir la puerta (solo si abre hacia dentro). */
export function doorBlockers(doc: Doc, solids: Map<string, Solid>): string[] {
  if (doc.room.door.opens !== 'in') return [];
  const { swing } = doorShape(doc.room);
  return [...doc.furniture.map(furnitureSolid), ...[...solids.values()].filter((s) => !s.space)]
    .filter((s) => s.z < doc.room.door.height && overlaps(s, swing))
    .map((s) => s.id);
}

/** Los enchufes van pegados a una pared; las luces, donde se suelten. */
export function moveFixture(doc: Doc, id: string, x: number, y: number): void {
  const fixture = doc.fixtures.find((f) => f.id === id);
  if (!fixture) return;
  const at = { x: clamp(toGrid(x), doc.room.w), y: clamp(toGrid(y), doc.room.d) };
  if (fixture.kind === 'socket') {
    const wall = nearestWall(doc.room, at.x, at.y);
    if (wall === 'north') at.y = 0;
    else if (wall === 'south') at.y = doc.room.d;
    else if (wall === 'west') at.x = 0;
    else at.x = doc.room.w;
  }
  Object.assign(fixture, at);
}

export function addFixture(doc: Doc, kind: FixtureKind): string {
  const fixture: Fixture = { id: newId(), kind, x: 0, y: 0, z: kind === 'light' ? doc.room.h : 30 };
  doc.fixtures.push(fixture);
  moveFixture(doc, fixture.id, kind === 'light' ? doc.room.w / 2 : 0, doc.room.d / 2);
  return fixture.id;
}

