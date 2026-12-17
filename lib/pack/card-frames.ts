/**
 * The six local MP4 prints are silent, single-track AVC loops at 30 fps.
 * Read their sample tables directly so touch devices can paint frames
 * without handing playback to the system player. A different export falls
 * back to the printed illustration. The asset tests cover every loop.
 */
export function indexPrint(data: ArrayBuffer) {
  const view = new DataView(data);
  const read = (at: number) => view.getUint32(at);
  const box = (name: string, start = 0, limit = data.byteLength) => {
    const id = name.split("").reduce((n, c) => n * 256 + c.charCodeAt(0), 0);
    for (let i = start; i + 8 <= limit; ) {
      const size = read(i);
      if (size < 8 || i + size > limit) break;
      if (read(i + 4) === id) return { start: i + 8, end: i + size };
      i += size;
    }
    throw new Error("Missing print box " + name);
  };
  let table = box("moov");
  for (const key of ["trak", "mdia", "minf", "stbl"]) table = box(key, table.start, table.end);
  const field = (name: string) => box(name, table.start, table.end).start;
  const entry = box("avc1", field("stsd") + 8, table.end);
  const avc = box("avcC", entry.start + 78, entry.end);
  const description = new Uint8Array(data, avc.start, avc.end - avc.start);
  const codec =
    "avc1." +
    Array.from(description.subarray(1, 4), (b) => b.toString(16).padStart(2, "0")).join("");
  const sizes = field("stsz"),
    offsets = field("ctts");
  const times = field("stts"),
    keys = field("stss");
  const count = read(sizes + 8),
    step = read(times + 12);
  const body = box("mdat");
  if (
    read(field("stco") + 8) !== body.start ||
    read(keys + 4) !== 1 ||
    read(keys + 8) !== 1 ||
    read(times + 4) !== 1 ||
    read(times + 8) !== count ||
    !step ||
    read(sizes + 4) !== 0 ||
    !count ||
    count > 900
  )
    throw new Error("Unexpected print layout");

  // The B frames arrive in decode order. Keep their original presentation times.
  const samples = [];
  let pos = body.start;
  for (let run = 0; run < read(offsets + 4); run++) {
    const n = read(offsets + 8 + run * 8);
    const delay = read(offsets + 12 + run * 8) / step;
    if (n + samples.length > count) throw new Error("Unexpected print length");
    for (let j = 0; j < n; j++) {
      const size = read(sizes + 12 + 4 * samples.length);
      samples.push({ tick: samples.length + delay, bytes: new Uint8Array(data, pos, size) });
      pos += size;
    }
  }
  if (pos !== body.end || samples.length !== count) throw new Error("Incomplete print");
  return { config: { codec, description }, samples };
}

/** The caller owns each presented frame. Only the visible print has a decoder. */
export function animatePrint(url: string, present: (frame: VideoFrame) => void) {
  const request = new AbortController();
  let decoder: VideoDecoder | undefined;
  let timer: ReturnType<typeof setTimeout>;
  const stop = () => {
    request.abort();
    clearTimeout(timer);
    if (decoder && decoder.state !== "closed") decoder.close();
  };
  const start = async () => {
    if (typeof VideoDecoder === "undefined") return;
    const response = await fetch(url, { signal: request.signal });
    if (!response.ok) return;
    const data = await response.arrayBuffer();
    if (request.signal.aborted) return;
    const { config, samples } = indexPrint(data);
    decoder = new VideoDecoder({ output: present, error: stop });
    decoder.configure(config);
    let tick = 0;
    let due = performance.now();
    const next = () => {
      if (!decoder || decoder.state !== "configured") return;
      if (decoder.decodeQueueSize < 3) {
        const i = tick % samples.length;
        const sample = samples[i];
        decoder.decode(
          new EncodedVideoChunk({
            type: i === 0 ? "key" : "delta",
            timestamp: Math.round(((tick - i + sample.tick) * 1e6) / 30),
            data: sample.bytes,
          }),
        );
        tick++;
      }
      // Keep time across laps without bursting through missed frames on a busy phone.
      const now = performance.now();
      due = Math.max(now, due + 1000 / 30);
      timer = setTimeout(next, due - now);
    };
    next();
  };
  void start().catch(stop);
  return stop;
}
