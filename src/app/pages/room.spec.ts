import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { MemoryStorage } from '../core/storage';
import { Store } from '../core/store';
import { at, emptyRoom, item } from '../testing';
import { ItemFormPage } from './item-form';
import { PlanPage } from './plan';
import { View3dPage } from './view3d';

let store: Store;

async function setup(doc = emptyRoom()) {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideServiceWorker('x.js', { enabled: false })] });
  store = TestBed.inject(Store);
  const storage = new MemoryStorage();
  storage.saved = doc;
  store.useStorage(storage);
  await store.load();
  TestBed.inject(Router).navigate = vi.fn().mockResolvedValue(true) as never;
}

const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;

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

async function change(f: ComponentFixture<unknown>, selector: string, value: string): Promise<void> {
  const input = el(f).querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('change'));
  await settle(f);
}

describe('Plano · puerta, muebles y puntos', () => {
  let f: ComponentFixture<PlanPage>;

  async function plan() {
    f = TestBed.createComponent(PlanPage);
    // jsdom no calcula pantallas: un centímetro por píxel.
    (f.componentInstance as unknown as { toPlan: (x: number, y: number) => unknown }).toPlan = (x, y) => ({ x, y });
    await settle(f);
  }

  async function drag(selector: string, x: number, y: number) {
    const fire = (type: string, px: number, py: number, target: string) =>
      el(f).querySelector(target)!.dispatchEvent(new MouseEvent(type, { clientX: px, clientY: py, bubbles: true }));
    fire('pointerdown', 0, 0, selector);
    fire('pointermove', x, y, 'svg.plan');
    await settle(f);
    fire('pointerup', x, y, 'svg.plan');
    await settle(f);
  }

  it('empieza vacío y añade muebles, vigas y puntos', async () => {
    await setup();
    await plan();
    for (const name of ['Estantería', 'Viga o techo bajo', 'Enchufe']) await click(f, name);
    expect(store.doc()!.furniture.map((x) => x.kind)).toEqual(['shelf', 'beam']);
    expect(el(f).querySelectorAll('g.beam, rect.over').length).toBe(2);

    await change(f, '[data-testid=selected] input', '110');
    expect(store.doc()!.fixtures[0].z).toBe(110);
    await change(f, '[data-testid=selected] input', '');
    expect(store.doc()!.fixtures[0].z).toBe(110);
    const id = store.doc()!.fixtures[0].id;
    await drag(`[data-id="${id}"] .hit`, 240, 0);
    expect(store.doc()!.fixtures[0]).toMatchObject({ x: 250, y: 100 });
    await click(f, 'Quitar');
    expect(store.doc()!.fixtures).toEqual([]);
    await click(f, 'Luz');
    expect(store.doc()!.fixtures[0].kind).toBe('light');
  });

  it('edita y arrastra la puerta, y avisa si algo no la deja abrir', async () => {
    await setup(emptyRoom([item(1, { place: at(100, 150, 1) })]));
    await plan();
    await click(f, 'Puerta');
    await click(f, 'Abre hacia dentro');
    await click(f, 'Bisagras a la derecha');
    expect(store.doc()!.room.door).toMatchObject({ opens: 'in', hinge: 'right' });
    expect(el(f).textContent).toContain('no deja abrir la puerta');
    await change(f, '[data-testid=selected] select', 'north');
    await change(f, '[data-testid=selected] input', '20');
    expect(store.doc()!.room.door).toMatchObject({ wall: 'north', offset: 20 });
    expect(el(f).textContent).not.toContain('no deja abrir la puerta');
    // Se arrastra desde el centro del hueco (60, 0) hasta la pared izquierda.
    await drag('.door .hit', -58, 100);
    expect(store.doc()!.room.door).toMatchObject({ wall: 'west', offset: 60 });
  });
});

describe('Ficha · forma redonda', () => {
  it('guarda un cilindro con su diámetro', async () => {
    await setup();
    const f = TestBed.createComponent(ItemFormPage);
    f.componentRef.setInput('id', 'nuevo');
    await settle(f);
    await click(f, 'Redonda');
    expect(el(f).textContent).toContain('Diámetro');
    await click(f, 'Guardar');
    expect(store.doc()!.items[0]).toMatchObject({ shape: 'round', size: { w: 50, d: 50, h: 35 } });
  });
});

describe('Vista 3D · caminar', () => {
  it('entra por la puerta, anda con teclado y botones, mira arrastrando y sale', async () => {
    await setup(emptyRoom([item(1, { place: at(0, 0, 1) })]));
    const view = {
      update: vi.fn(), dispose: vi.fn(), orbit: vi.fn(), walk: vi.fn(), pick: vi.fn().mockReturnValue('i1'),
    };
    const f = TestBed.createComponent(View3dPage);
    const page = f.componentInstance as unknown as { create: () => Promise<unknown>; step: (s: number) => void };
    page.create = () => Promise.resolve(view);
    await settle(f);
    const pose = () => view.walk.mock.lastCall![0];
    const key = (type: string, code: string, target: EventTarget = window) => target.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
    const pointer = async (type: string, x: number, y: number) => {
      el(f).querySelector('canvas')!.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y }));
      await settle(f);
    };

    await click(f, 'Caminar');
    expect(pose()).toMatchObject({ x: 125, y: 184 });
    expect(view.walk.mock.lastCall![1]).toBe(165);

    key('keydown', 'KeyW');
    page.step(0.5);
    key('keyup', 'KeyW');
    await settle(f);
    expect(pose().y).toBeCloseTo(134);

    // Escribir en el buscador no mueve.
    key('keydown', 'KeyS', el(f).querySelector('input')!);
    page.step(0.5);
    await settle(f);
    expect(pose().y).toBeCloseTo(134);

    const button = el(f).querySelector('[aria-label="Retroceder"]')!;
    button.dispatchEvent(new Event('pointerdown'));
    page.step(0.2);
    button.dispatchEvent(new Event('pointerup'));
    await settle(f);
    expect(pose().y).toBeCloseTo(154);

    const yaw = pose().yaw;
    await pointer('pointerdown', 100, 100);
    await pointer('pointermove', 200, 100);
    await pointer('pointerup', 200, 100);
    expect(pose().yaw).toBeCloseTo(yaw + 0.6);
    await pointer('pointerdown', 50, 50);
    await pointer('pointerup', 50, 50);
    expect(el(f).textContent).toContain('#1');

    await click(f, 'Ver');
    expect(pose()).toBeNull();
    expect(el(f).querySelector('.pad')).toBeNull();
  });
});
