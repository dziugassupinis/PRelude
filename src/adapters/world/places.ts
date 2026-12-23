import type * as THREE from 'three/webgpu';
import type { ChapterId } from '../../core/chapters.ts';
import type { Journey } from '../../core/journey.ts';
import type { Touchable } from '../../core/reach.ts';
import type { Body, Bounds } from '../../core/walk.ts';
import type { Noise } from '../../ports/ears.ts';
import type { Door } from './door.ts';
import type { Room } from './room.ts';

/** What a place may use to show itself. */
export interface Moment { readonly dt: number; readonly clock: number; readonly journey: Journey; readonly body: Body; readonly camera: THREE.PerspectiveCamera; /** Where this place begins, in the whole walk. */ readonly origin: THREE.Vector3; readonly calm: boolean; /** Tells the ears what just happened. */ readonly tell: (noise: Noise) => void }
export interface Mood { /** Whether corners get darker. In thick snow nobody would see it. */ corners: boolean; /** 1 while the picture is nothing but white. */ white: number; /** Ice at the edges of the lens. */ frost: number; /** How far the camera opens up. */ exposure: number; /** Seconds the eye needs to get used to it. */ adapts: number; /** Storm on the lens. */ rain: number; /** 0 film warm, 1 film cold. */ grade: number; /** Metres the light keeps from the player, or a place of its own. */ wisp: THREE.Vector3 | null; hurry: number; shake: number; /** 1 while the light changes at once, such as in lightning. */ sudden: number }
/** One world of the walk: its first room, whatever is outside, and the door to the next. Place 0,0,0 is the middle of the threshold the player came through. */
export interface Place {
  readonly id: ChapterId;
  readonly object: THREE.Group; readonly room: Room; readonly outside: THREE.Group | null;
  /** Its lamps stay on stage all the time, dark when not needed. A different number of lamps would make the graphics card build everything again. */
  readonly lights: readonly THREE.Object3D[];
  readonly door: Door | null; readonly doorAt: THREE.Vector3;
  bounds(journey: Journey): Bounds;
  height(x: number, z: number): number;
  progress(x: number, z: number): number;
  /** What feet hear. */ readonly ground: string | ((x: number, z: number) => string);
  /** How high a step lifts the head, compared with a normal floor. */ readonly spring?: number;
  update(now: Moment, mood: Mood): void;
  /** Work for the graphics card before the picture is drawn. */ prepare?(renderer: THREE.WebGPURenderer, now: Moment): void;
  /** This computer is too slow: smaller simulations from now on. */ lighten?(renderer: THREE.WebGPURenderer): void;
  /** A foot came down. */ step?(body: Body, left: boolean): void;
  /** What can be touched from here. */ near?(body: Body): { what: Touchable; which: number } | null; /** The player touched it. */ touched?(which: number, body: Body): void;
  /** Brings the door to someone who lingers. */ summon?(body: Body): void;
  /** The sun, for its rays in the lens. */ sun?(): { direction: THREE.Vector3; power: number };
  /** The player is gone for good: lamps out, memory back. */ dispose(): void;
}
