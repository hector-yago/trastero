/** Documento tal como lo guardaba la 0.5.0 (esquema 3). No editar. */
export const DOC_V3 = {
  version: 3,
  room: { w: 250, d: 200, h: 250, measured: true, door: { wall: 'south', offset: 85, width: 80 } },
  furniture: [
    {
      id: 'est', kind: 'shelf', name: 'Estantería', size: { w: 90, d: 40, h: 180 }, x: 0, y: 0, rotated: false,
      sections: [{ id: 's', w: 90, levels: [{ id: 'l1', h: 45 }, { id: 'l2', h: 45 }] }],
    },
  ],
  items: [
    {
      id: 'a', number: 1, kind: 'box', name: 'Adornos', size: { w: 60, d: 40, h: 40 }, color: 'red', tags: ['Navidad'],
      contents: [{ name: 'Bolas', qty: 20, outSince: '' }], notes: '', photos: [], outSince: '', place: { level: 'l2', x: 10, y: 0, rotated: false, seq: 1 },
    },
  ],
  seasons: [{ tag: 'Navidad', from: 12, to: 1 }],
  lastNumber: 1,
  createdAt: '2026-12-27T10:00:00.000Z',
  lastBackupAt: '',
};
