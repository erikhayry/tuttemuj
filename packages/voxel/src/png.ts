// A tiny RGB image with a PNG encoder, so previews need no browser or image library.
import { crc32, deflateSync } from "node:zlib";

export class Image {
  readonly px: Uint8Array;
  constructor(
    readonly w: number,
    readonly h: number,
    background: readonly [number, number, number],
  ) {
    this.px = new Uint8Array(w * h * 3);
    for (let i = 0; i < w * h; i++) this.px.set(background, i * 3);
  }
  put(x: number, y: number, rgb: readonly [number, number, number]): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px.set(rgb, (y * this.w + x) * 3);
  }
  /** Fill a convex polygon (screen pixels). */
  fill(
    points: ReadonlyArray<readonly [number, number]>,
    rgb: readonly [number, number, number],
  ): void {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        let pos = 0;
        let neg = 0;
        for (let i = 0; i < points.length; i++) {
          const [ax, ay] = points[i] as readonly [number, number];
          const [bx, by] = points[(i + 1) % points.length] as readonly [number, number];
          const c = (bx - ax) * (y + 0.5 - ay) - (by - ay) * (x + 0.5 - ax);
          if (c > 0) pos++;
          else if (c < 0) neg++;
        }
        if (pos === 0 || neg === 0) this.put(x, y, rgb);
      }
  }
  toPng(): Buffer {
    const raw = Buffer.alloc((this.w * 3 + 1) * this.h);
    for (let y = 0; y < this.h; y++)
      Buffer.from(this.px.subarray(y * this.w * 3, (y + 1) * this.w * 3)).copy(
        raw,
        y * (this.w * 3 + 1) + 1,
      );
    const chunk = (type: string, data: Buffer) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(data.length);
      const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(crc32(body));
      return Buffer.concat([len, body, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0);
    ihdr.writeUInt32BE(this.h, 4);
    ihdr.set([8, 2, 0, 0, 0], 8); // 8-bit RGB, no interlace
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", ihdr),
      chunk("IDAT", deflateSync(raw)),
      chunk("IEND", Buffer.alloc(0)),
    ]);
  }
}
