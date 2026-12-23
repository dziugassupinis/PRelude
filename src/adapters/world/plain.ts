/** The first room and the last one: the same four walls. In one the light is behind the door, in the other it is inside. */
import * as THREE from 'three/webgpu';
import { TUNING } from '../../core/tuning.ts';
import { roomBounds } from '../../core/walk.ts';
import { buildDoor } from './door.ts';
import type { Place } from './places.ts';
import { release } from './release.ts';
import { buildRoom, GLOW, type RoomLook } from './room.ts';

const { length } = TUNING.room, { width, height } = TUNING.door;

export function buildFirst(look: Omit<RoomLook, 'skylight' | 'lamps'>, wisp: THREE.PointLight): Place {
  // The gap under the door and the doorway itself, as two flat lamps.
  const gap = new THREE.RectAreaLight(GLOW, 0, width - 0.02, 0.014), way = new THREE.RectAreaLight(GLOW, 0, width, height), lamps = [gap, way, wisp];
  const room = buildRoom({ ...look, skylight: null, lamps }, { door: true }), door = buildDoor({ wood: look.floor, portal: look.portal, lamps, skylight: null }, { alone: false });
  const object = new THREE.Group(), doorAt = new THREE.Vector3(0, 0, -length);
  object.name = 'first room';
  door.object.position.copy(doorAt); gap.position.set(0, 0.012, -length - 0.005); way.position.set(0, height / 2, -length - 0.02);
  // Lamps of this kind shine along -z, so they are turned around to face the player.
  gap.rotation.y = way.rotation.y = Math.PI;
  object.add(room.object, door.object);
  return {
    id: 'room', object, room, outside: null, lights: [gap, way], door, doorAt, ground: 'wood',
    bounds: (journey) => roomBounds(() => journey.door > TUNING.door.free), height: () => 0, progress: (_, z) => Math.min(1, -z / length),
    update({ clock, journey }, mood) {
      const open = door.gap(journey.door), breathe = 1 + Math.sin(clock * 1.7) * 0.05 + Math.sin(clock * 0.61) * 0.05, wide = Math.max(0.02, open) * width;
      gap.intensity = 210 * breathe * (1 - open * 0.8); way.width = wide; way.position.x = width / 2 - wide / 2; way.intensity = open > 0.001 ? 5.5 : 0;
      room.u.strip.value = 210 * breathe * 0.52 * (1 - open * 0.8); room.u.door.value = way.intensity * open; room.u.orb.value = 0; room.u.fill.value = 0.03 + open * 0.05; door.u.fill.value = 0.17 + open * 0.3;
      door.u.strip.value = breathe;
      Object.assign(mood, { exposure: 1.5 - open * 0.45, adapts: 1.6, rain: 0, grade: 0, wisp: null, hurry: 1, shake: 0 });
    },
    dispose() { gap.intensity = way.intensity = 0; release(object); },
  };
}

export function buildLast(look: Omit<RoomLook, 'skylight' | 'lamps'>, wisp: THREE.PointLight): Place {
  const room = buildRoom({ ...look, skylight: null, lamps: [wisp] }, { door: false }), object = new THREE.Group(), heart = new THREE.Vector3(0, 1.5, -4.1);
  object.name = 'last room'; object.add(room.object);
  return {
    id: 'end', object, room, outside: null, lights: [], door: null, doorAt: new THREE.Vector3(0, 0, -1e4), ground: 'wood',
    bounds: () => (x, z) => { const [a, b] = roomBounds(() => false)(x, z); return [a, Math.max(-2.7, b)]; }, height: () => 0, progress: () => 1,
    update({ journey, clock }, mood) {
      const near = Math.min(1, journey.time / 6), bright = 1 + near * 1.6;
      wisp.intensity = Math.max(wisp.intensity, 0) * 0.9 + 7 * bright * (1 + Math.sin(clock * 1.3) * 0.03) * 0.1;
      room.u.orb.value = wisp.intensity * 1.25; room.u.fill.value = 0.02;
      Object.assign(mood, { exposure: 1, adapts: 2, rain: 0, grade: 0, wisp: heart, hurry: 1, shake: 0 });
    },
    dispose() { release(object); },
  };
}
