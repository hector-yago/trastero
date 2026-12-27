import { at, emptyRoom, item } from '../testing';
import { blockers, footprint, issues, layout, overlaps, snap, supports } from './geometry';

describe('geometría', () => {
  it('gira la huella y no cuenta como solape tocarse', () => {
    expect(footprint({ w: 40, d: 30, h: 10 }, true)).toEqual({ w: 30, d: 40 });
    expect(overlaps({ x: 0, y: 0, w: 10, d: 10 }, { x: 10, y: 0, w: 10, d: 10 })).toBe(false);
    expect(overlaps({ x: 0, y: 0, w: 11, d: 10 }, { x: 10, y: 0, w: 10, d: 10 })).toBe(true);
  });

  it('apila por orden de colocación y sabe qué hay que mover', () => {
    const doc = emptyRoom([
      item(3, { place: at(0, 0, 3) }),
      item(1, { place: at(0, 0, 1) }),
      item(2, { place: at(10, 10, 2) }),
      item(4, { place: at(100, 100, 4) }),
      item(5),
    ]);
    const solids = layout(doc);
    expect([1, 2, 3, 4].map((n) => solids.get('i' + n)!.z)).toEqual([0, 30, 60, 0]);
    expect(solids.has('i5')).toBe(false);
    expect(blockers(solids, 'i1').sort()).toEqual(['i2', 'i3']);
    expect(blockers(solids, 'i4')).toEqual([]);
    expect(blockers(solids, 'i5')).toEqual([]);
    expect(supports(doc, solids, 'i2')).toEqual(['i1']);
    expect(supports(doc, solids, 'i1')).toEqual([]);
  });

  it('un bulto sobre un mueble descansa encima de él', () => {
    const doc = emptyRoom([item(1, { place: at(0, 0, 1) })]);
    doc.furniture = [{ id: 'f', kind: 'wardrobe', name: 'Armario', size: { w: 100, d: 55, h: 200 }, x: 0, y: 0, rotated: false }];
    const solid = layout(doc).get('i1')!;
    expect(solid.z).toBe(200);
    expect(issues(solid, { w: 250, d: 200, h: 220 })).toEqual(['tooHigh']);
    expect(issues({ ...solid, x: 230 }, doc.room)).toEqual(['outside']);
  });

  it('ajusta a la rejilla, a las paredes y a los cantos vecinos sin salirse', () => {
    const room = { w: 250, d: 200, h: 250 };
    expect(snap({ x: 63, y: 87, w: 40, d: 30 }, room, [])).toEqual({ x: 65, y: 85 });
    expect(snap({ x: 4, y: 165, w: 40, d: 30 }, room, [])).toEqual({ x: 0, y: 170 });
    expect(snap({ x: 57, y: 100, w: 40, d: 30 }, room, [{ x: 0, y: 0, w: 52, d: 10 }]).x).toBe(52);
    expect(snap({ x: 500, y: -50, w: 40, d: 30 }, room, [])).toEqual({ x: 210, y: 0 });
  });
});
