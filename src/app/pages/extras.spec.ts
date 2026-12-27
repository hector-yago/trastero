import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { App } from '../app';
import { qrText } from '../core/qr';
import { MemoryStorage } from '../core/storage';
import { Store } from '../core/store';
import { at, emptyRoom, item, shelf } from '../testing';
import { FitPage } from './fit';
import { ItemFormPage } from './item-form';
import { ItemsPage } from './items';
import { LabelsPage } from './labels';
import { OutPage } from './out';
import { ScanPage } from './scan';
import { SettingsPage } from './settings';
import { View3dPage } from './view3d';

let store: Store;
let navigate: ReturnType<typeof vi.fn>;

async function setup(doc = emptyRoom([
  item(1, { name: 'Adornos', tags: ['Navidad'], contents: [{ name: 'Bolas', qty: 20, outSince: '' }], place: at(0, 0, 1) }),
  item(2, { name: 'Camping', outSince: '2026-08-01' }),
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

async function settle(f: ComponentFixture<unknown>): Promise<void> {
  await new Promise((r) => setTimeout(r));
  await f.whenStable();
}

async function click(f: ComponentFixture<unknown>, label: string): Promise<void> {
  const button = [...el(f).querySelectorAll<HTMLElement>('button, a')].find(
    (b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label,
  );
  if (!button) throw new Error('No hay botón ' + label);
  button.click();
  await settle(f);
}

const byNumber = (n: number) => store.doc()!.items.find((i) => i.number === n)!;

describe('Fuera', () => {
  it('se marca desde la ficha y se devuelve desde la lista', async () => {
    await setup();
    const form = await render(ItemFormPage, { id: 'i1' });
    await click(form, 'Marcar fuera: Bolas');
    await click(form, 'Sacar el bulto entero');
    await click(form, 'Guardar');
    expect(byNumber(1).outSince).not.toBe('');
    expect(byNumber(1).contents[0].outSince).not.toBe('');

    const list = await render(OutPage);
    expect(el(list).querySelectorAll('li.card').length).toBe(3);
    await click(list, 'Devuelto');
    expect(byNumber(2).outSince).toBe('');

    const again = await render(ItemFormPage, { id: 'i1' });
    const seq = byNumber(1).place!.seq;
    await click(again, 'Ha vuelto');
    await click(again, 'Marcar como devuelto: Bolas');
    await click(again, 'Guardar');
    expect(byNumber(1).outSince).toBe('');
    expect(byNumber(1).place!.seq).toBeGreaterThan(seq);
  });

  it('se filtra en la lista de bultos', async () => {
    await setup();
    const f = await render(ItemsPage);
    await click(f, 'Fuera');
    expect(el(f).querySelectorAll('.entry').length).toBe(1);
    expect(text(f)).toContain('Cosas fuera (1)');
    await click(f, 'Sin colocar');
    expect(el(f).querySelectorAll('.entry').length).toBe(0);
  });
});

describe('Temporadas', () => {
  it('se definen en Ajustes y la app avisa', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 27));
    await setup();
    const f = await render(SettingsPage);
    await click(f, 'Guardar temporada');
    expect(store.doc()!.seasons).toEqual([]);
    el(f).querySelector<HTMLInputElement>('input[list=tags]')!.value = 'Navidad';
    await click(f, 'Guardar temporada');
    expect(store.doc()!.seasons).toEqual([{ tag: 'Navidad', from: 12, to: 1 }]);

    const app = await render(App);
    expect(text(app)).toContain('Temporada de «Navidad»: #1.');
    await click(app, 'Ver');
    expect(store.query()).toBe('Navidad');
    expect(navigate).toHaveBeenCalledWith(['/buscar']);
    expect(text(app)).not.toContain('Temporada de');

    await click(f, 'Quitar la temporada Navidad');
    expect(store.doc()!.seasons).toEqual([]);
    vi.useRealTimers();
  });
});

describe('¿Dónde cabe?', () => {
  it('propone huecos para unas medidas y coloca un bulto', async () => {
    const doc = emptyRoom([item(1, { name: 'Libros' })]);
    doc.furniture = [shelf()];
    await setup(doc);
    const f = await render(FitPage);
    await click(f, 'Buscar huecos');
    expect(el(f).querySelectorAll('li.card').length).toBeGreaterThan(0);
    const select = el(f).querySelector('select')!;
    select.value = 'i1';
    select.dispatchEvent(new Event('change'));
    await settle(f);
    await click(f, 'Buscar huecos');
    await click(f, 'Colocar aquí');
    expect(byNumber(1).place).not.toBeNull();
    expect(navigate).toHaveBeenCalled();
  });

  it('dice cuando no cabe', async () => {
    await setup();
    const f = await render(FitPage);
    for (const input of el(f).querySelectorAll('input')) input.value = '1999';
    await click(f, 'Buscar huecos');
    expect(text(f)).toContain('No encuentro ningún hueco');
  });
});

describe('Etiquetas QR', () => {
  it('genera una por bulto y deja elegir cuáles', async () => {
    await setup();
    const f = await render(LabelsPage);
    expect(el(f).querySelectorAll('.sheet svg path').length).toBe(2);
    window.print = vi.fn();
    await click(f, 'Imprimir');
    expect(window.print).toHaveBeenCalled();
    el(f).querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    await settle(f);
    expect(el(f).querySelectorAll('li.no-print').length).toBe(1);
    await click(f, 'Ninguno');
    expect(el(f).querySelectorAll('li.no-print').length).toBe(2);
    await click(f, 'Todos');
    // Sin lienzo en las pruebas: compartir avisa del fallo en vez de romper.
    HTMLCanvasElement.prototype.getContext = () => null;
    await click(f, 'Guardar como imagen');
    expect(store.toast()?.error).toBe(true);
  });
});

describe('Escanear', () => {
  type Fake = { camera: () => Promise<unknown>; pick: () => Promise<Blob | null>; frame: () => string | null; photo: () => Promise<string | null> };

  it('abre el bulto desde una foto y rechaza códigos ajenos', async () => {
    await setup();
    const f = await render(ScanPage);
    const page = f.componentInstance as unknown as Fake;
    page.pick = () => Promise.resolve(new Blob(['x']));
    page.photo = () => Promise.resolve(null);
    await click(f, 'Leer desde una foto');
    expect(text(f)).toContain('No encuentro ningún código');
    page.photo = () => Promise.resolve('otra cosa');
    await click(f, 'Leer desde una foto');
    expect(text(f)).toContain('no es de Trastero');
    page.photo = () => Promise.reject(new Error('mala'));
    await click(f, 'Leer desde una foto');
    expect(text(f)).toContain('No encuentro ningún código');
    page.photo = () => Promise.resolve(qrText('i1'));
    await click(f, 'Leer desde una foto');
    expect(navigate).toHaveBeenCalledWith(['/bulto', 'i1']);
  });

  it('lee con la cámara y la apaga', async () => {
    await setup();
    const f = await render(ScanPage);
    const page = f.componentInstance as unknown as Fake;
    const stop = vi.fn();
    const video = el(f).querySelector('video')!;
    video.play = () => Promise.resolve();
    Object.defineProperty(video, 'srcObject', { set: () => undefined, configurable: true });
    page.camera = () => Promise.resolve({ getTracks: () => [{ stop }] });
    page.frame = () => null;
    await click(f, 'Abrir la cámara');
    await click(f, 'Parar la cámara');
    expect(stop).toHaveBeenCalledTimes(1);
    page.frame = () => qrText('i2');
    await click(f, 'Abrir la cámara');
    await new Promise((r) => setTimeout(r, 300));
    expect(navigate).toHaveBeenCalledWith(['/bulto', 'i2']);
    expect(stop).toHaveBeenCalledTimes(2);
    page.camera = () => Promise.reject(new Error('denegada'));
    await click(f, 'Abrir la cámara');
    expect(text(f)).toContain('No se puede usar la cámara');
  });
});

describe('Vista 3D', () => {
  type Fake = { create: () => Promise<unknown> };

  async function open(create: () => Promise<unknown>) {
    const f = TestBed.createComponent(View3dPage);
    (f.componentInstance as unknown as Fake).create = create;
    await settle(f);
    return f;
  }

  const fake = () => ({ update: vi.fn(), pick: vi.fn().mockReturnValue('i1'), dispose: vi.fn(), walk: vi.fn() });

  it('enciende lo buscado, dice qué se toca y libera al salir', async () => {
    await setup();
    const view = fake();
    const f = await open(() => Promise.resolve(view));
    store.query.set('adornos');
    await settle(f);
    const boxes = view.update.mock.lastCall![1] as { id: string; dim: boolean; found: boolean }[];
    expect(boxes.find((b) => b.id === 'i1')).toMatchObject({ found: true, dim: false });
    const canvas = el(f).querySelector('canvas')!;
    const pointer = (kind: string, x: number) => canvas.dispatchEvent(new MouseEvent(kind, { clientX: x, clientY: 0 }));
    pointer('pointerdown', 0);
    pointer('pointerup', 80);
    expect(view.pick).not.toHaveBeenCalled();
    pointer('pointerdown', 10);
    pointer('pointerup', 10);
    await settle(f);
    expect(text(f)).toContain('#1 Adornos');
    f.destroy();
    expect(view.dispose).toHaveBeenCalled();
  });

  it('avisa si no hay WebGL', async () => {
    await setup();
    const f = await open(() => Promise.reject(new Error('sin WebGL')));
    expect(text(f)).toContain('no puede mostrar la vista 3D');
  });
});

describe('Vista 3D · editar', () => {
  type Fake = { create: () => Promise<unknown> };
  const view = () => ({
    update: vi.fn(), dispose: vi.fn(), orbit: vi.fn(), walk: vi.fn(),
    pick: vi.fn().mockReturnValue('i1'),
    grab: vi.fn().mockReturnValue('i1'),
    plane: vi.fn((x: number, y: number) => ({ x, y })),
    surface: vi.fn((x: number, y: number) => ({ kind: 'floor', id: '', x, y, z: 0 })),
  });

  async function open(v: unknown) {
    const f = TestBed.createComponent(View3dPage);
    (f.componentInstance as unknown as Fake).create = () => Promise.resolve(v);
    await settle(f);
    return f;
  }

  async function pointer(f: ComponentFixture<unknown>, kind: string, x: number, y: number) {
    el(f).querySelector('canvas')!.dispatchEvent(new MouseEvent(kind, { clientX: x, clientY: y }));
    await settle(f);
  }

  it('arrastra una caja y un mueble, y en modo «Ver» no mueve nada', async () => {
    const doc = emptyRoom([item(1, { place: at(0, 0, 1) })]);
    doc.furniture = [shelf(100, 0)];
    await setup(doc);
    const v = view();
    const f = await open(v);
    await pointer(f, 'pointerdown', 10, 10);
    await pointer(f, 'pointermove', 90, 90);
    await pointer(f, 'pointerup', 90, 90);
    expect(byNumber(1).place).toMatchObject({ x: 0, y: 0 });

    await click(f, 'Editar');
    await pointer(f, 'pointerdown', 20, 15);
    await pointer(f, 'pointermove', 22, 15);
    await pointer(f, 'pointermove', 120, 115);
    await pointer(f, 'pointerup', 120, 115);
    expect(byNumber(1).place).toMatchObject({ x: 100, y: 100 });
    expect(v.orbit.mock.calls).toEqual([[false], [true]]);

    v.grab.mockReturnValue('f');
    await pointer(f, 'pointerdown', 100, 0);
    await pointer(f, 'pointermove', 140, 0);
    await pointer(f, 'pointerup', 140, 0);
    expect(store.doc()!.furniture[0].x).toBe(140);
    await click(f, 'Girar');
    expect(store.doc()!.furniture[0].rotated).toBe(true);

    await pointer(f, 'pointerdown', 0, 0);
    await pointer(f, 'pointermove', 50, 50);
    await pointer(f, 'pointercancel', 50, 50);
    expect(store.doc()!.furniture[0].x).toBe(140);
  });

  it('coloca, gira, quita, elimina y añade cajas', async () => {
    await setup(emptyRoom([item(1, { name: 'Libros' })]));
    const v = view();
    v.grab.mockReturnValue(null as never);
    const f = await open(v);
    await click(f, 'Editar');
    await click(f, '#1 Libros');
    await pointer(f, 'pointerdown', 100, 100);
    await pointer(f, 'pointerup', 100, 100);
    expect(byNumber(1).place).not.toBeNull();
    await click(f, 'Girar');
    expect(byNumber(1).place!.rotated).toBe(true);
    await click(f, 'Quitar del plano');
    expect(byNumber(1).place).toBeNull();
    v.grab.mockReturnValue('i1');
    await pointer(f, 'pointerdown', 1, 1);
    v.grab.mockReturnValue(null as never);
    await click(f, 'Añadir caja');
    expect(navigate).toHaveBeenCalledWith(['/bulto', 'nuevo'], { queryParams: { volver: '3d' } });
    store.selected.set('i1');
    await settle(f);
    await click(f, 'Eliminar');
    expect(store.doc()!.items).toEqual([]);
    await click(f, 'Ver');
    expect(el(f).querySelector('.chips')).toBeNull();
  });

  it('al crear una caja desde 3D, «Colocar en el plano» vuelve allí', async () => {
    await setup();
    const form = await render(ItemFormPage, { id: 'nuevo', volver: '3d' });
    await click(form, 'Colocar en el plano');
    expect(navigate).toHaveBeenCalledWith(['/3d']);
    expect(store.placing()).not.toBeNull();
  });
});
