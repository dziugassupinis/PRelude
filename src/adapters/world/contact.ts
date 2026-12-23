// @ts-nocheck -- the shader language of three.js outruns its types
/**
 * Where things meet, less light from the sky gets in: under a rock, behind a skirting board, between planks.
 * It is worked out from the depth of one picture and used by the surfaces of the next, which look up where they were.
 * So it dims only the soft light. Sunlight and fog stay as they are, and the steady camera smooths the grain away.
 */
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, abs, cos, cross, dot, float, fract, ivec2, max, min, mix, normalize, outputStruct, positionWorld, screenCoordinate, screenUV, select, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { last } from './mirror.ts';

const SPOTS = 7, { before, found, ready } = last;

/** Points of the picture. What is less than twice as high or as wide is too thin for the mirrors. */
const LOW = 16, THIN = 3;
/** How much of the soft light reaches this point: 1 out in the open, less in a corner. */
export const contact = Fn(() => {
  const was = before.mul(vec4(positionWorld, 1)).toConst(), at = was.xy.div(was.w.max(0.01)).mul(vec2(0.5, -0.5)).add(0.5).toConst(), seen = found.sample(at).level(0).toConst();
  // Something else may have been in front of it a moment ago.
  const same = smoothstep(0.14, 0.05, abs(seen.g.sub(was.w)).div(was.w.max(0.1))), inside = smoothstep(0, 0.01, min(min(at.x, at.y), min(at.x.oneMinus(), at.y.oneMinus())));
  return mix(float(1), seen.r, same.mul(inside).mul(ready));
});

/** `steady` is the finished picture. A small copy of it stays for the mirrors. */
export function buildContact(picture, steady, camera: THREE.PerspectiveCamera) {
  const target = new THREE.RenderTarget(4, 4, { count: 2, depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); target.textures[0].name = 'contact'; target.textures[1].name = 'mirror';
  const depth = texture(picture.renderTarget.depthTexture), size = uniform(new THREE.Vector2(4, 4)), /** What turns a point of the picture back into a place: the width and height of the view, and how near and far it goes. */ back = uniform(new THREE.Vector4()), tall = uniform(1), turn = uniform(0), strength = uniform(1);
  const material = new THREE.NodeMaterial(); material.name = 'contact';
  const corners = Fn(() => {
    // Always in the middle of a point of the picture. In between, rounding would draw stripes.
    const place = (point) => { const c = point.clamp(ivec2(0), ivec2(size).sub(1)).toConst(); const z = back.z.div(depth.load(c).r.mul(back.w).oneMinus()).toConst(); return vec3(vec2(c).add(0.5).div(size).mul(2).sub(1).mul(vec2(back.x, back.y)).mul(z), z.negate()); }, home = ivec2(screenCoordinate.xy).mul(2).toConst(), at = vec2(home).add(0.5).toConst();
    const p = place(home).toConst(), far = p.z.negate().toConst(), open = float(1).toVar();
    If(far.lessThan(220), () => {
      // The way the surface faces. Of two neighbours the closer one belongs to the same thing.
      const r = place(home.add(ivec2(1, 0))).sub(p).toConst(), l = p.sub(place(home.sub(ivec2(1, 0)))).toConst(), d = place(home.add(ivec2(0, 1))).sub(p).toConst(), t = p.sub(place(home.sub(ivec2(0, 1)))).toConst();
      const n = normalize(cross(select(abs(d.z).lessThan(abs(t.z)), d, t), select(abs(r.z).lessThan(abs(l.z)), r, l))).toConst();
      // Large things have large corners, so further away it looks further around.
      const reach = min(far.mul(0.035).add(0.3), 3.5).toConst(), wide = min(reach.div(far).mul(tall), 0.22).toConst(), grain = fract(fract(screenCoordinate.xy.dot(vec2(0.06711056, 0.00583715))).mul(52.9829189).add(turn)).toConst(), shut = float(0).toVar();
      Loop(SPOTS, ({ i }) => {
        const k = float(i).add(grain).div(SPOTS).toConst(), a = float(i).mul(2.399963).add(grain.mul(6.2831853)).toConst(), v = place(ivec2(at.add(vec2(cos(a), sin(a)).mul(k.mul(wide).mul(size.y))))).sub(p).toConst(), vv = dot(v, v).toConst(), near = max(vv.div(reach.mul(reach)).oneMinus(), 0).toConst();
        shut.addAssign(near.mul(near).mul(max(dot(v, n).sub(far.mul(0.0022).add(0.004)), 0)).div(vv.sqrt().add(reach.mul(0.04))));
      });
      open.assign(mix(max(shut.mul(strength.mul(2.1 / SPOTS)).oneMinus(), 0.12), float(1), smoothstep(140, 220, far)));
    });
    // For the mirrors: the same distances without ropes, yards and whatever else is lower than one step of their search. Such things would only be hit by chance.
    const past = (x, y) => place(home.add(ivec2(x, y))).z.negate(), solid = max(far, max(max(past(0, -LOW), past(0, LOW)), max(past(-THIN, 0), past(THIN, 0))));
    return vec4(open, far, solid, 1);
  });
  material.fragmentNode = outputStruct(corners(), vec4(steady.sample(screenUV).level(0).rgb, 1));
  const sheet = new THREE.QuadMesh(material); found.value = target.textures[0]; last.colours.value = target.textures[1]; let count = 0;
  return {
    strength,
    /** After every picture, for the next one. */
    update(renderer: THREE.WebGPURenderer, needed: boolean): void {
      // It comes and goes softly.
      ready.value = Math.max(0, Math.min(1, ready.value + (needed ? 0.04 : -0.04))); if (ready.value === 0) return;
      const { width, height } = picture.renderTarget, w = Math.max(4, width >> 1), h = Math.max(4, height >> 1); if (target.width !== w || target.height !== h) target.setSize(w, h); last.size.value.set(w, h);
      size.value.set(width, height); const [x, , , , , y] = camera.projectionMatrix.elements; back.value.set(1 / x!, -1 / y!, camera.near, 1 - camera.near / camera.far); tall.value = camera.projectionMatrix.elements[5] / 2; count = (count + 1) % 1024; turn.value = last.turn.value = count * 0.61803399 % 1;
      const own = renderer.getRenderTarget(); renderer.setRenderTarget(target); sheet.render(renderer); renderer.setRenderTarget(own);
      before.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    },
  };
}
