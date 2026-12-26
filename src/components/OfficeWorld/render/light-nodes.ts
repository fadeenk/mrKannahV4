import { LightingNode, type Node, type NodeBuilder } from "three/webgpu";
import {
  cameraWorldMatrix,
  clearcoatNormalView,
  clearcoatRoughness,
  float,
  normalView,
  positionViewDirection,
  roughness,
  vec3,
} from "three/tsl";

type V3 = Node<"vec3">;
type F = Node<"float">;

type LightingContext = { irradiance: V3; radiance: V3; lightingModel: { clearcoatRadiance?: V3 | null } };

/** Adds light that a surface scatters evenly, in the unit three expects (irradiance). */
export class DiffuseLightNode extends LightingNode {
  static get type(): string {
    return "DiffuseLightNode";
  }

  constructor(private readonly light: V3) {
    super();
  }

  setup(builder: NodeBuilder): undefined {
    (builder.context as LightingContext).irradiance.addAssign(this.light);
    return undefined;
  }
}

/** Adds what a surface mirrors. `sample` gets a world direction and a roughness. */
export class ReflectedLightNode extends LightingNode {
  static get type(): string {
    return "ReflectedLightNode";
  }

  constructor(
    private readonly sample: (direction: V3, rough: F) => V3,
    private readonly occlusion: F = float(1),
  ) {
    super();
  }

  setup(builder: NodeBuilder): undefined {
    const context = builder.context as LightingContext;
    // As in three's EnvironmentNode: a rough surface gathers light around its normal, not its mirror direction.
    const seen = (normal: V3, rough: F): V3 => {
      const direction = rough.pow4().mix(positionViewDirection.negate().reflect(normal), normal).normalize();
      return this.sample(vec3(direction.transformDirection(cameraWorldMatrix)), rough).mul(this.occlusion);
    };
    context.radiance.addAssign(seen(vec3(normalView), float(roughness)));
    context.lightingModel.clearcoatRadiance?.addAssign(seen(vec3(clearcoatNormalView), float(clearcoatRoughness)));
    return undefined;
  }
}
