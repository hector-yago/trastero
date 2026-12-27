/** Modelo del documento que se guarda entero en el dispositivo. Medidas en centímetros. */
export interface Size { w: number; d: number; h: number }

export type Wall = 'north' | 'south' | 'east' | 'west';
export const WALLS: readonly Wall[] = ['north', 'south', 'east', 'west'];

/** `hinge`: lado de las bisagras mirando la puerta desde dentro. */
export interface Door { wall: Wall; offset: number; width: number; height: number; hinge: 'left' | 'right'; opens: 'in' | 'out' }
export interface Room extends Size { measured: boolean; door: Door }

/**
 * Dónde está un bulto: `level` vacío = suelo del trastero (x, y en planta); si no, la balda con ese id
 * (x desde su lado izquierdo). `seq` ordena el apilado: el mayor queda encima.
 */
export interface Place { level: string; x: number; y: number; rotated: boolean; seq: number }

/** Las baldas van de abajo arriba; `h` es el hueco libre de cada una. */
export interface Level { id: string; h: number }
/** Columna de un mueble (una estantería tiene una; un armario, varias). */
export interface Section { id: string; w: number; levels: Level[] }

export type FurnitureKind = 'shelf' | 'wardrobe' | 'table' | 'obstacle' | 'beam';
export const FURNITURE_KINDS: readonly FurnitureKind[] = ['shelf', 'wardrobe', 'table', 'obstacle', 'beam'];
/** `z`: altura de su base; mayor que 0 en vigas y techos bajos, que no sirven de apoyo. */
export interface Furniture { id: string; kind: FurnitureKind; name: string; size: Size; x: number; y: number; z: number; rotated: boolean; sections: Section[] }
export const hasSections = (kind: FurnitureKind): boolean => kind === 'shelf' || kind === 'wardrobe';

/** Luz o enchufe: un punto en planta (x, y) a una altura z. */
export type FixtureKind = 'light' | 'socket';
export const FIXTURE_KINDS: readonly FixtureKind[] = ['light', 'socket'];
export interface Fixture { id: string; kind: FixtureKind; x: number; y: number; z: number }

export type Shape = 'box' | 'round';
export const SHAPES: readonly Shape[] = ['box', 'round'];

export type ItemKind = 'box' | 'suitcase' | 'bag' | 'loose';
export const ITEM_KINDS: readonly ItemKind[] = ['box', 'suitcase', 'bag', 'loose'];

export const COLORS = ['carton', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'grey', 'black'] as const;
export type ColorKey = (typeof COLORS)[number];

/** `outSince`: fecha `AAAA-MM-DD` desde que está fuera del trastero; vacío si está dentro. */
export interface Content { name: string; qty: number; outSince: string }

/** Meses (1-12) en que interesa lo marcado con una etiqueta; puede cruzar el año. */
export interface Season { tag: string; from: number; to: number }

export interface Item {
  id: string;
  number: number;
  kind: ItemKind;
  name: string;
  size: Size;
  /** `round`: cilindro de pie; `w` y `d` valen el diámetro. */
  shape: Shape;
  color: ColorKey;
  tags: string[];
  contents: Content[];
  notes: string;
  /** Identificadores de las fotos guardadas aparte. */
  photos: string[];
  place: Place | null;
  /** El bulto entero está fuera; conserva su sitio para cuando vuelva. */
  outSince: string;
}

/** Versión del esquema. Cada cambio de forma exige una migración nueva en `migrations.ts`. */
export const DOC_VERSION = 4;

export interface Doc {
  version: number;
  room: Room;
  furniture: Furniture[];
  fixtures: Fixture[];
  items: Item[];
  seasons: Season[];
  /** Último número entregado: los números no se reutilizan solos. */
  lastNumber: number;
  createdAt: string;
  lastBackupAt: string;
}

export const newId = (): string => crypto.randomUUID();

/** Huecos con los que nace un mueble, repartidos según su tamaño. */
export function defaultSections(kind: FurnitureKind, size: Size): Section[] {
  if (!hasSections(kind)) return [];
  const column = (w: number, levels: number): Section => ({
    id: newId(), w, levels: Array.from({ length: levels }, () => ({ id: newId(), h: Math.floor(size.h / levels) })),
  });
  if (kind === 'shelf') return [column(size.w, 4)];
  const half = Math.floor(size.w / 2);
  return [column(half, 3), column(size.w - half, 2)];
}

/** Documento inicial: un trastero vacío con medidas orientativas (marcadas «sin medir»). */
export function newDoc(now = new Date()): Doc {
  return {
    version: DOC_VERSION,
    room: { w: 250, d: 200, h: 250, measured: false, door: { wall: 'south', offset: 85, width: 80, height: 200, hinge: 'left', opens: 'out' } },
    furniture: [],
    fixtures: [],
    items: [],
    seasons: [],
    lastNumber: 0,
    createdAt: now.toISOString(),
    lastBackupAt: '',
  };
}

export function nextNumber(doc: Doc): number {
  return doc.items.reduce((m, i) => Math.max(m, i.number), doc.lastNumber) + 1;
}

export const nextSeq = (doc: Doc): number => doc.items.reduce((m, i) => Math.max(m, i.place?.seq ?? 0), 0) + 1;

export interface LevelRef { furniture: Furniture; section: Section; level: Level; sectionIndex: number; levelIndex: number }

export function findLevel(doc: Doc, levelId: string): LevelRef | null {
  for (const furniture of doc.furniture) {
    for (const [sectionIndex, section] of furniture.sections.entries()) {
      const levelIndex = section.levels.findIndex((l) => l.id === levelId);
      if (levelIndex >= 0) return { furniture, section, level: section.levels[levelIndex], sectionIndex, levelIndex };
    }
  }
  return null;
}

/** Los bultos cuya balda ya no existe pasan a «sin colocar». Modifica el documento. */
export function dropOrphans(doc: Doc): void {
  for (const item of doc.items) {
    if (item.place?.level && !findLevel(doc, item.place.level)) item.place = null;
  }
}
