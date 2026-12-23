// @ts-nocheck -- the shader language of three.js outruns its types
import type * as THREE from 'three/webgpu';
import { Fn, vec3, vec4, float, mix, lights, output, positionWorld } from 'three/tsl';
import type { Sky } from './ambience.ts';
import { contact } from './contact.ts';

/** Makes a function that gives surfaces the light and the air of one place. `veil` says how much of a point the air hides, and with which colour. */
export function settler(sky: Sky, lamps: readonly THREE.Light[], veil) {
  return function settle(material: THREE.MeshStandardNodeMaterial, { albedo, roughness, ao = float(1), metal = float(0) }, options: { /** Light of its own. */ extra?: unknown; /** Where it is so wet that it mirrors what stands on it. */ wet?: unknown; /** Shadow that was worked out before, for what the shadow of the lamp doesn't reach. */ shade?: unknown } = {}): THREE.MeshStandardNodeMaterial {
    material.colorNode = albedo; material.roughnessNode = roughness; material.metalnessNode = metal; material.envNode = vec3(0); material.lightsNode = lights(lamps); material.fog = false;
    const soft = (options.wet ? sky.gleam(options.wet) : sky.glow)({ albedo, roughness, ao: float(ao).mul(contact()), metal }); material.emissiveNode = options.extra ? soft.add(options.extra) : soft;
    if (options.shade) material.receivedShadowNode = Fn(([shadow]) => shadow.mul(options.shade));
    // The air goes over everything, sunlight included.
    material.outputNode = Fn(() => { const v = veil(positionWorld).toConst(); return vec4(mix(output.rgb, v.rgb, v.a), output.a); })();
    return material;
  };
}
export type Settle = ReturnType<typeof settler>;
