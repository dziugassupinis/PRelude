import type * as THREE from 'three/webgpu';
import { mix, smooth } from '../../core/noise.ts';
import type { Body } from '../../core/walk.ts';

/** Where the light goes outdoors: ahead along the way, closer to whoever hesitates, then above the door and under it. Gives how much of it can still be seen. */
export function lead(light: THREE.Vector3, body: Body, door: THREE.Vector3, way: { readonly pathX: (z: number) => number; readonly heightAt: (x: number, z: number) => number; /** Metres ahead. */ readonly far: number; readonly summoned: boolean; readonly clock: number }): number {
  const toDoor = body.z - door.z, z = Math.max(door.z + 0.25, body.z - way.far), x = way.summoned ? door.x : way.pathX(z), arrive = smooth(12.5, 6.5, toDoor);
  if (toDoor < 17) light.set(door.x, door.y + mix(2.55, 0.02, arrive), door.z + mix(0.5, 0.12, arrive));
  else light.set(x, way.heightAt(x, z) + 1.95 + Math.sin(way.clock * 0.8) * 0.18, z);
  return toDoor < 17 ? 1 - smooth(9, 6.5, toDoor) : 1;
}
/** Counts how long someone stands still, so the light can come back for them. */
export const lingering = (idle: number, dt: number, speed: number, outside: boolean): number => (speed < 0.3 && outside ? idle + dt : Math.max(0, idle - dt * 3));
