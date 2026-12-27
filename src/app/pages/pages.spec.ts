import { newDoc } from '../core/doc';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { App } from '../app';
import { MemoryStorage } from '../core/storage';
import { Store } from '../core/store';
import { at, emptyRoom, item, shelf } from '../testing';
import { FrontPage } from './front';
import { FurnitureFormPage } from './furniture-form';
import { ItemFormPage } from './item-form';
import { ItemsPage } from './items';
import { PlanPage } from './plan';
import { SearchPage } from './search';
import { SettingsPage, backupLabel } from './settings';

let store: Store;
let navigate: ReturnType<typeof vi.fn>;

async function setup(doc = emptyRoom([
  item(1, { name: 'Adornos', tags: ['Navidad'], contents: [{ name: 'Bolas', qty: 20, outSince: '' }], place: at(0, 0, 1) }),
  item(2, { name: 'Ropa verano', color: 'blue', place: at(0, 0, 2) }),
  item(3, { name: 'Libros' }),
])) {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideServiceWorker('x.js', { enabled: false })] });
  store = TestBed.inject(Store);
  const storage = new MemoryStorage();
  storage.saved = doc;
  store.useStorage(storage);
  await store.load();
  navigate = vi.fn().mockResolvedValue(true);
  TestBed.inject(Router).navigate = navigate as never;
}

async function render<T>(type: new () => T, inputs: Record<string, unknown> = {}): Promise<ComponentFixture<T>> {
  const fixture = TestBed.createComponent(type);
  for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
  await fixture.whenStable();
  return fixture;
}

const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
const text = (f: ComponentFixture<unknown>) => el(f).textContent ?? '';

async function click(f: ComponentFixture<unknown>, label: string): Promise<void> {
  const button = [...el(f).querySelectorAll<HTMLElement>('button, a')].find(
    (b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label,
  );
  if (!button) throw new Error('No hay botón ' + label);
  button.click();
  await settle(f);
}

/** Espera a que termine la cola de guardado y se repinte. */
async function settle(f: ComponentFixture<unknown>): Promise<void> {
  await new Promise((r) => setTimeout(r));
  await f.whenStable();
}

function type(f: ComponentFixture<unknown>, selector: string, value: string): void {
  const input = el(f).querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

const byNumber = (n: number) => store.doc()!.items.find((i) => i.number === n)!;

describe('App', () => {
  it('muestra las cuatro pestañas y permite deshacer', async () => {
    await setup();
    const f = await render(App);
    expect(el(f).querySelectorAll('nav a').length).toBe(4);
    await store.change((d) => (d.items = []), 'Borrado');
    await settle(f);
    await click(f, 'Deshacer');
    expect(store.doc()!.items.length).toBe(3);
    store.notify('Ups', true);
    await settle(f);
    await click(f, 'Cerrar');
    expect(store.toast()).toBeNull();
  });
});

describe('Plano', () => {
  let f: ComponentFixture<PlanPage>;

  /** En pruebas no hay geometría de pantalla: las coordenadas del puntero son centímetros. */
  async function plan(doc?: ReturnType<typeof emptyRoom>): Promise<void> {
    await setup(doc);
    f = TestBed.createComponent(PlanPage);
    (f.componentInstance as unknown as { toPlan: (x: number, y: number) => object }).toPlan = (x, y) => ({ x, y });
    await f.whenStable();
  }

  function pointer(kind: string, x: number, y: number, target = 'svg'): void {
    const node = target === 'svg' ? el(f).querySelector('svg.plan')! : el(f).querySelector(`[data-id="${target}"] rect`)!;
    const event = new MouseEvent(kind, { clientX: x, clientY: y, bubbles: true });
    node.dispatchEvent(event);
  }

  async function tap(x: number, y: number, target = 'svg'): Promise<void> {
    pointer('pointerdown', x, y, target);
    pointer('pointerup', x, y, target);
    await settle(f);
  }

  it('selecciona el de arriba, deja elegir el de debajo y avisa de lo que estorba', async () => {
    await plan();
    await tap(10, 10, 'i2');
    expect(text(f)).toContain('Altura de la base: 30 cm');
    await click(f, '#1');
    expect(text(f)).toContain('Para sacarlo, mueve antes: #2');
    await tap(200, 190);
    expect(store.selected()).toBeNull();
  });

  it('arrastra un bulto y lo ajusta a la rejilla', async () => {
    await plan();
    pointer('pointerdown', 10, 10, 'i2');
    pointer('pointermove', 12, 10);
    pointer('pointermove', 112, 93);
    await settle(f);
    pointer('pointerup', 112, 93);
    await settle(f);
    expect(byNumber(2).place).toMatchObject({ x: 100, y: 85 });
    expect(store.solids().get('i2')!.z).toBe(0);
  });

  it('cancela un arrastre sin guardar', async () => {
    await plan();
    pointer('pointerdown', 10, 10, 'i2');
    pointer('pointermove', 90, 90);
    pointer('pointercancel', 90, 90);
    await settle(f);
    expect(byNumber(2).place).toMatchObject({ x: 0, y: 0 });
  });

  it('coloca tocando el destino, gira, mueve y quita', async () => {
    await plan();
    await click(f, '#3 Libros');
    expect(text(f)).toContain('Toca el plano para colocar el bulto 3');
    await tap(125, 100);
    expect(byNumber(3).place).toMatchObject({ x: 105, y: 85 });
    await click(f, 'Girar');
    expect(byNumber(3).place!.rotated).toBe(true);
    await click(f, 'Mover');
    await tap(10, 10);
    expect(store.solids().get('i3')!.z).toBe(60);
    await click(f, 'Quitar del plano');
    expect(byNumber(3).place).toBeNull();
    await click(f, '#3 Libros');
    await click(f, 'Cancelar');
    expect(store.placing()).toBeNull();
  });

  it('ilumina lo buscado y atenúa el resto', async () => {
    await plan();
    type(f, 'input[type=search]', 'adornos navidad');
    await settle(f);
    expect(el(f).querySelectorAll('.outline.found').length).toBe(1);
    expect(el(f).querySelector('[data-id="i2"]')!.classList).toContain('dim');
    // El encontrado, aunque esté debajo, se pinta por encima.
    expect([...el(f).querySelectorAll('g.box')].at(-1)!.getAttribute('data-id')).toBe('i1');
    await click(f, 'Quitar');
    expect(el(f).querySelectorAll('.outline').length).toBe(0);
  });

  it('marca y sigue mostrando lo que queda fuera al reducir medidas', async () => {
    const doc = emptyRoom([item(1, { place: at(400, 0, 1) })]);
    doc.furniture = [shelf(0, 300)];
    await plan(doc);
    expect(el(f).querySelector('svg.plan')!.getAttribute('viewBox')).toBe('-10 -10 460 360');
    expect(el(f).querySelectorAll('g.bad').length).toBe(2);
  });

  it('mueve y gira muebles', async () => {
    const doc = emptyRoom();
    doc.furniture = [shelf()];
    doc.room.door = { ...newDoc().room.door, wall: 'east', offset: 10, width: 80 };
    await plan(doc);
    pointer('pointerdown', 10, 10, 'f');
    pointer('pointermove', 60, 60);
    await settle(f);
    pointer('pointerup', 60, 60);
    await settle(f);
    expect(store.doc()!.furniture[0]).toMatchObject({ x: 50, y: 50 });
    await click(f, 'Girar');
    expect(store.doc()!.furniture[0].rotated).toBe(true);
    el(f).querySelector('g.furniture')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  });
});

describe('Bultos', () => {
  it('filtra por estado y etiqueta', async () => {
    await setup();
    const f = await render(ItemsPage);
    await click(f, 'Sin colocar');
    expect(el(f).querySelectorAll('.entry').length).toBe(1);
    await click(f, 'Todos');
    await click(f, 'Navidad');
    expect(el(f).querySelectorAll('.entry').length).toBe(1);
    await click(f, 'Colocados');
    await click(f, 'Navidad');
    expect(el(f).querySelectorAll('.entry').length).toBe(2);
  });
});

describe('Ficha', () => {
  it('crea un bulto con etiquetas y contenido', async () => {
    await setup();
    const f = await render(ItemFormPage, { id: 'nuevo' });
    type(f, 'input[formControlName=name]', 'Camping');
    await click(f, 'Grande');
    await click(f, 'Rojo');
    await click(f, 'Navidad');
    type(f, 'input[aria-label="Nueva etiqueta"]', 'Verano');
    await click(f, 'Añadir');
    await click(f, 'Quitar la etiqueta Navidad');
    el(f).querySelector<HTMLInputElement>('input[aria-label="Qué hay dentro"]')!.value = 'Tienda';
    el(f).querySelectorAll<HTMLElement>('.add button')[1].click();
    await settle(f);
    await click(f, 'Uno más de Tienda');
    await click(f, 'Guardar');
    expect(byNumber(4)).toMatchObject({ name: 'Camping', color: 'red', tags: ['Verano'], contents: [{ name: 'Tienda', qty: 2, outSince: '' }], size: { w: 60, d: 45, h: 45 } });
    expect(navigate).toHaveBeenCalledWith(['/bultos']);
  });

  it('no admite números repetidos ni medidas vacías', async () => {
    await setup();
    const f = await render(ItemFormPage, { id: 'nuevo' });
    type(f, 'input[formControlName=number]', '1');
    await click(f, 'Guardar');
    expect(text(f)).toContain('Ese número ya lo tiene otro bulto');
    type(f, 'input[formControlName=w]', '');
    await click(f, 'Guardar');
    expect(text(f)).toContain('Revisa el número y las medidas');
  });

  it('guarda y deja lista la siguiente, o manda al plano', async () => {
    await setup();
    const f = await render(ItemFormPage, { id: 'nuevo' });
    await click(f, 'Guardar y crear otro');
    expect(el(f).querySelector<HTMLInputElement>('input[formControlName=number]')!.value).toBe('5');
    await click(f, 'Colocar en el plano');
    expect(store.placing()).toBe(byNumber(5).id);
    expect(navigate).toHaveBeenCalledWith(['/plano']);
  });

  it('edita conservando el sitio y elimina', async () => {
    await setup();
    const f = await render(ItemFormPage, { id: 'i1' });
    await click(f, 'Quitar Bolas');
    await click(f, 'Guardar');
    expect(byNumber(1).contents).toEqual([]);
    expect(byNumber(1).place).not.toBeNull();
    await click(f, 'Eliminar');
    expect(store.doc()!.items.length).toBe(2);
  });

  it('avisa si no existe', async () => {
    await setup();
    expect(text(await render(ItemFormPage, { id: 'zz' }))).toContain('ya no existe');
  });
});

describe('Mueble', () => {
  it('cambia medidas y elimina', async () => {
    const doc = emptyRoom();
    doc.furniture = [shelf()];
    await setup(doc);
    const f = await render(FurnitureFormPage, { id: 'f' });
    type(f, 'input[formControlName=w]', '120');
    await click(f, 'Guardar');
    expect(store.doc()!.furniture[0].size.w).toBe(120);
    type(f, 'input[formControlName=w]', '');
    await click(f, 'Guardar');
    expect(text(f)).toContain('Revisa las medidas');
    await click(f, 'Eliminar');
    expect(store.doc()!.furniture).toEqual([]);
    expect(text(await render(FurnitureFormPage, { id: 'zz' }))).toContain('ya no existe');
  });
});

describe('Buscar', () => {
  it('encuentra, dice qué hay encima y lleva al plano', async () => {
    await setup();
    const f = await render(SearchPage);
    type(f, 'input', 'bolas');
    await settle(f);
    expect(text(f)).toContain('Encima tiene: #2');
    await click(f, 'Ver en el plano');
    expect(store.selected()).toBe('i1');
    type(f, 'input', 'libros');
    await settle(f);
    expect(text(f)).toContain('Sin colocar');
    type(f, 'input', 'piano');
    await settle(f);
    expect(text(f)).toContain('No hay ningún bulto');
  });
});

describe('Ajustes', () => {
  it('guarda medidas, añade muebles y cambia el tema', async () => {
    await setup();
    const f = await render(SettingsPage);
    type(f, 'input[formControlName=w]', '310');
    await click(f, 'Guardar medidas');
    expect(store.doc()!.room.w).toBe(310);
    type(f, 'input[formControlName=w]', '1');
    await click(f, 'Guardar medidas');
    expect(text(f)).toContain('Las medidas van de 50 a 2000 cm');
    await click(f, 'Añadir pilar o hueco ocupado');
    expect(store.doc()!.furniture[0].kind).toBe('obstacle');
    await click(f, 'Oscuro');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    await click(f, 'Sistema');
  });

  it('restaura una copia elegida y las automáticas', async () => {
    await setup();
    const { buildBackup } = await import('../core/backup');
    const bytes = await buildBackup(emptyRoom([item(9)]), '0.1.0');
    const f = await render(SettingsPage);
    const page = f.componentInstance as unknown as { pick: () => Promise<File | null> };
    page.pick = () => Promise.resolve(new File([bytes as BlobPart], 'c.zip'));
    await click(f, 'Restaurar');
    await new Promise((r) => setTimeout(r, 50));
    await settle(f);
    await click(f, 'Sustituir mis datos');
    await settle(f);
    expect(store.doc()!.items.map((i) => i.number)).toEqual([9]);
    window.confirm = () => true;
    el(f).querySelector<HTMLElement>('button.entry')!.click();
    await new Promise((r) => setTimeout(r, 50));
    expect(store.doc()!.items.length).toBe(3);
  });

  it('nombra las copias automáticas', () => {
    expect(backupLabel('20261227101500-antes-de-restaurar')).toBe('27/12/2026 10:15 UTC (antes de restaurar)');
    expect(backupLabel('rara')).toBe('rara');
  });
});

describe('Frente de un mueble', () => {
  let f: ComponentFixture<FrontPage>;

  /** La estantería mide 180 de alto: la balda 1 va de y=135 a 180 y la 2 de y=90 a 135. */
  async function front(): Promise<void> {
    const doc = emptyRoom([item(1, { name: 'Adornos', place: at(0, 0, 1, false, 'l1') }), item(2, { place: at(0, 0, 2, false, 'l1') }), item(3, { name: 'Libros' })]);
    doc.furniture = [shelf()];
    await setup(doc);
    f = TestBed.createComponent(FrontPage);
    f.componentRef.setInput('id', 'f');
    (f.componentInstance as unknown as { toFront: (x: number, y: number) => object }).toFront = (x, y) => ({ x, y });
    await f.whenStable();
  }

  async function pointer(kind: string, x: number, y: number, target = ''): Promise<void> {
    const node = el(f).querySelector(target ? `[data-id="${target}"] rect` : 'svg.front')!;
    node.dispatchEvent(new MouseEvent(kind, { clientX: x, clientY: y, bubbles: true }));
    await settle(f);
  }

  it('selecciona, avisa de lo de encima y arrastra a otra balda', async () => {
    await front();
    await pointer('pointerdown', 10, 160, 'i1');
    await pointer('pointerup', 10, 160, 'i1');
    expect(text(f)).toContain('Para sacarlo, mueve antes: #2');
    await pointer('pointerdown', 10, 160, 'i1');
    await pointer('pointermove', 60, 110);
    await pointer('pointerup', 60, 110);
    expect(byNumber(1).place).toMatchObject({ level: 'l2', x: 50 });
    await click(f, 'Girar');
    expect(byNumber(1).place!.rotated).toBe(true);
    await click(f, 'Sacar del mueble');
    expect(byNumber(1).place).toBeNull();
  });

  it('soltar fuera de las baldas no mueve nada y tocar el vacío deselecciona', async () => {
    await front();
    await pointer('pointerdown', 10, 140, 'i2');
    await pointer('pointermove', 10, 10);
    await pointer('pointerup', 10, 10);
    expect(byNumber(2).place).toMatchObject({ level: 'l1' });
    await pointer('pointerdown', 10, 10, 'i2');
    await pointer('pointermove', 90, 90);
    await pointer('pointercancel', 90, 90);
    await pointer('pointerdown', 60, 20);
    expect(store.selected()).toBeNull();
  });

  it('coloca tocando una balda, debajo elegible y con búsqueda', async () => {
    await front();
    await click(f, '#3 Libros');
    await pointer('pointerdown', 10, 10);
    expect(store.placing()).toBe('i3');
    await pointer('pointerdown', 70, 100);
    expect(byNumber(3).place).toMatchObject({ level: 'l2', x: 50 });
    await click(f, 'Mover');
    el(f).querySelector('[data-level="l1"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await settle(f);
    expect(store.solids().get('i3')!.z).toBe(60);
    await click(f, '#1');
    expect(text(f)).toContain('balda 1');
    store.query.set('adornos');
    await settle(f);
    expect(el(f).querySelectorAll('.outline.found').length).toBe(1);
    await click(f, 'Quitar');
  });

  it('avisa si el mueble no existe', async () => {
    await setup();
    expect(text(await render(FrontPage, { id: 'zz' }))).toContain('ya no existe');
  });
});

describe('Baldas, alzados y fotos', () => {
  it('edita las baldas y deja sin colocar lo de las quitadas', async () => {
    const doc = emptyRoom([item(1, { place: at(0, 0, 1, false, 'l2') })]);
    doc.furniture = [shelf()];
    await setup(doc);
    const f = await render(FurnitureFormPage, { id: 'f' });
    await click(f, 'Añadir hueco');
    await click(f, 'Guardar');
    expect(text(f)).toContain('mayor que el mueble');
    type(f, 'input[formControlName=w]', '130');
    type(f, 'input[aria-label="Alto de la balda 1 del hueco 1"]', '2');
    await click(f, 'Guardar');
    expect(text(f)).toContain('Revisa las medidas');
    type(f, 'input[aria-label="Alto de la balda 1 del hueco 1"]', '40');
    await click(f, 'Quitar la balda 2 del hueco 1');
    await click(f, 'Añadir balda');
    await click(f, 'Guardar');
    const saved = store.doc()!.furniture[0];
    expect(saved.sections.map((s) => s.levels.map((l) => l.h))).toEqual([[40, 30], [50]]);
    expect(byNumber(1).place).toBeNull();
    await click(f, 'Quitar hueco');
  });

  it('el plano cuenta lo guardado, ilumina el mueble y cambia a alzado', async () => {
    const doc = emptyRoom([item(1, { name: 'Adornos', place: at(0, 0, 1, false, 'l1') }), item(2, { place: at(150, 100, 2) })]);
    doc.furniture = [shelf()];
    await setup(doc);
    const f = await render(PlanPage);
    expect(text(f)).toContain('Estantería · 1');
    store.query.set('adornos');
    await settle(f);
    expect(el(f).querySelectorAll('.outline.found').length).toBe(1);
    await click(f, 'Alzado de la pared de Abajo');
    expect(el(f).querySelectorAll('app-elevation g').length).toBe(2);
    el(f).querySelector('app-elevation g.box')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle(f);
    expect(store.selected()).toBe('i2');
    await click(f, 'Planta');
    expect(el(f).querySelector('svg.plan')).not.toBeNull();
  });

  it('buscar algo guardado lleva al mueble', async () => {
    const doc = emptyRoom([item(1, { name: 'Adornos', place: at(0, 0, 1, false, 'l1') })]);
    doc.furniture = [shelf()];
    await setup(doc);
    store.query.set('adornos');
    const f = await render(SearchPage);
    expect(text(f)).toContain('Estantería, balda 1');
    await click(f, 'Ver en el plano');
    expect(navigate).toHaveBeenCalledWith(['/mueble', 'f']);
  });

  it('añade, muestra y quita fotos, y borra las que nadie usa', async () => {
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => undefined;
    await setup();
    const blob = new Blob(['x']);
    store.resize = () => Promise.resolve({ full: blob, thumb: blob });
    const f = await render(ItemFormPage, { id: 'i1' });
    (f.componentInstance as unknown as { pick: () => Promise<Blob | null> }).pick = () => Promise.resolve(blob);
    await click(f, 'Añadir foto');
    await settle(f);
    await click(f, 'Guardar');
    const id = byNumber(1).photos[0];
    expect(await store.photo(id)).not.toBeNull();
    await settle(f);
    await click(f, 'Ampliar Foto 1');
    await settle(f);
    await click(f, 'Cerrar foto');
    await click(f, 'Quitar la foto 1');
    store.resize = () => Promise.reject(new Error('La foto debe ser JPG o PNG'));
    await click(f, 'Añadir foto');
    expect(store.toast()?.text).toContain('JPG');
  });
});
