// The files the city reads its models from (components/city/engine/models.ts reads them), packed with gzip whatever the
// server does: how long the description is, the description, then the lists of numbers it names, one after the other.
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';

/** `lists`: name to [typed array, numbers per row]. They are kept as steps from row to row, column by column, low bytes first, which packs far better. */
export function pack(file, about, lists) {
  const at = {}, chunks = [];
  let size = 0;
  for (const [name, [a, width]] of Object.entries(lists)) {
    const steps = a.map((v, i) => (i < width ? v : v - a[i - width])), raw = new Uint8Array(steps.buffer), B = a.BYTES_PER_ELEMENT, rows = a.length / width, out = Buffer.alloc(raw.length);
    for (let c = 0, k = 0; c < width; c++) for (let b = 0; b < B; b++) for (let i = 0; i < rows; i++) out[k++] = raw[(i * width + c) * B + b];
    at[name] = [size, a.length, width];
    size += out.length;
    chunks.push(out);
  }
  const head = Buffer.from(JSON.stringify({ ...about, lists: at })), n = Buffer.alloc(4);
  n.writeUInt32LE(head.length);
  fs.writeFileSync(file, gzipSync(Buffer.concat([n, head, ...chunks]), { level: 9 }));
}

/** To a multiple of 2 to the power of 16 - `bits`: digits nobody can see would only make the file bigger. */
const whole = (v, max, bits) => Math.round((v * max) / 2 ** (16 - bits)) * 2 ** (16 - bits);
/** Numbers as whole ones: 0..1 in 16 bits, -1..1 in 8 or 16. */
export const u16 = (v, bits = 16) => Math.max(0, Math.min(65535, whole(v, 65535, bits)));
export const i16 = (v, bits = 16) => Math.max(-32767, Math.min(32767, whole(v, 32767, bits)));
export const i8 = (v) => Math.round(v * 127);
