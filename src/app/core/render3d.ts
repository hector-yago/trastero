/** Dibujo WebGL de la escena. Solo adapta `Box[]` a three: la geometría está en `scene.ts`. */
import {
  AmbientLight, BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, DirectionalLight, EdgesGeometry, LineBasicMaterial, LineSegments,
  Material, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Plane, PlaneGeometry, PointLight, Raycaster, RepeatWrapping,
  SRGBColorSpace, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Fixture, Room } from './doc';
import { doorShape } from './room';
import { Box } from './scene';
import type { Pose } from './walk';

export interface Item3d extends Box { fill: string; ink: string; text: string; dim: boolean; found: boolean }
export interface Theme3d { floor: string; wall: string; side: string; ceiling: string; line: string; furniture: string; accent: string }
/** Lo que hay bajo el dedo: punto de planta (x, y) y altura z. */
export interface Hit { kind: 'item' | 'board' | 'top' | 'floor'; id: string; x: number; y: number; z: number }
export interface View3d {
  /** Bulto o, si no hay ninguno, mueble bajo el punto. */
  grab(clientX: number, clientY: number): string | null;
  /** Superficie sobre la que se puede dejar algo, sin contar `ignore`. */
  surface(clientX: number, clientY: number, ignore: string): Hit | null;
  /** Punto de planta bajo el dedo a una altura dada. */
  plane(clientX: number, clientY: number, height: number): { x: number; y: number } | null;
  orbit(enabled: boolean): void;
  update(room: Room, boxes: Item3d[], theme: Theme3d, fixtures: Fixture[]): void;
  /** En primera persona desde `pose`; `null` vuelve a la vista giratoria. */
  walk(pose: Pose | null, eye: number): void;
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
  const solids: Mesh[] = [];
  let framed = false;

  // Solo se dibuja cuando algo cambia: ahorra batería.
  const draw = () => renderer.render(stage, camera);
  controls.addEventListener('change', draw);

  const clear = () => {
    stage.traverse((node) => {
      const mesh = node as Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as Material | undefined;
      for (const one of material ? [material].flat() : []) {
        (one as MeshLambertMaterial).map?.dispose();
        one.dispose();
      }
    });
    stage.clear();
    items.length = 0;
    solids.length = 0;
  };

  const rayAt = (clientX: number, clientY: number) => {
    const r = canvas.getBoundingClientRect();
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
    return ray;
  };

  const pickItem = (clientX: number, clientY: number): string | null => {
    const hits = rayAt(clientX, clientY).intersectObjects(items);
    // Con una búsqueda activa, lo atenuado no estorba al tocar.
    const hit = hits.find((h) => ![(h.object as Mesh).material].flat()[0].transparent) ?? hits[0];
    return (hit?.object.userData['id'] as string | undefined) ?? null;
  };

  const solid = (box: Box, material: Material | Material[], geometry: BufferGeometry = new BoxGeometry(box.w, box.h, box.d)) => {
    const mesh = new Mesh(geometry, material);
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

  const itemMesh = (box: Item3d) => {
    const look = { transparent: box.dim, opacity: box.dim ? 0.15 : 1 };
    const top = new MeshLambertMaterial({ map: face(box), ...look });
    if (!box.round) return solid(box, top);
    // En un cilindro el número se repite alrededor para verlo desde cualquier lado.
    const side = face(box);
    side.wrapS = RepeatWrapping;
    side.repeat.set(3, 1);
    return solid(box, [new MeshLambertMaterial({ map: side, ...look }), top, top], new CylinderGeometry(box.w / 2, box.w / 2, box.h, 32));
  };

  const flat = (width: number, height: number, color: string, x: number, y: number, z: number, rx = 0, ry = 0) => {
    const mesh = new Mesh(new PlaneGeometry(width, height), new MeshLambertMaterial({ color }));
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0);
    stage.add(mesh);
    return mesh;
  };

  /** Paredes y techo de una sola cara: desde fuera no tapan lo de dentro. */
  const shell = (room: Room, theme: Theme3d) => {
    const { w, d, h } = room;
    flat(w, h, theme.wall, w / 2, h / 2, 0);
    flat(w, h, theme.wall, w / 2, h / 2, d, 0, Math.PI);
    flat(d, h, theme.side, 0, h / 2, d / 2, 0, Math.PI / 2);
    flat(d, h, theme.side, w, h / 2, d / 2, 0, -Math.PI / 2);
    flat(w, d, theme.ceiling, w / 2, h, d / 2, Math.PI / 2);
  };

  const door = (room: Room, theme: Theme3d) => {
    const { hinge, free, leaf } = doorShape(room);
    const height = Math.min(room.door.height, room.h);
    const { wall } = room.door;
    const inset = wall === 'north' || wall === 'west' ? 0.6 : -0.6;
    const flatX = wall === 'north' || wall === 'south';
    const turn = { north: 0, south: Math.PI, west: Math.PI / 2, east: -Math.PI / 2 }[wall];
    flat(Math.hypot(free.x - hinge.x, free.y - hinge.y), height, theme.line,
      (hinge.x + free.x) / 2 + (flatX ? 0 : inset), height / 2, (hinge.y + free.y) / 2 + (flatX ? inset : 0), 0, turn);
    const panel = new Mesh(
      new BoxGeometry(Math.max(Math.abs(leaf.x - hinge.x), 4), height, Math.max(Math.abs(leaf.y - hinge.y), 4)),
      new MeshLambertMaterial({ color: '#a97c50' }),
    );
    panel.position.set((hinge.x + leaf.x) / 2, height / 2, (hinge.y + leaf.y) / 2);
    stage.add(panel);
  };

  const point = (fixture: Fixture, theme: Theme3d) => {
    const light = fixture.kind === 'light';
    const mesh = new Mesh(
      light ? new SphereGeometry(7, 16, 12) : new BoxGeometry(9, 9, 9),
      new MeshBasicMaterial({ color: light ? '#ffd54a' : theme.line }),
    );
    mesh.position.set(fixture.x, fixture.z, fixture.y);
    stage.add(mesh);
    if (light) {
      const glow = new PointLight('#fff2cc', 0.8, 0, 0);
      glow.position.set(fixture.x, fixture.z - 10, fixture.y);
      stage.add(glow);
    }
  };

  /** Cámara de la vista giratoria mientras se camina. */
  let orbiting: Vector3 | null = null;

  return {
    update(room, boxes, theme, fixtures) {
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
      floor.userData = { kind: 'floor', id: '' };
      solids.push(floor);
      stage.add(floor);
      const outline = new Mesh(new BoxGeometry(room.w, room.h, room.d));
      outline.position.set(room.w / 2, room.h / 2, room.d / 2);
      edges(outline, theme.line);
      shell(room, theme);
      door(room, theme);
      for (const fixture of fixtures) point(fixture, theme);

      for (const box of boxes) {
        if (box.kind === 'item') {
          const mesh = itemMesh(box);
          mesh.userData = { kind: 'item', id: box.id };
          items.push(mesh);
          solids.push(mesh);
          edges(mesh, box.found ? theme.accent : theme.line, box.found);
        } else {
          const whole = box.kind === 'furniture';
          // Estanterías y armarios, casi transparentes; lo que cuelga, a medias para ver lo de debajo.
          const opacity = !whole ? 1 : box.hanging ? 0.6 : box.opaque ? 1 : 0.12;
          const mesh = solid(box, new MeshLambertMaterial({ color: theme.furniture, transparent: opacity < 1, opacity, depthWrite: opacity > 0.5 }));
          mesh.userData = { kind: !whole ? 'board' : box.hanging ? 'beam' : 'top', id: box.id };
          solids.push(mesh);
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
    pick: pickItem,
    grab(clientX, clientY) {
      const item = pickItem(clientX, clientY);
      if (item) return item;
      const hit = rayAt(clientX, clientY).intersectObjects(solids).find((h) => h.object.userData['kind'] === 'top' || h.object.userData['kind'] === 'beam');
      return (hit?.object.userData['id'] as string | undefined) ?? null;
    },
    surface(clientX, clientY, ignore) {
      // De un mueble solo vale la cara de arriba: por los lados se ve a través y cuentan las baldas.
      const hit = rayAt(clientX, clientY)
        .intersectObjects(solids)
        .find((h) => {
          const kind = h.object.userData['kind'];
          // Sobre lo que cuelga no se deja nada.
          return h.object.userData['id'] !== ignore && kind !== 'beam' && (kind !== 'top' || (h.face?.normal.y ?? 0) > 0.5);
        });
      if (!hit) return null;
      const { kind, id } = hit.object.userData as { kind: Hit['kind']; id: string };
      return { kind, id, x: hit.point.x, y: hit.point.z, z: hit.point.y };
    },
    plane(clientX, clientY, height) {
      const point = rayAt(clientX, clientY).ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -height), new Vector3());
      return point && { x: point.x, y: point.z };
    },
    orbit(enabled) {
      controls.enabled = enabled;
    },
    walk(pose, eye) {
      if (!pose) {
        if (!orbiting) return;
        camera.position.copy(orbiting);
        orbiting = null;
        camera.fov = 45;
        camera.updateProjectionMatrix();
        controls.enabled = true;
        controls.update();
        draw();
        return;
      }
      orbiting ??= camera.position.clone();
      controls.enabled = false;
      camera.fov = 75;
      camera.updateProjectionMatrix();
      camera.position.set(pose.x, eye, pose.y);
      const flatness = Math.cos(pose.pitch);
      camera.lookAt(pose.x + Math.cos(pose.yaw) * flatness, eye + Math.sin(pose.pitch), pose.y + Math.sin(pose.yaw) * flatness);
      draw();
    },
    dispose() {
      clear();
      controls.dispose();
      renderer.dispose();
    },
  };
}
