import * as T from "three";
import type { Placement, Component } from "./parts";
import { rad } from "./vehicle";

export function positionPart(
  node: T.Object3D,
  instance: Placement,
  spec: Component,
  lift = 0,
) {
  node.position.set(instance.x, instance.y, instance.z + lift);
  node.rotation.set(
    instance.roll * rad,
    instance.pitch * rad,
    instance.yaw * rad,
  );
  if (spec.joint !== "Fixed" && spec.minimum <= spec.maximum) {
    const value = Math.max(
      spec.minimum,
      Math.min(spec.maximum, instance.displacement ?? 0),
    );
    const axis =
      spec.axis === "X"
        ? new T.Vector3(1, 0, 0)
        : spec.axis === "Y"
          ? new T.Vector3(0, 1, 0)
          : new T.Vector3(0, 0, 1);
    if (spec.joint === "Sliding") node.translateOnAxis(axis, value);
    else node.rotateOnAxis(axis, value * rad);
  }
}
