/** Exact distance from every cell to the nearest marked one, along one line at a time. */
function sweep(f: Float64Array, n: number, out: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    if (f[q] === Infinity) continue;
    let s = -Infinity;
    for (; k >= 0; k--) {
      const p = v[k];
      s = f[p] === Infinity ? -Infinity : (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p);
      if (s > z[k]) break;
    }
    k++;
    v[k] = q;
    z[k] = k ? s : -Infinity;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    out[q] = f[v[k]] + (q - v[k]) ** 2;
  }
}

/** Distance in cells to the nearest marked cell. Infinity when nothing is marked. */
export function distanceTo(mask: Uint8Array, width: number, marked = 1): Float32Array {
  const height = mask.length / width;
  const longest = Math.max(width, height);
  const [line, out] = [new Float64Array(longest), new Float64Array(longest)];
  const [v, z] = [new Int32Array(longest + 1), new Float64Array(longest + 2)];
  const result = new Float32Array(mask.length);
  for (let i = 0; i < mask.length; i++) result[i] = mask[i] === marked ? 0 : Infinity;
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) line[y] = result[y * width + x];
    sweep(line, height, out, v, z);
    for (let y = 0; y < height; y++) result[y * width + x] = out[y];
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) line[x] = result[y * width + x];
    sweep(line, width, out, v, z);
    for (let x = 0; x < width; x++) result[y * width + x] = Math.sqrt(out[x]);
  }
  return result;
}
