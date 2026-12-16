import { BufferGeometry, CylinderGeometry, Float32BufferAttribute } from 'three';
import { box, merge, part } from './geometry-kit';

/** An airliner pointing towards +x. */
export const planeModel = () => {
  const wing = (z: number, sweep: number, span: number, chord: number, x: number, h: number) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([x + chord, h, 0, x, h, 0, x - sweep, h + 0.04, z * span, x + chord, h, 0, x - sweep, h + 0.04, z * span, x - sweep + chord * 0.4, h + 0.04, z * span], 3)); // prettier-ignore
    g.computeVertexNormals();
    return part(g, '#dfe4ea');
  };
  return merge([
    part(new CylinderGeometry(0.15, 0.15, 2.1, 14).rotateZ(Math.PI / 2).translate(0, 0.2, 0), '#ffffff'),
    part(new CylinderGeometry(0.02, 0.15, 0.42, 14).rotateZ(-Math.PI / 2).translate(1.26, 0.2, 0), '#ffffff'),
    part(new CylinderGeometry(0.15, 0.04, 0.55, 14).rotateZ(-Math.PI / 2).translate(-1.32, 0.22, 0), '#ffffff'), // prettier-ignore
    ...[-1, 1].flatMap((z) => [
      wing(z, 0.62, 1.3, 0.5, -0.05, 0.16),
      wing(z, 0.26, 0.48, 0.24, -1.45, 0.26),
      part(new CylinderGeometry(0.07, 0.07, 0.3, 10).rotateZ(Math.PI / 2).translate(0.02, 0.08, z * 0.48), '#8d97a3'), // prettier-ignore
    ]),
    box(0.34, 0.44, 0.03, -1.42, 0.3, 0, '#f2639d'),
  ]);
};
