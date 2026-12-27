import { at, emptyRoom, item, shelf } from '../testing';
import { doorZone, findSpots } from './fit';
import { layout } from './geometry';
import { migrateDoc } from './migrations';
import { activeSeasons, giveBack, inSeason, outList, today } from './out';
import { moveItem } from './placement';
import { decodeQr, parseQr, qrPath, qrText } from './qr';
import { whereIs } from './where';
import { DOC_V2 } from './v2.fixture';

describe('migración 2 → 3', () => {
  it('añade fuera y temporadas sin perder nada', () => {
    const { doc, from } = migrateDoc(DOC_V2);
    expect(from).toBe(2);
    expect(doc.seasons).toEqual([]);
    expect(doc.items).toEqual([{ ...DOC_V2.items[0], shape: 'box', outSince: '', contents: [{ name: 'Bolas', qty: 20, outSince: '' }] }]);
    expect(doc.furniture).toEqual(DOC_V2.furniture.map((f) => ({ ...f, z: 0 })));
  });
});

describe('cosas fuera', () => {
  const doc = () =>
    emptyRoom([
      item(1, { name: 'Camping', outSince: '2026-08-01', place: at(0, 0, 1) }),
      item(2, { place: at(0, 0, 2), contents: [{ name: 'Tienda', qty: 1, outSince: '2026-07-01' }, { name: 'Saco', qty: 2, outSince: '' }] }),
    ]);

  it('no ocupa sitio y se lista de lo más antiguo a lo más nuevo', () => {
    const d = doc();
    expect(layout(d).has('i1')).toBe(false);
    expect(layout(d).get('i2')!.z).toBe(0);
    expect(outList(d).map((e) => [e.name, e.content])).toEqual([['Tienda', 0], ['Camping', -1]]);
    expect(whereIs(d, d.items[0], layout(d))).toBe('Fuera desde el 01/08/2026');
  });

  it('al volver queda encima de lo que ocupó su sitio', () => {
    const d = doc();
    giveBack(d, 'i1', -1);
    giveBack(d, 'i2', 0);
    giveBack(d, 'i2', 9);
    giveBack(d, 'no', -1);
    expect(outList(d)).toEqual([]);
    expect(layout(d).get('i1')!.z).toBe(30);
  });

  it('colocarlo lo da por devuelto', () => {
    const d = doc();
    moveItem(d, 'i1', '', 100, 100);
    expect(d.items[0].outSince).toBe('');
    expect(today(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('temporadas', () => {
  it('avisa desde el mes anterior, también cruzando el año', () => {
    const navidad = { tag: 'Navidad', from: 12, to: 1 };
    expect([10, 11, 12, 1, 2].map((m) => inSeason(navidad, m))).toEqual([false, true, true, true, false]);
    expect([5, 6, 9, 10].map((m) => inSeason({ tag: 'v', from: 7, to: 9 }, m))).toEqual([false, true, true, false]);
    expect(inSeason({ tag: 'e', from: 1, to: 2 }, 12)).toBe(true);
  });

  it('dice qué bultos tocan y calla si no hay ninguno', () => {
    const d = emptyRoom([item(1, { tags: ['navidad'] }), item(4, { tags: ['Navidad'] })]);
    d.seasons = [{ tag: 'Navidad', from: 12, to: 1 }, { tag: 'Playa', from: 12, to: 1 }];
    expect(activeSeasons(d, new Date(2026, 11, 27))).toEqual([{ tag: 'Navidad', numbers: '#1, #4' }]);
  });
});

describe('¿dónde cabe?', () => {
  it('propone primero el suelo junto a las paredes y respeta la puerta', () => {
    const d = emptyRoom();
    const spots = findSpots(d, { w: 60, d: 40, h: 40 });
    expect(spots.length).toBeGreaterThan(1);
    expect(spots[0]).toMatchObject({ level: '', x: 0, y: 0, z: 0, on: '' });
    const door = doorZone(d);
    for (const s of spots) {
      const w = s.rotated ? 40 : 60;
      const depth = s.rotated ? 60 : 40;
      expect(s.x + w > door.x && s.x < door.x + door.w && s.y + depth > door.y).toBe(false);
    }
  });

  it('usa baldas y apila solo si queda apoyado entero', () => {
    const d = emptyRoom([item(1, { size: { w: 90, d: 40, h: 30 }, place: at(0, 0, 1) })]);
    d.room = { ...d.room, w: 90, d: 40, door: { ...d.room.door, wall: 'south', offset: 0, width: 0 } };
    const on = findSpots(d, { w: 30, d: 30, h: 20 });
    expect(on[0]).toMatchObject({ z: 30, on: '#1' });
    d.furniture = [shelf()];
    d.items = [];
    const spots = findSpots(d, { w: 30, d: 30, h: 40 });
    expect(spots.some((s) => s.level === 'l1' && s.z === 0)).toBe(true);
    expect(spots.some((s) => s.on === 'Estantería')).toBe(true);
  });

  it('no encuentra hueco para algo enorme y descuenta el propio bulto', () => {
    const d = emptyRoom([item(1, { size: { w: 200, d: 150, h: 100 }, place: at(0, 0, 1) })]);
    d.room = { ...d.room, w: 200, d: 150, h: 100, door: { ...d.room.door, wall: 'north', offset: 0, width: 0 } };
    expect(findSpots(d, { w: 200, d: 150, h: 100 })).toEqual([]);
    expect(findSpots(d, { w: 200, d: 150, h: 100 }, 'i1').length).toBe(1);
    expect(findSpots(d, { w: 500, d: 500, h: 10 })).toEqual([]);
  });

  it('la zona de la puerta sigue a su pared', () => {
    const d = emptyRoom();
    const zone = (wall: 'north' | 'east' | 'west') => doorZone({ ...d, room: { ...d.room, door: { ...d.room.door, wall, offset: 10, width: 80 } } });
    expect(zone('north')).toEqual({ x: 10, y: 0, w: 80, d: 60 });
    expect(zone('west')).toEqual({ x: 0, y: 10, w: 60, d: 80 });
    expect(zone('east')).toEqual({ x: 190, y: 10, w: 60, d: 80 });
  });
});

describe('QR', () => {
  it('lleva solo el identificador', () => {
    expect(parseQr(qrText('abc'))).toBe('abc');
    expect(parseQr('https://otra.cosa')).toBeNull();
  });

  it('lo que se pinta se vuelve a leer', () => {
    const { size, path } = qrPath(qrText('11111111-2222-3333-4444-555555555555'));
    const scale = 6;
    const side = (size + 8) * scale;
    const data = new Uint8ClampedArray(side * side * 4).fill(255);
    for (const [, col, row] of path.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          const i = (((Number(row) + 4) * scale + y) * side + (Number(col) + 4) * scale + x) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
      }
    }
    expect(decodeQr({ data, width: side, height: side })).toBe('trastero:item:11111111-2222-3333-4444-555555555555');
    expect(decodeQr({ data: new Uint8ClampedArray(400).fill(255), width: 10, height: 10 })).toBeNull();
  });
});
