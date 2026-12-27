// Documentos tal como los guardaban versiones publicadas: [esquema, versión de IndexedDB, documento].
const v1 = {
  version: 1,
  room: { w: 250, d: 200, h: 250, measured: false, door: { wall: 'south', offset: 85, width: 80 } },
  furniture: [{ id: 'est', kind: 'shelf', name: 'Estantería', size: { w: 90, d: 40, h: 180 }, x: 0, y: 0, rotated: false }],
  items: [
    { id: 'a', number: 1, kind: 'box', name: 'Adornos', size: { w: 60, d: 45, h: 45 }, color: 'red', tags: [], contents: [], notes: '', place: { x: 100, y: 120, rotated: false, seq: 1 } },
    { id: 'b', number: 2, kind: 'bag', name: 'Ropa', size: { w: 40, d: 30, h: 30 }, color: 'blue', tags: [], contents: [], notes: '', place: null },
  ],
  lastNumber: 2,
  createdAt: '2026-12-27T10:00:00.000Z',
  lastBackupAt: '',
};

const v2 = {
  ...v1,
  version: 2,
  furniture: [{ ...v1.furniture[0], sections: [{ id: 's', w: 90, levels: [{ id: 'l1', h: 45 }] }] }],
  items: v1.items.map((i) => ({ ...i, photos: [], place: i.place && { ...i.place, level: '' } })),
};

const v3 = {
  ...v2,
  version: 3,
  seasons: [],
  items: v2.items.map((i) => ({ ...i, outSince: '' })),
};

export const OLD_DOCS = [[1, 1, v1], [2, 2, v2], [3, 2, v3]];
