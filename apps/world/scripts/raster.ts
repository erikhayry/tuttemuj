/** Small rasterisers over a flat cell array (row 0 = south). Points are in cell units. */

export type Pt = readonly [number, number];

export class Raster {
  readonly cells: Uint16Array;
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.cells = new Uint16Array(width * height);
  }

  set(x: number, y: number, v: number) {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height) this.cells[y * this.width + x] = v;
  }

  /** Even-odd scanline fill of one ring, sampling cell centres. */
  fillPolygon(ring: ReadonlyArray<Pt>, v: number) {
    const ys = ring.map((p) => p[1]);
    const y0 = Math.max(0, Math.floor(Math.min(...ys)));
    const y1 = Math.min(this.height - 1, Math.ceil(Math.max(...ys)));
    for (let y = y0; y <= y1; y++) {
      const cy = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i] as Pt;
        const b = ring[(i + 1) % ring.length] as Pt;
        if (a[1] <= cy !== b[1] <= cy)
          xs.push(a[0] + ((cy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const from = Math.max(0, Math.ceil((xs[k] as number) - 0.5));
        const to = Math.min(this.width - 1, Math.floor((xs[k + 1] as number) - 0.5));
        for (let x = from; x <= to; x++) this.cells[y * this.width + x] = v;
      }
    }
  }

  /** Thick line: stamps a square of `radius` cells at every step along each segment. */
  strokeLine(line: ReadonlyArray<Pt>, radius: number, v: number) {
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, ay] = line[i] as Pt;
      const [bx, by] = line[i + 1] as Pt;
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
      for (let s = 0; s <= steps; s++) {
        const x = ax + ((bx - ax) * s) / steps;
        const y = ay + ((by - ay) * s) / steps;
        const r = Math.max(0, radius - 0.5);
        for (let dy = Math.floor(y - r); dy <= Math.floor(y + r); dy++)
          for (let dx = Math.floor(x - r); dx <= Math.floor(x + r); dx++) this.set(dx, dy, v);
      }
    }
  }

  /** Run-length encode as [value, count] pairs. */
  rle(): Array<[number, number]> {
    const out: Array<[number, number]> = [];
    for (const v of this.cells) {
      const last = out[out.length - 1];
      if (last && last[0] === v) last[1]++;
      else out.push([v, 1]);
    }
    return out;
  }
}
