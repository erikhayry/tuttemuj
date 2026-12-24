// A 3D box of voxels. Each voxel holds a palette index (0 = empty), like MagicaVoxel.
export class Grid {
  readonly cells: Uint8Array;
  readonly colors: Array<string> = [];
  constructor(
    readonly w: number,
    readonly d: number,
    readonly h: number,
  ) {
    this.cells = new Uint8Array(w * d * h);
  }
  /** Palette index for a colour, added on first use (1-based, max 255). */
  color(hex: string): number {
    const i = this.colors.indexOf(hex);
    if (i >= 0) return i + 1;
    if (this.colors.length >= 255) throw new Error("palette full");
    this.colors.push(hex);
    return this.colors.length;
  }
  get(x: number, y: number, z: number): number {
    if (x < 0 || y < 0 || z < 0 || x >= this.w || y >= this.d || z >= this.h) return 0;
    return this.cells[(z * this.d + y) * this.w + x] ?? 0;
  }
  set(x: number, y: number, z: number, hex: string): void {
    if (x < 0 || y < 0 || z < 0 || x >= this.w || y >= this.d || z >= this.h) return;
    this.cells[(z * this.d + y) * this.w + x] = this.color(hex);
  }
  /** A voxel that can be seen: it has at least one empty neighbour. Hidden ones are skipped on export. */
  visible(x: number, y: number, z: number): boolean {
    return (
      this.get(x, y, z) !== 0 &&
      (this.get(x - 1, y, z) === 0 ||
        this.get(x + 1, y, z) === 0 ||
        this.get(x, y - 1, z) === 0 ||
        this.get(x, y + 1, z) === 0 ||
        this.get(x, y, z - 1) === 0 ||
        this.get(x, y, z + 1) === 0)
    );
  }
}
