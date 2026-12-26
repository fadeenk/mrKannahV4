import { NoToneMapping, PCFShadowMap, type Camera, type Object3D, type RenderTarget, type Scene } from "three";
import { WebGPURenderer } from "three/webgpu";

export type Backend = "webgpu" | "webgl2";

export async function createRenderer(canvas: HTMLCanvasElement, forceWebGL: boolean): Promise<WebGPURenderer> {
  const renderer = new WebGPURenderer({
    canvas,
    forceWebGL,
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
    reversedDepthBuffer: true,
  });
  await renderer.init();
  makeStoppable(renderer);
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}

export function backendOf(renderer: WebGPURenderer): Backend {
  return (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true ? "webgpu" : "webgl2";
}

const never = (): Promise<never> => new Promise(() => undefined);

const stopped = new WeakSet<WebGPURenderer>();

function makeStoppable(renderer: WebGPURenderer): void {
  type Pause = () => Promise<void>;
  const { _nodes: nodes, backend } = renderer as unknown as {
    _nodes?: { getForRenderAsync?: (object: unknown, pause?: Pause) => Promise<unknown> };
    backend: { _completeCompile?: (...about: unknown[]) => void };
  };
  const complete = backend._completeCompile;
  if (complete) {
    backend._completeCompile = (...about) => {
      if (!stopped.has(renderer)) complete.apply(backend, about);
    };
  }
  const build = nodes?.getForRenderAsync;
  if (!nodes || !build) return;
  nodes.getForRenderAsync = (object, pause) => {
    if (stopped.has(renderer)) return never();
    if (!pause) return build.call(nodes, object);
    return build.call(nodes, object, async () => {
      await pause();
      if (stopped.has(renderer)) await never();
    });
  };
}

export async function disposeRenderer(renderer: WebGPURenderer): Promise<void> {
  stopped.add(renderer);
  const { gl } = renderer.backend as { gl?: WebGL2RenderingContext };
  await renderer.dispose();
  if (gl && !gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
}

export async function compileInto(
  target: RenderTarget,
  renderer: WebGPURenderer,
  root: Object3D,
  camera: Camera,
  scene: Scene,
): Promise<void> {
  if (stopped.has(renderer)) return never();
  const culled: Object3D[] = [];
  root.traverse((o) => {
    if (o.frustumCulled) culled.push(o);
    o.frustumCulled = false;
  });
  renderer.setRenderTarget(target);
  const compiled = renderer.compileAsync(root, camera, scene);
  renderer.setRenderTarget(null);
  for (const o of culled) o.frustumCulled = true;
  await compiled;
}

type Compiled = { getForRender(object: unknown, waiting?: { push(done: Promise<void>): void }): void };

export function compileAside(renderer: WebGPURenderer): void {
  const { _pipelines: pipelines } = renderer as unknown as {
    _pipelines?: Compiled & { updateForRender(object: unknown): void };
  };
  if (!pipelines?.updateForRender || !pipelines.getForRender) return;
  const nobodyWaits = { push: () => undefined };
  pipelines.updateForRender = (object) => pipelines.getForRender(object, nobodyWaits);
}

export async function allDrawn(renderer: WebGPURenderer): Promise<void> {
  const { device } = renderer.backend as { device?: { queue: { onSubmittedWorkDone: () => Promise<void> } } };
  await device?.queue.onSubmittedWorkDone();
}
