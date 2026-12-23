// @ts-nocheck -- the shader language of three.js outruns its types
import { Fn, vec2, vec3, vec4, float, mix, clamp, exp, min, dot, normalize, reflect, normalWorld, cameraPosition, positionWorld } from 'three/tsl';

/** Everything a sky adds to a surface: soft light from everywhere and reflections. `soft` gives the light that falls on a direction, `mirrored` what a more or less rough surface reflects. */
export function shine(soft, mirrored) {
  const glow = Fn(([albedo, roughness, ao, metal]) => {
    const n = normalWorld.toConst(), v = normalize(cameraPosition.sub(positionWorld)).toConst(), facing = clamp(dot(n, v), 0.02, 1).toConst(), f0 = mix(vec3(0.04), albedo, metal).toConst();
    const r = vec4(-1, -0.0275, -0.572, 0.022).mul(roughness).add(vec4(1, 0.0425, 1.04, -0.04)).toConst(), a = min(r.x.mul(r.x), exp(facing.mul(-9.28 * 0.6931))).mul(r.x).add(r.y).toConst(), scale = vec2(-1.04, 1.04).mul(a).add(r.zw).toConst();
    return albedo.mul(metal.oneMinus()).mul(soft(n)).mul(ao).add(mirrored(reflect(v.negate(), n), roughness).mul(f0.mul(scale.x).add(scale.y)).mul(min(ao, facing.add(ao).pow(roughness.mul(8).add(1)).sub(1).add(ao).clamp(0, 1))));
  });
  return ({ albedo, roughness, ao = float(1), metal = float(0) }) => glow(vec3(albedo), float(roughness), float(ao), float(metal ?? 0));
}
