export type Sign = 'helipad' | 'police' | 'hospital';

/**
 * Tells the cream signs on the map apart: a solid shield is a police station, a cross in a square is a
 * hospital, and an H in a ring is a helipad. Cells count from the middle of the sign. Null for anything else.
 */
export function readSign(
  isCream: (x: number, y: number) => boolean,
  width: number,
  height: number,
): Sign | null {
  // prettier-ignore
  const shareOf = (halfWidth: number, halfHeight: number) => {
    let filled = 0;
    for (let y = -halfHeight; y < halfHeight; y++)
      for (let x = -halfWidth; x < halfWidth; x++) if (isCream(x, y)) filled++;
    return filled / (4 * halfWidth * halfHeight);
  };
  const share = shareOf(width >> 1, height >> 1);
  if (width < 13 || width > 40 || Math.abs(width - height) > 8) return null;
  if (shareOf(4, 4) > 0.9) return share < 0.6 ? 'police' : null;
  if (share < 0.14 || share > 0.42) return null;
  // Both bars of a cross are the same length. An H only has a bar across its middle.
  const run = (dx: number, dy: number) => {
    let [best, length] = [0, 0];
    for (const side of [-1, 0, 1])
      for (let k = -12; k <= 12; k++) {
        length = k > -12 && isCream(dx * k + dy * side, dy * k + dx * side) ? length + 1 : 0;
        best = Math.max(best, length);
      }
    return best;
  };
  const [across, down] = [run(1, 0), run(0, 1)];
  if (width < 30 && across > 6 && down > 6 && Math.abs(across - down) < 3) return 'hospital';
  return width >= 20 && height >= 20 ? 'helipad' : null;
}
