import { execFile } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import { promisify } from "node:util";

const run = promisify(execFile);

/**
 * A 64-bit difference hash ("dHash", #273) of an image file, as 16 hex characters. The image is
 * shrunk to 9×8 grey pixels with macOS `sips`; each bit says whether a pixel is brighter than its
 * right-hand neighbour. Copies saved under another name, re-encoded or resized, get the same or a
 * near hash, while the hash says nothing about what the picture shows: a derived fact, not the image.
 * Runs on the temporary JPEG before `images:describe-save` deletes it.
 */
export async function dHash(file: string): Promise<string> {
  const bmp = `${file}.dhash.bmp`;
  try {
    // `-z` is height then width.
    await run("sips", ["-s", "format", "bmp", "-z", "8", "9", file, "--out", bmp]);
    return hashPixels(greyPixels(await readFile(bmp)));
  } finally {
    await rm(bmp, { force: true });
  }
}

/** Grey values row by row, top first, from an uncompressed 24- or 32-bit BMP (BGR byte order). */
function greyPixels(b: Buffer): number[][] {
  const offset = b.readUInt32LE(10);
  const width = b.readInt32LE(18);
  const height = b.readInt32LE(22); // negative: rows are stored top first
  const bytesPerPixel = b.readUInt16LE(28) / 8;
  if (bytesPerPixel !== 3 && bytesPerPixel !== 4) throw new Error("unexpected BMP format");
  const rowBytes = Math.ceil((width * bytesPerPixel) / 4) * 4;
  const rows = Math.abs(height);
  return Array.from({ length: rows }, (_, y) => {
    const start = offset + (height < 0 ? y : rows - 1 - y) * rowBytes;
    return Array.from({ length: width }, (_, x) => {
      const p = start + x * bytesPerPixel;
      return 0.114 * (b[p] ?? 0) + 0.587 * (b[p + 1] ?? 0) + 0.299 * (b[p + 2] ?? 0);
    });
  });
}

function hashPixels(rows: number[][]): string {
  let bits = 0n;
  for (const row of rows)
    for (let x = 0; x + 1 < row.length; x++)
      bits = (bits << 1n) | ((row[x] ?? 0) > (row[x + 1] ?? 0) ? 1n : 0n);
  return bits.toString(16).padStart(16, "0");
}

/** How many of the 64 bits differ between two dHashes. */
export function hashDistance(a: string, b: string): number {
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  for (; x > 0n; x >>= 1n) n += Number(x & 1n);
  return n;
}
