import { at, emptyRoom, item, shelf } from '../testing';
import { dragFurniture, dropItem } from './edit3d';
import { layout } from './geometry';
import { alongShelf, scene } from './scene';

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

describe('editar en 3D', () => {
  const doc = () => {
    const d = emptyRoom([item(1, { place: at(0, 0, 1) }), item(2)]);
    d.furniture = [shelf(0, 0)];
    return d;
  };
  const hit = (kind: 'item' | 'board' | 'top' | 'floor', id: string, x: number, y: number) => ({ kind, id, x, y, z: 0 });
  const place = (d: ReturnType<typeof doc>, id: string) => d.items.find((i) => i.id === id)!.place!;

  it('deja el bulto en la balda, en el suelo o sobre otro según lo señalado', () => {
    const d = doc();
    dropItem(d, 'i2', hit('board', 'l2', 70, 10));
    expect(place(d, 'i2')).toMatchObject({ level: 'l2', x: 50, y: 0 });
    dropItem(d, 'i1', hit('item', 'i2', 25, 10));
    expect(place(d, 'i1').level).toBe('l2');
    dropItem(d, 'i1', hit('floor', '', 100, 100), { x: 20, y: 15 });
    expect(place(d, 'i1')).toMatchObject({ level: '', x: 100, y: 100 });
    dropItem(d, 'nada', hit('floor', '', 0, 0));
    expect(d.items.length).toBe(2);
  });

  it('mide a lo ancho de la balda según hacia dónde mira el mueble', () => {
    const d = doc();
    expect(alongShelf(d, 'l1', 30, 0)).toBe(30);
    d.furniture = [shelf(0, 160)];
    expect(alongShelf(d, 'l1', 30, 170)).toBe(60);
  });

  it('mueve un mueble sin salir del trastero', () => {
    const d = doc();
    dragFurniture(d, 'f', 500, 3);
    expect(d.furniture[0]).toMatchObject({ x: 160, y: 0 });
    dragFurniture(d, 'nada', 0, 0);
  });
});
