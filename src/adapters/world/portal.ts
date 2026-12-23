// @ts-nocheck -- the shader language of three.js outruns its types
/**
 * A door that stands alone and still has a whole room behind it. First a hole is cut into the
 * picture where the doorway is. Then the room is drawn, but only where the line of sight goes
 * through the doorway.
 */
import * as THREE from 'three/webgpu';
import { Fn, uniform, positionWorld, cameraPosition, abs, float, vec3, renderGroup } from 'three/tsl';
import { TUNING } from '../../core/tuning.ts';

export function buildPortal() {
  const { width, height } = TUNING.door;
  const at = uniform(new THREE.Vector3()).setGroup(renderGroup), on = uniform(0).setGroup(renderGroup);
  /** True where something may be seen. Only what is `behind` the door has to be looked at through it. Parts of the door itself also stick out `before` it, such as the handle. */
  const through = (behind, before = false) => Fn(() => {
    const way = positionWorld.sub(cameraPosition), reach = at.z.sub(cameraPosition.z).div(way.z), hit = cameraPosition.add(way.mul(reach));
    const inside = abs(hit.x.sub(at.x)).lessThan(width / 2).and(hit.y.greaterThan(at.y)).and(hit.y.lessThan(at.y.add(height))).and(reach.greaterThan(0)).and(reach.lessThan(1.0005));
    const shown = on.mul(behind).lessThan(0.5).or(inside);
    return before ? shown.or(reach.greaterThan(1)) : shown;
  })();
  const cut = new THREE.MeshBasicNodeMaterial();
  Object.assign(cut, { depthFunc: THREE.AlwaysDepth, fog: false });
  cut.colorNode = vec3(0); cut.depthNode = float(1);
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0), cut);
  hole.renderOrder = 10; hole.frustumCulled = false; hole.visible = false;
  return {
    object: hole, through,
    /** Cuts the hole at a door, or closes it. */
    set(door: THREE.Vector3 | null): void { on.value = door ? 1 : 0; hole.visible = door !== null; if (door) { at.value.copy(door); hole.position.copy(door); } },
  };
}
export type Portal = ReturnType<typeof buildPortal>;
