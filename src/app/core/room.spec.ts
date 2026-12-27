import { at, emptyRoom, item, shelf } from '../testing';
import { Door } from './doc';
import { findSpots } from './fit';
import { layout, problems } from './geometry';
import { migrateDoc } from './migrations';
import { addFixture, addFurniture, doorArc, doorBlockers, doorShape, moveDoor, moveFixture, nearestWall } from './room';
import { scene } from './scene';
import { DOC_V3 } from './v3.fixture';
import { look, obstacles, startPose, walk } from './walk';

const door = (extra: Partial<Door>) => ({ ...emptyRoom().room, door: { ...emptyRoom().room.door, offset: 50, width: 80, ...extra } });

describe('puerta', () => {
  it('pone las bisagras donde se ven desde dentro y barre hacia donde abre', () => {
    expect(doorShape(door({ wall: 'south', hinge: 'left', opens: 'in' }))).toMatchObject({ hinge: { x: 130, y: 200 }, leaf: { x: 130, y: 120 } });
    expect(doorShape(door({ wall: 'north', hinge: 'left', opens: 'in' }))).toMatchObject({ hinge: { x: 50, y: 0 }, leaf: { x: 50, y: 80 } });
    expect(doorShape(door({ wall: 'west', hinge: 'left', opens: 'out' }))).toMatchObject({ hinge: { x: 0, y: 130 }, leaf: { x: -80, y: 130 } });
    expect(doorShape(door({ wall: 'east', hinge: 'right', opens: 'out' }))).toMatchObject({ hinge: { x: 250, y: 130 }, leaf: { x: 330, y: 130 } });
    expect(doorArc(doorShape(door({ wall: 'north', hinge: 'left', opens: 'in' })))).toBe('M130 0A80 80 0 0 1 50 80');
    expect(doorArc(doorShape(door({ wall: 'south', hinge: 'left', opens: 'in' })))).toContain(' 0 0 1 ');
  });

  it('se lleva a la pared más cercana sin salirse de ella', () => {
    const doc = emptyRoom();
    moveDoor(doc, 3, 195);
    expect(doc.room.door).toMatchObject({ wall: 'west', offset: 120 });
    moveDoor(doc, 100, 2);
    expect(doc.room.door).toMatchObject({ wall: 'north', offset: 60 });
    expect(nearestWall(doc.room, 248, 100)).toBe('east');
  });

  it('avisa de lo que no la deja abrir solo si abre hacia dentro', () => {
    const doc = emptyRoom([item(1, { place: at(100, 150, 1) })]);
    expect(doorBlockers(doc, layout(doc))).toEqual([]);
    doc.room.door.opens = 'in';
    expect(doorBlockers(doc, layout(doc))).toEqual(['i1']);
    // Lo que abre hacia dentro tampoco se propone como hueco.
    for (const s of findSpots(doc, { w: 40, d: 30, h: 30 })) expect(s.y + 30 <= 120 || s.x + 40 <= 85 || s.x >= 165 || s.z > 0).toBe(true);
  });
});

describe('vigas y puntos', () => {
  it('una viga limita la altura y no sirve de apoyo', () => {
    const doc = emptyRoom([item(1, { size: { w: 40, d: 30, h: 100 }, place: at(0, 90, 1) })]);
    const id = addFurniture(doc, 'beam', 'Viga');
    const beam = doc.furniture.find((f) => f.id === id)!;
    Object.assign(beam, { x: 0, y: 80, z: 90, size: { w: 250, d: 60, h: 160 } });
    const solid = layout(doc).get('i1')!;
    expect(solid.z).toBe(0);
    expect(problems(doc, solid)).toEqual(['tooHigh']);
    expect(findSpots(doc, { w: 40, d: 30, h: 100 }).filter((s) => !s.level).every((s) => s.y + 30 <= 80 || s.y >= 140)).toBe(true);
    expect(scene(doc, layout(doc))[0]).toMatchObject({ z: 90, opaque: true, hanging: true });
  });

  it('añade pilar, mesa y puntos; el enchufe se pega a la pared', () => {
    const doc = emptyRoom([item(1, { shape: 'round', place: at(0, 0, 1) })]);
    addFurniture(doc, 'obstacle', 'Pilar');
    addFurniture(doc, 'table', 'Mesa');
    expect(doc.furniture.map((f) => [f.size.h, f.z, f.sections.length])).toEqual([[250, 0, 0], [75, 0, 0]]);
    const light = addFixture(doc, 'light');
    const socket = addFixture(doc, 'socket');
    expect(doc.fixtures[0]).toMatchObject({ x: 125, y: 100, z: 250 });
    expect(doc.fixtures[1]).toMatchObject({ x: 0, y: 100, z: 30 });
    moveFixture(doc, socket, 120, 190);
    expect(doc.fixtures[1]).toMatchObject({ x: 120, y: 200 });
    moveFixture(doc, socket, 245, 90);
    expect(doc.fixtures[1]).toMatchObject({ x: 250, y: 90 });
    moveFixture(doc, socket, 90, 4);
    expect(doc.fixtures[1]).toMatchObject({ x: 90, y: 0 });
    moveFixture(doc, light, 900, -5);
    expect(doc.fixtures[0]).toMatchObject({ x: 250, y: 0 });
    moveFixture(doc, 'no', 1, 1);
    expect(scene(doc, layout(doc)).find((b) => b.id === 'i1')).toMatchObject({ round: true });
  });

  it('un mueble nuevo no se pone debajo de lo que ya hay', () => {
    const doc = emptyRoom([item(1, { size: { w: 60, d: 60, h: 40 }, place: at(95, 70, 1) })]);
    addFurniture(doc, 'shelf', 'Estantería');
    expect(layout(doc).get('i1')!.z).toBe(0);
    // Sin hueco posible, al centro.
    Object.assign(doc.room, { w: 60, d: 60 });
    addFurniture(doc, 'table', 'Mesa');
    expect(doc.furniture[1]).toMatchObject({ x: 0, y: 0, rotated: false });
  });

  it('los datos de la 0.5.0 se conservan al pasar al esquema 4', () => {
    const { doc, from } = migrateDoc(DOC_V3);
    expect(from).toBe(3);
    expect(doc.room.door).toEqual({ wall: 'south', offset: 85, width: 80, height: 200, hinge: 'left', opens: 'out' });
    expect(doc.furniture[0]).toMatchObject({ name: 'Estantería', z: 0 });
    expect(doc.items[0]).toMatchObject({ shape: 'box', place: { level: 'l2' }, contents: [{ name: 'Bolas', qty: 20 }] });
    expect(doc.fixtures).toEqual([]);
  });
});

describe('caminar', () => {
  const room = { w: 250, d: 200, h: 250 };
  const still = { forward: 0, side: 0, turn: 0 };

  it('empieza en la puerta mirando hacia dentro', () => {
    const pose = startPose(emptyRoom());
    expect(pose).toMatchObject({ x: 125, y: 184 });
    expect(Math.sin(pose.yaw)).toBeCloseTo(-1);
  });

  it('avanza, se desplaza de lado, gira y no atraviesa paredes ni cosas', () => {
    const east = { x: 100, y: 100, yaw: 0, pitch: 0 };
    expect(walk(east, { ...still, forward: 1 }, 0.5, room, [])).toMatchObject({ x: 150, y: 100 });
    expect(walk(east, { ...still, side: 1 }, 0.5, room, [])).toMatchObject({ x: 100, y: 150 });
    expect(walk(east, { ...still, turn: 1 }, 0.5, room, []).yaw).toBeCloseTo(0.9);
    expect(walk(east, { ...still, forward: 1 }, 10, room, [])).toMatchObject({ x: 235 });
    const wall = { x: 140, y: 0, w: 20, d: 200 };
    expect(walk(east, { ...still, forward: 1 }, 0.3, room, [wall])).toMatchObject({ x: 100 });
    // Se desliza a lo largo del obstáculo y se puede salir si se está dentro de uno.
    expect(walk({ ...east, x: 120, yaw: Math.PI / 4 }, { ...still, forward: 1 }, 0.2, room, [wall]).y).toBeGreaterThan(100);
    expect(walk({ ...east, x: 150 }, { ...still, forward: -1 }, 0.5, room, [wall]).x).toBe(100);
  });

  it('choca con lo que está a la altura del cuerpo y deja mirar', () => {
    const doc = emptyRoom([item(1, { size: { w: 40, d: 30, h: 10 }, place: at(0, 0, 1) })]);
    doc.furniture = [shelf(100, 0)];
    doc.furniture.push({ ...shelf(), id: 'b', kind: 'beam', z: 220, sections: [] });
    expect(obstacles(doc, layout(doc)).length).toBe(1);
    const pose = look({ x: 0, y: 0, yaw: 0, pitch: 0 }, 100, -1000);
    expect(pose.yaw).toBeCloseTo(0.6);
    expect(pose.pitch).toBe(1.3);
  });
});
