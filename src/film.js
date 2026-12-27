import footage from './footage.json';

const url = (i) => `/frames/${String(i).padStart(4, '0')}.webp?v=${footage.version}`;
const KEEP = 36; // decoded bitmaps held at once; all 450 would need about 2.6 GB
const PARALLEL_DECODES = 6;

// Every frame is downloaded up front as compressed WebP. A sliding window around the
// playhead is decoded off the main thread, and draw() paints from that window.
export class Film {
  last = footage.frames - 1;
  blobs = [];
  bitmaps = new Map();
  decoding = new Set();
  shown = '';

  constructor(canvas) {
    canvas.width = footage.width;
    canvas.height = footage.height;
    this.ctx = canvas.getContext('2d', { alpha: false });
  }

  async load(onProgress) {
    let next = 0, done = 0;
    const get = async (i) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch(url(i));
          if (res.ok) return await res.blob();
        } catch { /* retry */ }
      }
      return null; // draw() falls back to the nearest frame
    };
    await Promise.all(Array.from({ length: 24 }, async () => {
      while (next <= this.last) {
        const i = next++;
        this.blobs[i] = await get(i);
        onProgress(++done / (this.last + 1));
      }
    }));
  }

  async prime(frame) {
    this.request(frame);
    const t = performance.now();
    while (!this.bitmaps.has(Math.floor(frame)) && performance.now() - t < 2000) await new Promise((r) => setTimeout(r, 8));
    this.draw(frame);
  }

  request(frame, dir = 1) {
    const at = Math.round(frame);
    for (let n = 0; n < KEEP * 0.7 && this.decoding.size < PARALLEL_DECODES; n++) {
      // Reach further in the direction of travel: 0, +1, +2, -1, +3, +4, -2 ...
      const step = n === 0 ? 0 : n % 3 === 0 ? -n / 3 : n - Math.floor(n / 3);
      const i = at + step * dir;
      if (i < 0 || i > this.last || !this.blobs[i] || this.bitmaps.has(i) || this.decoding.has(i)) continue;
      this.decoding.add(i);
      createImageBitmap(this.blobs[i])
        .then((b) => this.bitmaps.set(i, b), () => { this.blobs[i] = null; })
        .finally(() => this.decoding.delete(i));
    }
    if (this.bitmaps.size > KEEP) {
      [...this.bitmaps.keys()].sort((a, b) => Math.abs(b - at) - Math.abs(a - at))
        .slice(0, this.bitmaps.size - KEEP)
        .forEach((i) => { this.bitmaps.get(i).close(); this.bitmaps.delete(i); });
    }
  }

  draw(frame, dir = 1) {
    frame = Math.max(0, Math.min(this.last, frame));
    this.request(frame, dir);
    let a = Math.floor(frame), mix = frame - a;
    if (!this.bitmaps.has(a)) {
      let best = Infinity;
      for (const i of this.bitmaps.keys()) if (Math.abs(i - frame) < Math.abs(best - frame)) best = i;
      if (best === Infinity) return;
      a = best; mix = 0;
    }
    // Blend neighbours so slow movement does not step at 15 fps.
    const b = this.bitmaps.get(a + 1);
    mix = b ? Math.round(mix * 24) / 24 : 0;
    const key = `${a}:${mix}`;
    if (key === this.shown) return;
    this.shown = key;
    this.ctx.globalAlpha = 1;
    this.ctx.drawImage(this.bitmaps.get(a), 0, 0);
    if (mix) { this.ctx.globalAlpha = mix; this.ctx.drawImage(b, 0, 0); }
  }
}
