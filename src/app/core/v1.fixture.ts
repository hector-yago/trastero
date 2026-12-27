/** Documento tal como lo guardaba la 0.1.0 (esquema 1). No editar: es el punto de partida de la migración. */
export const DOC_V1 = {
  version: 1,
  room: { w: 250, d: 200, h: 250, measured: false, door: { wall: 'south', offset: 85, width: 80 } },
  furniture: [
    { id: 'est', kind: 'shelf', name: 'Estantería', size: { w: 90, d: 40, h: 180 }, x: 0, y: 0, rotated: false },
    { id: 'arm', kind: 'wardrobe', name: 'Armario', size: { w: 100, d: 55, h: 200 }, x: 150, y: 0, rotated: false },
    { id: 'pil', kind: 'obstacle', name: 'Pilar', size: { w: 30, d: 30, h: 250 }, x: 0, y: 100, rotated: false },
  ],
  items: [
    {
      id: 'a', number: 1, kind: 'box', name: 'Adornos', size: { w: 60, d: 45, h: 45 }, color: 'red',
      tags: ['Navidad'], contents: [{ name: 'Bolas', qty: 20 }], notes: 'arriba', place: { x: 100, y: 120, rotated: true, seq: 1 },
    },
    { id: 'b', number: 2, kind: 'bag', name: 'Ropa', size: { w: 40, d: 30, h: 30 }, color: 'blue', tags: [], contents: [], notes: '', place: null },
  ],
  lastNumber: 2,
  createdAt: '2026-12-27T10:00:00.000Z',
  lastBackupAt: '',
};
