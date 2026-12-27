/** Recorrer el trastero en primera persona: posición, giro y choques. Unidades en cm y radianes. */
import { Doc } from './doc';
import { Rect, Solid, furnitureSolid } from './geometry';
import { doorShape } from './room';

/** `yaw` 0 mira hacia la derecha del plano y crece en el sentido de las agujas del reloj. */
export interface Pose { x: number; y: number; yaw: number; pitch: number }
/** -1, 0 o 1 en cada eje. */
export interface Steer { forward: number; side: number; turn: number }

const RADIUS = 15;
const SPEED = 100;
const TURN = 1.8;
/** Lo que no pasa de esta altura se salta sin chocar. */
const STEP = 20;

export const eyeHeight = (room: { h: number }): number => Math.min(165, room.h - 10);

/** Contra lo que se choca: lo que está a la altura del cuerpo. */
export function obstacles(doc: Doc, solids: Map<string, Solid>): Rect[] {
  const head = eyeHeight(doc.room) + 10;
  return [...doc.furniture.map(furnitureSolid), ...[...solids.values()].filter((s) => !s.space)]
    .filter((s) => s.z < head && s.z + s.h > STEP);
}

/** En la puerta, mirando hacia dentro. */
export function startPose(doc: Doc): Pose {
  const { wall } = doc.room.door;
  const { hinge, free } = doorShape(doc.room);
  const inward = { north: [0, 1], south: [0, -1], west: [1, 0], east: [-1, 0] }[wall];
  return {
    x: (hinge.x + free.x) / 2 + inward[0] * (RADIUS + 1),
    y: (hinge.y + free.y) / 2 + inward[1] * (RADIUS + 1),
    yaw: Math.atan2(inward[1], inward[0]),
    pitch: -0.25,
  };
}

const touches = (x: number, y: number, r: Rect): boolean =>
  Math.hypot(x - Math.max(r.x, Math.min(x, r.x + r.w)), y - Math.max(r.y, Math.min(y, r.y + r.d))) < RADIUS;

/** Avanza `seconds`. Cada eje por separado, para deslizarse a lo largo de lo que se toca. */
export function walk(pose: Pose, steer: Steer, seconds: number, room: { w: number; d: number }, blocks: Rect[]): Pose {
  const yaw = pose.yaw + steer.turn * TURN * seconds;
  const length = Math.hypot(steer.forward, steer.side) || 1;
  const step = (SPEED * seconds) / length;
  const dx = (Math.cos(yaw) * steer.forward - Math.sin(yaw) * steer.side) * step;
  const dy = (Math.sin(yaw) * steer.forward + Math.cos(yaw) * steer.side) * step;
  // Si ya se está dentro de algo (se ha puesto una caja encima), se puede salir.
  const solid = blocks.filter((b) => !touches(pose.x, pose.y, b));
  const inside = (v: number, max: number) => Math.min(Math.max(v, RADIUS), max - RADIUS);
  let { x, y } = pose;
  const nextX = inside(x + dx, room.w);
  if (!solid.some((b) => touches(nextX, y, b))) x = nextX;
  const nextY = inside(y + dy, room.d);
  if (!solid.some((b) => touches(x, nextY, b))) y = nextY;
  return { x, y, yaw, pitch: pose.pitch };
}

/** Mirar arrastrando: píxeles de dedo o ratón a giro. */
export function look(pose: Pose, dx: number, dy: number): Pose {
  return { ...pose, yaw: pose.yaw + dx * 0.006, pitch: Math.min(Math.max(pose.pitch - dy * 0.005, -1.3), 1.3) };
}
