/** Modelo del documento que se guarda entero en el dispositivo. Medidas en centímetros. */
export interface Size { w: number; d: number; h: number }

export type Wall = 'north' | 'south' | 'east' | 'west';
export const WALLS: readonly Wall[] = ['north', 'south', 'east', 'west'];

export interface Door { wall: Wall; offset: number; width: number }
export interface Room extends Size { measured: boolean; door: Door }

/** Posición en planta (esquina superior izquierda). `seq` ordena el apilado: el mayor queda encima. */
export interface Place { x: number; y: number; rotated: boolean; seq: number }

export type FurnitureKind = 'shelf' | 'wardrobe' | 'obstacle';
export const FURNITURE_KINDS: readonly FurnitureKind[] = ['shelf', 'wardrobe', 'obstacle'];
export interface Furniture { id: string; kind: FurnitureKind; name: string; size: Size; x: number; y: number; rotated: boolean }

export type ItemKind = 'box' | 'suitcase' | 'bag' | 'loose';
export const ITEM_KINDS: readonly ItemKind[] = ['box', 'suitcase', 'bag', 'loose'];

export const COLORS = ['carton', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'grey', 'black'] as const;
export type ColorKey = (typeof COLORS)[number];

export interface Content { name: string; qty: number }

export interface Item {
  id: string;
  number: number;
  kind: ItemKind;
  name: string;
  size: Size;
  color: ColorKey;
  tags: string[];
  contents: Content[];
  notes: string;
  place: Place | null;
}

/** Versión del esquema. Cada cambio de forma exige una migración nueva en `migrations.ts`. */
export const DOC_VERSION = 1;

export interface Doc {
  version: number;
  room: Room;
  furniture: Furniture[];
  items: Item[];
  /** Último número entregado: los números no se reutilizan solos. */
  lastNumber: number;
  createdAt: string;
  lastBackupAt: string;
}

export const newId = (): string => crypto.randomUUID();

/** Documento inicial: medidas orientativas (marcadas «sin medir») con la estantería y el armario. */
export function newDoc(now = new Date()): Doc {
  return {
    version: DOC_VERSION,
    room: { w: 250, d: 200, h: 250, measured: false, door: { wall: 'south', offset: 85, width: 80 } },
    furniture: [
      { id: newId(), kind: 'shelf', name: 'Estantería', size: { w: 90, d: 40, h: 180 }, x: 0, y: 0, rotated: false },
      { id: newId(), kind: 'wardrobe', name: 'Armario', size: { w: 100, d: 55, h: 200 }, x: 150, y: 0, rotated: false },
    ],
    items: [],
    lastNumber: 0,
    createdAt: now.toISOString(),
    lastBackupAt: '',
  };
}

export function nextNumber(doc: Doc): number {
  return doc.items.reduce((m, i) => Math.max(m, i.number), doc.lastNumber) + 1;
}

export const nextSeq = (doc: Doc): number => doc.items.reduce((m, i) => Math.max(m, i.place?.seq ?? 0), 0) + 1;
