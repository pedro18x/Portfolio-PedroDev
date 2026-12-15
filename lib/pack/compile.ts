import type { Camera, Material, Mesh, Object3D, Scene, WebGLRenderer } from "three";

/**
 * Wait only for the programs this renderer owns at the time of the request.
 * A material can be disposed while three's compileAsync is still polling it.
 * A shared queue of those promises could block even the next canvas forever.
 * The warm-up is optional: the first draw can finish linking on its own.
 */
export function linksSettled(renderer: WebGLRenderer): Promise<void> {
  const gl = renderer.getContext();
  const ext = gl.getExtension("KHR_parallel_shader_compile");
  if (!ext) return new Promise((resolve) => setTimeout(resolve, 10));

  const pending = new Set(renderer.info.programs);
  const deadline = performance.now() + 2000;
  return new Promise((resolve) => {
    const poll = () => {
      if (gl.isContextLost() || performance.now() >= deadline) return resolve();
      for (const entry of pending) {
        // Three clears the handle when it disposes a program.
        const program = entry.program as WebGLProgram | undefined;
        if (!program || gl.getProgramParameter(program, ext.COMPLETION_STATUS_KHR) !== false)
          pending.delete(entry);
      }
      if (pending.size === 0) resolve();
      else setTimeout(poll, 10);
    };
    poll();
  });
}

/**
 * Request both the transparent and opaque versions before the first draw.
 * Leave each material holding the program for its original appearance.
 */
export function precompileWithFades(
  gl: WebGLRenderer,
  object: Object3D,
  camera: Camera,
  scene: Scene,
): void {
  const opaque = new Set<Material>();
  object.traverse((o) => {
    const m = (o as Mesh).material as Material | Material[] | undefined;
    for (const one of Array.isArray(m) ? m : m ? [m] : []) if (!one.transparent) opaque.add(one);
  });
  if (opaque.size) {
    opaque.forEach((m) => (m.transparent = true));
    try {
      gl.compile(object, camera, scene);
    } finally {
      opaque.forEach((m) => (m.transparent = false));
    }
  }
  gl.compile(object, camera, scene);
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
