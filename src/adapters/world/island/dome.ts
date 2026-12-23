// @ts-nocheck -- the shader language of three.js outruns its types
/** The sky behind everything, and the rain that hangs in front of it. */
import * as THREE from 'three/webgpu';
import { Fn, atan, cameraPosition, exp, float, max, min, mix, normalize, positionWorld, vec3, vec4 } from 'three/tsl';
import { CURTAIN, type Air } from './air.ts';

export function buildDome({ skylight, gusts, noise, u }: Air) {
  const material = new THREE.MeshBasicNodeMaterial(); Object.assign(material, { side: THREE.BackSide, depthWrite: false, fog: false });
  material.colorNode = vec3(0);
  material.outputNode = Fn(() => { const dir = normalize(positionWorld.sub(cameraPosition)).toVar(); dir.y.assign(max(dir.y, 0.0005)); const d = normalize(dir).toConst(); 
    // Looking up, the eye leaves the rain where the clouds begin.
    // Rain leans in the wind, and falls in strands.
    const lean = d.add(vec3(d.z.negate(), 0, d.x).mul(d.y.mul(-0.55))).toConst(), turn = atan(lean.x, lean.z.negate()).toConst(), strands = noise(vec3(turn.mul(1.7), d.y.mul(0.35).add(u.clock.mul(0.035)), 0.4)).toConst();
    const rain = exp(gusts.rain(lean, min(float(420).div(d.y), 900)).mul(strands.g.mul(0.9).add(strands.b.mul(0.5)).add(0.35)).mul(u.rain).mul(CURTAIN * 0.75).negate()).oneMinus();
    return vec4(mix(skylight.seen(d).add(skylight.disc(d)), skylight.mirrored(normalize(vec3(d.x, max(d.y, 0.03), d.z)), float(0.35)).mul(1.05), rain), 1);
  })();
  const object = new THREE.Mesh(new THREE.SphereGeometry(7000, 48, 32), material); object.frustumCulled = false; /* Last of the solid things, so nothing is worked out that the ground hides. */ object.renderOrder = 1; object.name = 'sky';
  return { object, update(at: THREE.Vector3): void { object.parent!.worldToLocal(object.position.copy(at)); } };
}
