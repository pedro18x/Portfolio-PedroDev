import type { Camera, Material, Mesh, Object3D, Scene, WebGLRenderer } from "three";

/**
 * Links an object's shader programs ahead of its first draw. Three's
 * `compileAsync` asks for KHR_parallel_shader_compile through its warning
 * accessor, so a browser without the extension (software renderers among
 * them) printed a notice on every visit. There, three's own path is the
 * plain compile and a 10 ms timer: take it directly.
 */
export function precompile(
  gl: WebGLRenderer,
  object: Object3D,
  camera: Camera,
  scene: Scene,
): Promise<unknown> {
  const linked: Promise<unknown> = gl.extensions.has("KHR_parallel_shader_compile")
    ? gl.compileAsync(object, camera, scene)
    : (gl.compile(object, camera, scene), new Promise((resolve) => setTimeout(resolve, 10)));
  const settled = linked.catch(() => {});
  pending.add(settled);
  settled.then(() => pending.delete(settled));
  return linked;
}

const pending = new Set<Promise<unknown>>();

/**
 * Resolves once every link asked for so far has finished. The driver takes
 * them one after another, and anything drawn meanwhile waits its turn behind
 * them (the shadow pass's own small program waited 0.4 s on the entrance's
 * first frame, behind links nobody needed yet): the scene is first drawn
 * when the queue is empty.
 */
export function linksSettled(): Promise<unknown> {
  return Promise.all([...pending]);
}

/**
 * `precompile`, and each opaque material's see-through twin with it. A
 * material that fades (a card rising out of the pack, a card set aside) is
 * a different program from the same material opaque, and that twin used to
 * be linked on the frame the fade began: three programs in the middle of
 * the opening, a third of a second each at a quarter of this machine's
 * speed. The twins are requested first and the object as it stands last, so
 * each material is left holding the program it draws with now.
 */
export function precompileWithFades(
  gl: WebGLRenderer,
  object: Object3D,
  camera: Camera,
  scene: Scene,
): Promise<unknown> {
  const opaque = new Set<Material>();
  object.traverse((o) => {
    const m = (o as Mesh).material as Material | Material[] | undefined;
    for (const one of Array.isArray(m) ? m : m ? [m] : []) if (!one.transparent) opaque.add(one);
  });
  if (!opaque.size) return precompile(gl, object, camera, scene);
  opaque.forEach((m) => (m.transparent = true));
  // Requesting the programs is synchronous; only the wait for them is not.
  const twins = precompile(gl, object, camera, scene);
  opaque.forEach((m) => (m.transparent = false));
  return Promise.all([twins, precompile(gl, object, camera, scene)]);
}

/**
 * Calls `then` once the GPU has finished everything asked of it so far.
 * Issuing a frame is not drawing it: the commands queue, and a program's
 * first draw is when the driver builds its pipeline (0.35 s for the first
 * frame here). Announced straight after issuing that frame, the entrance
 * began while the GPU was still on it and stalled a few frames in. A fence
 * is polled, never waited on: the page keeps running meanwhile. Without
 * fences (WebGL 1), or after four seconds, it goes ahead.
 */
export function whenDrawn(gl: WebGLRenderer, then: () => void): void {
  const c = gl.getContext() as WebGL2RenderingContext;
  const sync =
    typeof c.fenceSync === "function" ? c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
  if (!sync) return then();
  c.flush();
  const since = performance.now();
  const poll = () => {
    const done =
      c.isContextLost() ||
      c.getSyncParameter(sync, c.SYNC_STATUS) === c.SIGNALED ||
      performance.now() - since > 4000;
    if (!done) return void setTimeout(poll, 8);
    c.deleteSync(sync);
    then();
  };
  setTimeout(poll, 0);
}
