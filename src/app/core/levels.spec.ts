import { at, emptyRoom, item, shelf } from '../testing';
import { buildBackup, parseBackup } from './backup';
import { dropOrphans, findLevel, newDoc } from './doc';
import { elevation } from './elevation';
import { blockers, bounds, layout } from './geometry';
import { migrateDoc } from './migrations';
import { moveItem, rotate, snapAt } from './placement';
import { addFurniture } from './room';
import { levelName, whereIs } from './where';
import { DOC_V1 } from './v1.fixture';

describe('migración 1 → 2', () => {
  it('añade baldas y fotos sin perder nada', () => {
    const { doc, from } = migrateDoc(DOC_V1);
    expect(from).toBe(1);
    expect(doc.items).toEqual(
      DOC_V1.items.map((i) => ({ ...i, photos: [], outSince: '', shape: 'box', contents: i.contents.map((c) => ({ ...c, outSince: '' })), place: i.place ? { ...i.place, level: '' } : null })),
    );
    expect(doc.furniture.map((f) => f.sections.map((s) => s.levels.length))).toEqual([[4], [3, 2], []]);
    expect(doc.room).toMatchObject(DOC_V1.room);
  });
});

describe('baldas', () => {
  const doc = () => {
    const d = emptyRoom([
      item(1, { place: at(0, 0, 1, false, 'l1') }),
      item(2, { place: at(10, 0, 2, false, 'l1') }),
      item(3, { place: at(0, 0, 3, false, 'l2') }),
      item(4, { place: at(0, 0, 4) }),
    ]);
    d.furniture = [shelf()];
    return d;
  };

  it('apila cada balda por separado y lo del suelo encima del mueble', () => {
    const solids = layout(doc());
    expect([1, 2, 3, 4].map((n) => solids.get('i' + n)!.z)).toEqual([0, 30, 0, 180]);
    expect(blockers(solids, 'i1')).toEqual(['i2']);
    expect(bounds(doc(), 'l1')).toEqual({ w: 90, d: 40, h: 45 });
    expect(bounds(doc(), '').w).toBe(250);
  });

  it('nombra la balda y dice dónde está', () => {
    const d = doc();
    expect(levelName(d, 'l2')).toBe('balda 2');
    expect(levelName(d, 'nada')).toBe('');
    expect(whereIs(d, d.items[2], layout(d))).toBe('Estantería, balda 2');
    const full = newDoc();
    addFurniture(full, 'wardrobe', 'Armario');
    expect(levelName(full, full.furniture[0].sections[1].levels[0].id)).toBe('hueco 2, balda 1');
  });

  it('coloca, gira y suelta lo que se queda sin balda', () => {
    const d = doc();
    expect(snapAt(d, 'i4', 'l2', 70, 0)).toEqual({ x: 50, y: 0 });
    moveItem(d, 'i4', 'l2', 50, 7);
    expect(d.items[3].place).toEqual({ level: 'l2', x: 50, y: 0, rotated: false, seq: 5 });
    rotate(d, 'i4');
    expect(d.items[3].place).toMatchObject({ rotated: true, x: 50, y: 0 });
    rotate(d, 'no-existe');
    d.furniture[0].sections[0].levels.pop();
    dropOrphans(d);
    expect(d.items.map((i) => !!i.place)).toEqual([true, true, false, false]);
    expect(findLevel(d, 'l2')).toBeNull();
  });

  it('el alzado proyecta cada pared desde dentro', () => {
    const d = emptyRoom([item(1, { place: at(0, 100, 1) }), item(2, { place: at(10, 0, 2, false, 'l1') })]);
    d.furniture = [shelf(200, 0)];
    const solids = layout(d);
    const face = (wall: 'north' | 'south' | 'east' | 'west') => elevation(d, solids, wall).faces.find((f) => f.id === 'i1')!;
    expect(face('north')).toMatchObject({ x: 0, w: 40, h: 30 });
    expect(face('south').x).toBe(210);
    expect(face('east')).toMatchObject({ x: 100, w: 30 });
    expect(face('west').x).toBe(70);
    expect(elevation(d, solids, 'east').width).toBe(200);
    // Lo que está dentro del mueble no se dibuja.
    expect(elevation(d, solids, 'north').faces.map((f) => f.id)).toEqual(['f', 'i1']);
  });
});

describe('copia con fotos', () => {
  it('lleva las fotos referenciadas y vuelve con ellas', async () => {
    const id = '11111111-2222-3333-4444-555555555555';
    const doc = emptyRoom([item(1, { photos: [id] })]);
    const photos = new Map([[id, { full: new Blob(['grande']), thumb: new Blob(['mini']) }]]);
    const parsed = await parseBackup(await buildBackup(doc, '0.2.0', new Date(), photos));
    expect(await parsed.photos.get(id)!.full.text()).toBe('grande');
    expect(await parsed.photos.get(id)!.thumb.text()).toBe('mini');
    expect((await parseBackup(await buildBackup(doc, '0.2.0'))).photos.size).toBe(0);
  });
});
