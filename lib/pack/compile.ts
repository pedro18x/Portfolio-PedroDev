import type { Camera, Object3D, Scene, WebGLRenderer } from "three";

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
  if (gl.extensions.has("KHR_parallel_shader_compile"))
    return gl.compileAsync(object, camera, scene);
  gl.compile(object, camera, scene);
  return new Promise((resolve) => setTimeout(resolve, 10));
}
