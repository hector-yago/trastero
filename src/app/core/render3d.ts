/** Dibujo WebGL de la escena. Solo adapta `Box[]` a three: la geometría está en `scene.ts`. */
import {
  AmbientLight, BoxGeometry, CanvasTexture, DirectionalLight, EdgesGeometry, LineBasicMaterial, LineSegments, Material, Mesh,
  MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Raycaster, SRGBColorSpace, Scene, Vector2, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Size } from './doc';
import { Box } from './scene';

export interface Item3d extends Box { fill: string; ink: string; text: string; dim: boolean; found: boolean }
export interface Theme3d { floor: string; line: string; furniture: string; accent: string }
export interface View3d {
  update(room: Size, boxes: Item3d[], theme: Theme3d): void;
  /** Id del bulto que hay bajo el punto de la pantalla. */
  pick(clientX: number, clientY: number): string | null;
  dispose(): void;
}

function face(box: Item3d): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = box.fill;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = box.ink;
  ctx.font = 'bold 60px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(box.text, 64, 64);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createView(canvas: HTMLCanvasElement): View3d {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const stage = new Scene();
  const camera = new PerspectiveCamera(45, 1, 1, 20000);
  const controls = new OrbitControls(camera, canvas);
  const items: Mesh[] = [];
  let framed = false;

  // Solo se dibuja cuando algo cambia: ahorra batería.
  const draw = () => renderer.render(stage, camera);
  controls.addEventListener('change', draw);

  const clear = () => {
    stage.traverse((node) => {
      const mesh = node as Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as Material | undefined;
      (material as MeshLambertMaterial | undefined)?.map?.dispose();
      material?.dispose();
    });
    stage.clear();
    items.length = 0;
  };

  const solid = (box: { x: number; y: number; z: number; w: number; d: number; h: number }, material: Material) => {
    const mesh = new Mesh(new BoxGeometry(box.w, box.h, box.d), material);
    mesh.position.set(box.x + box.w / 2, box.z + box.h / 2, box.y + box.d / 2);
    stage.add(mesh);
    return mesh;
  };

  const edges = (mesh: Mesh, color: string, onTop = false) => {
    const lines = new LineSegments(new EdgesGeometry(mesh.geometry), new LineBasicMaterial({ color, depthTest: !onTop }));
    lines.position.copy(mesh.position);
    if (onTop) lines.renderOrder = 1;
    stage.add(lines);
  };

  return {
    update(room, boxes, theme) {
      clear();
      const width = canvas.clientWidth || 300;
      const height = canvas.clientHeight || 300;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      stage.add(new AmbientLight('white', 2));
      const sun = new DirectionalLight('white', 1.2);
      sun.position.set(room.w, room.h * 2, room.d * 1.5);
      stage.add(sun);

      const floor = new Mesh(new PlaneGeometry(room.w, room.d), new MeshLambertMaterial({ color: theme.floor }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(room.w / 2, -0.5, room.d / 2);
      stage.add(floor);
      const walls = new Mesh(new BoxGeometry(room.w, room.h, room.d));
      walls.position.set(room.w / 2, room.h / 2, room.d / 2);
      edges(walls, theme.line);

      for (const box of boxes) {
        if (box.kind === 'item') {
          const mesh = solid(box, new MeshLambertMaterial({ map: face(box), transparent: box.dim, opacity: box.dim ? 0.15 : 1 }));
          mesh.userData['id'] = box.id;
          items.push(mesh);
          edges(mesh, box.found ? theme.accent : theme.line, box.found);
        } else {
          const whole = box.kind === 'furniture';
          const mesh = solid(box, new MeshLambertMaterial({ color: theme.furniture, transparent: whole, opacity: whole ? 0.12 : 1, depthWrite: !whole }));
          if (whole) edges(mesh, theme.line);
        }
      }

      if (!framed) {
        const reach = Math.max(room.w, room.d, room.h);
        controls.target.set(room.w / 2, room.h / 4, room.d / 2);
        camera.position.set(room.w / 2 + reach * 0.7, reach * 1.8, room.d + reach * 1.6);
        controls.update();
        framed = true;
      }
      draw();
    },
    pick(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      const ray = new Raycaster();
      ray.setFromCamera(new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
      const hits = ray.intersectObjects(items);
      // Con una búsqueda activa, lo atenuado no estorba al tocar.
      const hit = hits.find((h) => !((h.object as Mesh).material as MeshLambertMaterial).transparent) ?? hits[0];
      return (hit?.object.userData['id'] as string | undefined) ?? null;
    },
    dispose() {
      clear();
      controls.dispose();
      renderer.dispose();
    },
  };
}
