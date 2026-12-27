import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Doc } from '../core/doc';
import { dragFurniture, dropItem } from '../core/edit3d';
import { layout, problems } from '../core/geometry';
import { rotate } from '../core/placement';
import type { Item3d, Theme3d, View3d } from '../core/render3d';
import { scene } from '../core/scene';
import { Store } from '../core/store';
import { Pose, Steer, eyeHeight, look, obstacles, startPose, walk } from '../core/walk';
import { t } from '../core/t';
import { whereIs } from '../core/where';
import { Ic } from '../shared/ic';

/** Píxeles que hay que mover el dedo para que un toque se considere arrastre. */
const THRESHOLD = 6;

interface Grab { id: string; isItem: boolean; offset: { x: number; y: number }; height: number }
type Mode = 'view' | 'edit' | 'walk';
type Move = 'forward' | 'back' | 'left' | 'right' | 'turnLeft' | 'turnRight';

const KEYS: Record<string, Move> = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', KeyD: 'right', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight',
};
/** Botones para el móvil, en el orden en que se pintan. */
const PAD: { move: Move; label: string; icon: string }[] = [
  { move: 'turnLeft', label: 'tresd.girarIzquierda', icon: '↶' },
  { move: 'forward', label: 'tresd.avanzar', icon: '▲' },
  { move: 'turnRight', label: 'tresd.girarDerecha', icon: '↷' },
  { move: 'left', label: 'tresd.pasoIzquierda', icon: '◀\uFE0E' },
  { move: 'back', label: 'tresd.retroceder', icon: '▼' },
  { move: 'right', label: 'tresd.pasoDerecha', icon: '▶\uFE0E' },
];

/** Vista giratoria o a pie. En «Editar» se mueven, añaden y eliminan cosas; lo buscado queda encendido. */
@Component({
  selector: 'app-view3d',
  imports: [RouterLink, Ic],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './view3d.html',
  styles: `
    canvas { display: block; width: 100%; height: 55dvh; touch-action: none; border: 1px solid var(--border); border-radius: 14px; }
    .stage { position: relative; margin-bottom: 10px; }
    .pad { position: absolute; left: 0; right: 0; bottom: 8px; display: grid; grid-template-columns: repeat(3, 60px); gap: 6px; justify-content: center; pointer-events: none; }
    .pad button { pointer-events: auto; opacity: 0.85; min-height: 48px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  `,
  host: {
    '(window:keydown)': 'key($event, true)',
    '(window:keyup)': 'key($event, false)',
    '(window:blur)': 'release()',
  },
})
export class View3dPage implements AfterViewInit, OnDestroy {
  protected readonly t = t;
  protected readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly view = signal<View3d | null>(null);
  protected readonly failed = signal(false);
  protected readonly mode = signal<Mode>(this.store.placing() !== null ? 'edit' : 'view');
  protected readonly editing = computed(() => this.mode() === 'edit');
  protected readonly pad = PAD;
  private readonly pose = signal<Pose | null>(null);
  private readonly held = new Set<Move>();
  private frame = 0;
  private last = 0;
  private finger: { x: number; y: number } | null = null;
  /** Documento provisional mientras se arrastra. */
  private readonly preview = signal<Doc | null>(null);
  private destroyed = false;
  private start = { x: 0, y: 0 };
  private grab: Grab | null = null;
  private moved = false;

  /** Sustituible en pruebas (sin WebGL). El motor 3D solo se descarga al entrar aquí. */
  protected create = async (canvas: HTMLCanvasElement): Promise<View3d> => (await import('../core/render3d')).createView(canvas);

  private readonly shown = computed(() => this.preview() ?? this.store.doc()!);

  protected readonly boxes = computed<Item3d[]>(() => {
    const doc = this.shown();
    const found = this.store.found();
    const selected = this.store.selected();
    const searching = this.store.query().trim() !== '';
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(name).trim() || 'gray';
    return scene(doc, layout(doc)).map((box) => {
      const item = box.kind === 'item' ? doc.items.find((i) => i.id === box.id)! : null;
      return {
        ...box,
        fill: item ? color('--box-' + item.color) : '',
        ink: item ? color('--ink-' + item.color) : '',
        text: item ? String(item.number) : '',
        dim: searching && !!item && !found.has(box.id),
        found: found.has(box.id) || box.id === selected,
      };
    });
  });

  protected readonly picked = computed(() => {
    const doc = this.store.doc()!;
    const item = doc.items.find((i) => i.id === this.store.selected());
    if (!item) return null;
    const solid = this.store.solids().get(item.id);
    return { item, where: whereIs(doc, item, this.store.solids()), problems: solid ? problems(doc, solid) : [] };
  });

  protected readonly furniture = computed(() => this.store.doc()!.furniture.find((f) => f.id === this.store.selected()) ?? null);
  protected readonly unplaced = computed(() =>
    this.store.doc()!.items.filter((i) => !i.place && !i.outSince).sort((a, b) => a.number - b.number),
  );
  protected readonly placingItem = computed(() => this.store.doc()!.items.find((i) => i.id === this.store.placing()) ?? null);

  constructor() {
    effect(() => this.view()?.update(this.shown().room, this.boxes(), this.theme(), this.shown().fixtures));
    effect(() => this.view()?.walk(this.pose(), eyeHeight(this.shown().room)));
  }

  private theme(): Theme3d {
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(name).trim() || 'gray';
    // El cuarto tiene sus propios tonos en los dos temas: en oscuro los de la interfaz no dejaban ver las esquinas.
    return {
      floor: '#8f8a80', wall: '#cfcabf', side: '#b9b4a9', ceiling: '#e4e1da',
      line: color('--muted'), furniture: color('--muted'), accent: color('--accent'),
    };
  }

  async ngAfterViewInit(): Promise<void> {
    try {
      const view = await this.create(this.canvas().nativeElement);
      if (this.destroyed) view.dispose();
      else this.view.set(view);
    } catch {
      this.failed.set(true);
    }
  }

  protected setMode(mode: Mode): void {
    if (mode === this.mode()) return;
    this.mode.set(mode);
    this.release();
    if (mode !== 'edit') this.store.placing.set(null);
    this.pose.set(mode === 'walk' ? startPose(this.store.doc()!) : null);
    // La vista y sus botones, a la vista sin tener que desplazarse.
    if (mode === 'walk') setTimeout(() => this.stage().nativeElement.scrollIntoView?.({ block: 'center' }));
  }

  protected key(event: KeyboardEvent, down: boolean): void {
    const move = KEYS[event.code];
    if (!move || this.mode() !== 'walk' || (event.target as Element | null)?.closest?.('input, textarea, select')) return;
    event.preventDefault();
    if (down) this.press(move);
    else this.held.delete(move);
  }

  protected press(move: Move): void {
    this.held.add(move);
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame((now) => this.loop(now));
  }

  protected lift(move: Move): void {
    this.held.delete(move);
  }

  protected release(): void {
    this.held.clear();
  }

  private loop(now: number): void {
    this.frame = 0;
    if (!this.held.size || !this.pose()) return;
    // Como mucho 50 ms por paso, para no atravesar nada si el navegador se atasca.
    this.step(Math.min(Math.max(now - this.last, 0) / 1000, 0.05));
    this.last = now;
    this.frame = requestAnimationFrame((next) => this.loop(next));
  }

  /** Avanza según lo que esté pulsado. */
  protected step(seconds: number): void {
    const pose = this.pose();
    if (!pose) return;
    const axis = (plus: Move, minus: Move) => Number(this.held.has(plus)) - Number(this.held.has(minus));
    const steer: Steer = { forward: axis('forward', 'back'), side: axis('right', 'left'), turn: axis('turnRight', 'turnLeft') };
    const doc = this.store.doc()!;
    this.pose.set(walk(pose, steer, seconds, doc.room, obstacles(doc, this.store.solids())));
  }

  protected down(event: PointerEvent): void {
    if (event.isPrimary === false) return;
    this.start = { x: event.clientX, y: event.clientY };
    this.moved = false;
    this.grab = null;
    this.finger = this.mode() === 'walk' ? this.start : null;
    if (this.finger) this.canvas().nativeElement.setPointerCapture?.(event.pointerId);
    const view = this.view();
    if (!view || !this.editing() || this.placingItem()) return;
    const id = view.grab(event.clientX, event.clientY);
    if (!id) return;
    const doc = this.store.doc()!;
    const furniture = doc.furniture.find((f) => f.id === id);
    const box = this.boxes().find((b) => b.id === id);
    if (!box) return;
    const height = box.z;
    const under = view.plane(event.clientX, event.clientY, height);
    if (!under) return;
    // Se conserva la distancia entre el dedo y la cosa agarrada, para que no dé un salto.
    const from = furniture ?? { x: box.x + box.w / 2, y: box.y + box.d / 2 };
    this.grab = { id, isItem: !furniture, offset: { x: from.x - under.x, y: from.y - under.y }, height };
    // Este escuchador va antes que el del giro de la cámara: así arrastrar una cosa no gira la vista.
    view.orbit(false);
    this.canvas().nativeElement.setPointerCapture?.(event.pointerId);
  }

  protected move(event: PointerEvent): void {
    const pose = this.pose();
    if (this.finger && pose && event.isPrimary !== false) {
      this.pose.set(look(pose, event.clientX - this.finger.x, event.clientY - this.finger.y));
      this.finger = { x: event.clientX, y: event.clientY };
      return;
    }
    const grab = this.grab;
    const view = this.view();
    if (!grab || !view || event.isPrimary === false) return;
    if (!this.moved && Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y) <= THRESHOLD) return;
    this.moved = true;
    const next = structuredClone(this.store.doc()!);
    if (grab.isItem) {
      const hit = view.surface(event.clientX, event.clientY, grab.id);
      if (!hit) return;
      dropItem(next, grab.id, hit, grab.offset);
    } else {
      const under = view.plane(event.clientX, event.clientY, grab.height);
      if (!under) return;
      dragFurniture(next, grab.id, under.x + grab.offset.x, under.y + grab.offset.y);
    }
    // Solo se redibuja cuando cambia de sitio.
    if (this.signature(next, grab.id) !== this.signature(this.shown(), grab.id)) this.preview.set(next);
  }

  private signature(doc: Doc, id: string): string {
    const item = doc.items.find((i) => i.id === id);
    const furniture = doc.furniture.find((f) => f.id === id);
    return JSON.stringify(item ? [item.place?.level, item.place?.x, item.place?.y] : [furniture?.x, furniture?.y]);
  }

  protected async up(event: PointerEvent): Promise<void> {
    if (event.isPrimary === false) return;
    const grab = this.grab;
    this.grab = null;
    this.finger = null;
    if (grab) this.view()?.orbit(true);
    const still = Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y) <= THRESHOLD;
    if (grab && this.moved) {
      const next = this.preview();
      this.store.selected.set(grab.id);
      if (next) await this.store.change((doc) => Object.assign(doc, { furniture: next.furniture, items: next.items }), t('plano.movido'));
      this.preview.set(null);
      return;
    }
    // Girar la vista no es tocar.
    if (!still) return;
    const placing = this.placingItem();
    if (placing) {
      await this.placeAt(placing.id, event);
      return;
    }
    const view = this.view();
    const touched = this.editing() ? view?.grab(event.clientX, event.clientY) : view?.pick(event.clientX, event.clientY);
    this.store.selected.set(touched ?? null);
  }

  private async placeAt(id: string, event: PointerEvent): Promise<void> {
    const hit = this.view()?.surface(event.clientX, event.clientY, id);
    if (!hit) return;
    this.store.placing.set(null);
    this.store.selected.set(id);
    await this.store.change((doc) => dropItem(doc, id, hit), t('plano.movido'));
  }

  protected cancel(): void {
    this.grab = null;
    this.finger = null;
    this.preview.set(null);
    if (this.mode() !== 'walk') this.view()?.orbit(true);
  }

  protected add(): void {
    void this.router.navigate(['/bulto', 'nuevo'], { queryParams: { volver: '3d' } });
  }

  protected startPlacing(id: string): void {
    this.store.selected.set(null);
    this.store.placing.set(id);
  }

  protected rotate(id: string): void {
    void this.store.change((doc) => rotate(doc, id), t('plano.girado'));
  }

  protected unplace(id: string): void {
    this.store.selected.set(null);
    void this.store.change((doc) => {
      const item = doc.items.find((i) => i.id === id);
      if (item) item.place = null;
    }, t('plano.quitado'));
  }

  protected remove(id: string, number: number): void {
    this.store.selected.set(null);
    void this.store.change((doc) => (doc.items = doc.items.filter((i) => i.id !== id)), t('ficha.eliminado', { number }));
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.release();
    cancelAnimationFrame(this.frame);
    this.view()?.dispose();
  }
}
