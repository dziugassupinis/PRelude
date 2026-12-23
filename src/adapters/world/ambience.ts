// @ts-nocheck -- the shader language of three.js outruns its types
/** Soft light for places whose sky is simple: a colour above, one at the horizon, one from below, and a wide glow from one direction. Much cheaper than working out real air. */
import * as THREE from 'three/webgpu';
import { uniform, mix, smoothstep, pow, max, dot, float, normalWorld } from 'three/tsl';
import type { Lumps } from './lumps.ts';
import { shine } from './shine.ts';
import type { Skylight } from './skylight.ts';

/** What a room, a door or the ground needs from any sky. */
export type Sky = Pick<Skylight, 'glow' | 'ambient' | 'mirrored' | 'noise'>;
export function buildAmbience(noise: Lumps) {
  const colour = () => uniform(new THREE.Color(0, 0, 0)), u = { high: colour(), side: colour(), low: colour(), /** Where the wide glow comes from, and its colour. */ from: uniform(new THREE.Vector3(0, 0.3, -1).normalize()), glow: colour() };
  const at = (dir, rough) => mix(mix(u.side, u.high, smoothstep(0, 0.9, dir.y)), u.low, smoothstep(0.08, -0.5, dir.y)).add(u.glow.mul(pow(max(dot(dir, u.from), 0), mix(float(26), float(1.6), rough))));
  const ambient = (normal = normalWorld) => at(normal, float(1)), mirrored = (dir, rough) => at(dir, float(rough).clamp(0, 1));
  return { u, ambient, mirrored, noise: noise.box, glow: shine(ambient, mirrored) };
}
export type Ambience = ReturnType<typeof buildAmbience>;
