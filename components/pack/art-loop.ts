import * as THREE from "three";
import { animatePrint } from "@/lib/pack/card-frames";

/**
 * Touch browsers can present even a detached, muted, inline video in the
 * native player. Give those devices frames directly, including on tablets
 * and when the phone rotates. Older browsers keep the full-size poster.
 */
export class ArtLoop {
  readonly texture: THREE.VideoFrameTexture | THREE.VideoTexture;
  readonly video: HTMLVideoElement | null;
  readonly events: EventTarget;
  private frame?: VideoFrame;

  constructor(
    private readonly mp4: string,
    webm: string | undefined,
    touch: boolean,
    aniso: number,
  ) {
    if (touch) {
      this.video = null;
      this.events = new EventTarget();
      this.texture = new THREE.VideoFrameTexture();
    } else {
      const video = document.createElement("video");
      this.video = video;
      this.events = video;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "none";
      video.crossOrigin = "anonymous";
      if (webm) {
        for (const [type, url] of [
          ["video/webm", webm],
          ["video/mp4", mp4],
        ]) {
          const source = document.createElement("source");
          source.type = type;
          source.src = url;
          video.appendChild(source);
        }
      } else video.src = mp4;
      this.texture = new THREE.VideoTexture(video);
    }
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = true;
    this.texture.anisotropy = Math.min(8, aniso);
  }

  get ready() {
    return this.video ? this.video.readyState >= 2 : !!this.frame;
  }

  start(invalidate: () => void) {
    const { video, texture } = this;
    if (texture instanceof THREE.VideoFrameTexture) {
      return animatePrint(this.mp4, (frame) => {
        const last = this.frame;
        this.frame = frame;
        texture.setFrame(frame);
        last?.close();
        if (!last) this.events.dispatchEvent(new Event("loadeddata"));
        invalidate();
      });
    }
    if (!video) return;
    void video.play().catch(() => {});
    const native = typeof video.requestVideoFrameCallback === "function";
    const draw = () => {
      if (video.paused) return;
      if (this.ready) invalidate();
      handle = native ? video.requestVideoFrameCallback(draw) : requestAnimationFrame(draw);
    };
    let handle = native ? video.requestVideoFrameCallback(draw) : requestAnimationFrame(draw);
    return () => {
      video.pause();
      if (native) video.cancelVideoFrameCallback(handle);
      else cancelAnimationFrame(handle);
    };
  }

  dispose() {
    this.frame?.close();
    if (this.video) {
      this.video.pause();
      this.video.removeAttribute("src");
      this.video.replaceChildren();
      this.video.load();
    }
    this.texture.dispose();
  }
}
