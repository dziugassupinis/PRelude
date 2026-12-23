// @ts-nocheck -- the shader language of three.js outruns its types
import { fract, screenCoordinate, vec2, floor } from 'three/tsl';

/** An even grain, 0 to 1, that is new in every picture. Neighbours differ as much as they can, so the steady camera smooths it away at once. */
export const grain = (clock, seed = 0) => fract(fract(screenCoordinate.xy.add(seed * 17.3).dot(vec2(0.06711056, 0.00583715))).mul(52.9829189).add(fract(floor(clock.mul(60)).mod(4096).mul(0.61803399))));
/** The same in two directions, -1 to 1. */
export const scatter = (clock) => vec2(grain(clock), grain(clock.mul(1.27), 3)).mul(2).sub(1);
