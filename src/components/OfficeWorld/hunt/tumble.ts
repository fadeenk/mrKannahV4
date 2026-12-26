import { Matrix4, Quaternion, Vector3, type Vector4 } from "three";

const front = new Vector3();
const right = new Vector3();
const up = new Vector3();
const top = new Vector3();
const basis = new Matrix4();
const turn = new Quaternion();

/** The upright frame of a face, as the shader of the balls makes it: `right` and `up` for `front`. */
function frame(): void {
  right.set(front.z, 0, -front.x);
  if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
  right.normalize();
  up.crossVectors(front, right);
}

/**
 * Turns the face of a ball the way it rolled. `aimed` 0 to 1 brings it to the direction it had, with the stars
 * upright. Returns how far the stars lean from upright, radians.
 */
export function tumble(face: Vector4, rolled: Quaternion, aimed: number): number {
  front.set(face.x, face.y, face.z);
  frame();
  turn.setFromRotationMatrix(basis.makeBasis(right, up, front));
  turn.slerpQuaternions(rolled, turn, aimed);
  front.set(0, 0, 1).applyQuaternion(turn);
  frame();
  face.set(front.x, front.y, front.z, face.w);
  top.set(0, 1, 0).applyQuaternion(turn);
  return Math.atan2(top.dot(right), top.dot(up));
}
