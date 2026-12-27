import { at, emptyRoom, item, shelf } from '../testing';
import { layout } from './geometry';
import { scene } from './scene';

const build = (furnitureAt: { x: number; y: number; rotated?: boolean }) => {
  const doc = emptyRoom([item(1, { place: at(0, 0, 1, false, 'l2') }), item(2, { place: at(100, 100, 2) })]);
  doc.furniture = [{ ...shelf(furnitureAt.x, furnitureAt.y), rotated: !!furnitureAt.rotated }];
  const boxes = scene(doc, layout(doc));
  return { boxes, inside: boxes.find((b) => b.id === 'i1')! };
};

describe('escena 3D', () => {
  it('pone muebles, baldas y bultos en su sitio', () => {
    const { boxes, inside } = build({ x: 0, y: 0 });
    expect(boxes.map((b) => b.kind)).toEqual(['furniture', 'board', 'board', 'item', 'item']);
    // Balda 2: la base está 45 cm arriba más el grosor de la tabla.
    expect(inside).toMatchObject({ x: 0, y: 0, z: 47, w: 40, d: 30, h: 30 });
    expect(boxes.find((b) => b.id === 'i2')).toMatchObject({ x: 100, y: 100, z: 0 });
  });

  it('el frente mira al centro del trastero desde cualquier pared', () => {
    expect(build({ x: 0, y: 160 }).inside).toMatchObject({ x: 50, y: 170, w: 40, d: 30 });
    expect(build({ x: 0, y: 0, rotated: true }).inside).toMatchObject({ x: 0, y: 50, w: 30, d: 40 });
    expect(build({ x: 210, y: 0, rotated: true }).inside).toMatchObject({ x: 220, y: 0, w: 30, d: 40 });
  });
});
