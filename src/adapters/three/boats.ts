import { BufferGeometry, CylinderGeometry, Float32BufferAttribute } from 'three';
import { box, merge, part } from './geometry-kit';

/* Boats point towards +x. Sizes are in map units, where 0.0725 is a metre. */

/** A hull drawn through a few sections: position along the boat, half width at deck and waterline, deck height. */
function hull(
  sections: [x: number, deck: number, water: number, height: number][],
  color: string,
  deckColor = '#efe6d4',
) {
  // prettier-ignore
  const side: number[] = [];
  const top: number[] = [];
  for (let i = 0; i + 1 < sections.length; i++) {
    const [[ax, ad, aw, ah], [bx, bd, bw, bh]] = [sections[i], sections[i + 1]];
    for (const s of [-1, 1]) {
      const [a, b, c, d] = [[ax, ah, ad * s], [bx, bh, bd * s], [ax, -0.02, aw * s], [bx, -0.02, bw * s]]; // prettier-ignore
      side.push(...(s < 0 ? [a, b, c, c, b, d] : [a, c, b, b, c, d]).flat());
    }
    const [p, q, r, t] = [[ax, ah, -ad], [ax, ah, ad], [bx, bh, -bd], [bx, bh, bd]]; // prettier-ignore
    top.push(...[p, q, r, r, q, t].flat());
  }
  const [x, d, w, h] = sections[0];
  side.push(x, h, -d, x, -0.02, -w, x, h, d, x, h, d, x, -0.02, -w, x, -0.02, w);
  return [
    { v: side, c: color },
    { v: top, c: deckColor },
  ].map(({ v, c }) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return part(g, c);
  });
}
const GLASS = '#2f414e';

const MODELS = {
  speedboat: () => [...hull([[-0.28, 0.085, 0.06, 0.055], [0, 0.09, 0.06, 0.06], [0.2, 0.055, 0.02, 0.072], [0.32, 0, 0, 0.08]], '#ffffff'), box(0.015, 0.05, 0.13, 0.05, 0.062, 0, GLASS), box(0.12, 0.022, 0.11, -0.12, 0.05, 0, '#e9788f'), box(0.06, 0.05, 0.05, -0.3, 0.03, 0, '#3a3f46')],
  cruiser: () => [...hull([[-0.5, 0.15, 0.12, 0.1], [0, 0.16, 0.12, 0.11], [0.34, 0.11, 0.04, 0.13], [0.58, 0, 0, 0.15]], '#ffffff'), box(0.5, 0.085, 0.2, -0.08, 0.11, 0, '#fbfaf6'), box(0.47, 0.035, 0.208, -0.07, 0.145, 0, GLASS), box(0.26, 0.055, 0.15, -0.12, 0.195, 0, '#fbfaf6'), box(0.2, 0.03, 0.156, -0.08, 0.212, 0, GLASS), box(0.2, 0.01, 0.16, -0.14, 0.265, 0, '#f6f6f2')],
  yacht: () => [...hull([[-1.15, 0.27, 0.22, 0.2], [0, 0.3, 0.24, 0.21], [0.8, 0.2, 0.08, 0.25], [1.35, 0, 0, 0.3]], '#ffffff'), box(1.4, 0.14, 0.42, -0.2, 0.21, 0, '#fbfaf6'), box(1.32, 0.05, 0.43, -0.18, 0.265, 0, GLASS), box(0.95, 0.12, 0.34, -0.28, 0.35, 0, '#fbfaf6'), box(0.88, 0.045, 0.35, -0.25, 0.395, 0, GLASS), box(0.5, 0.1, 0.26, -0.3, 0.47, 0, '#fbfaf6'), box(0.04, 0.2, 0.04, -0.35, 0.57, 0, '#dfe3e6'), box(0.26, 0.02, 0.22, -0.92, 0.205, 0, '#6fc3d4')],
  sailboat: () => [...hull([[-0.4, 0.085, 0.05, 0.07], [0, 0.115, 0.07, 0.075], [0.28, 0.07, 0.02, 0.085], [0.46, 0, 0, 0.1]], '#ffffff'), box(0.3, 0.04, 0.12, -0.06, 0.075, 0, '#f4efe4'), box(0.012, 1.1, 0.012, 0.06, 0.07, 0, '#d9dde0'), box(0.4, 0.014, 0.014, -0.14, 0.17, 0, '#d9dde0'), ...sails()],
  trawler: () => [...hull([[-0.6, 0.17, 0.14, 0.11], [0, 0.18, 0.14, 0.12], [0.4, 0.13, 0.05, 0.16], [0.66, 0, 0, 0.2]], '#4c7f94', '#c9a878'), box(0.24, 0.2, 0.22, 0.18, 0.12, 0, '#f4efe4'), box(0.25, 0.06, 0.228, 0.18, 0.23, 0, GLASS), box(0.28, 0.014, 0.26, 0.18, 0.32, 0, '#d9705a'), ...[-1, 1].map((s) => part(new CylinderGeometry(0.008, 0.008, 0.7, 5).rotateX(s * 0.7).translate(-0.12, 0.4, s * 0.2), '#e7e2d6')), box(0.2, 0.06, 0.16, -0.36, 0.12, 0, '#9b7a55')],
}; // prettier-ignore
function sails() {
  const g = new BufferGeometry();
  // A mainsail behind the mast and a jib in front, each with a little belly.
  g.setAttribute('position', new Float32BufferAttribute([0.05, 0.2, 0, -0.33, 0.2, 0.05, 0.05, 1.12, 0, 0.07, 0.16, 0, 0.07, 0.98, 0, 0.43, 0.13, 0.035], 3)); // prettier-ignore
  g.computeVertexNormals();
  return [part(g, '#fbf7ec')];
}
export type BoatKind = keyof typeof MODELS;
export const boatModel = (kind: BoatKind) => merge(MODELS[kind]());
/** From further away: the hull, and the first things standing on it. */
export const distantBoat = (kind: BoatKind) => {
  const parts = MODELS[kind]();
  return merge(kind === 'sailboat' ? parts : parts.slice(0, 5));
};

/** White water spreading out behind a boat. */
export function wakeModel() {
  const g = new BufferGeometry();
  const v = [-0.3, 0, 0.09, -0.3, 0, 0.02, -2.6, 0, 0.5, -2.6, 0, 0.5, -0.3, 0, 0.02, -2.3, 0, 0.33, -0.3, 0, -0.02, -0.3, 0, -0.09, -2.6, 0, -0.5, -0.3, 0, -0.02, -2.6, 0, -0.5, -2.3, 0, -0.33, -0.25, 0, 0.07, -0.25, 0, -0.07, -1.7, 0, 0]; // prettier-ignore
  g.setAttribute('position', new Float32BufferAttribute(v, 3));
  g.setAttribute('normal', new Float32BufferAttribute(Array.from({ length: 15 }, () => [0, 1, 0]).flat(), 3));
  return part(g, '#f2faff');
}
