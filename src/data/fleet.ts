export type VehicleKind = 'sedan' | 'hatch' | 'suv' | 'pickup' | 'van' | 'bus' | 'truck';

/** How common each kind is, and the colours it comes in. */
export const FLEET: Record<VehicleKind, { share: number; paint: string[]; length: number }> = (() => {
  const everyday = ['#f4f2ee', '#f4f2ee', '#2f3742', '#1f2329', '#9aa3ab', '#c9ced2', '#c8483f', '#4e7fa6', '#e0a24a', '#6f8f6c', '#7a6aa0', '#df7f98']; // prettier-ignore
  const work = ['#f6f4ef', '#f6f4ef', '#e8e2d2', '#3d5f80', '#d98b4a'];
  return {
    sedan: { share: 0.32, paint: everyday, length: 0.36 },
    hatch: { share: 0.2, paint: [...everyday, '#58b6b4', '#f0c65a'], length: 0.3 },
    suv: { share: 0.22, paint: everyday, length: 0.37 },
    pickup: { share: 0.12, paint: everyday, length: 0.42 },
    van: { share: 0.07, paint: work, length: 0.4 },
    bus: { share: 0.025, paint: ['#f3efe6', '#57a8b0', '#ef8fa8'], length: 0.9 },
    truck: { share: 0.045, paint: ['#c8483f', '#3d5f80', '#f4f2ee', '#2f3742', '#e0a24a'], length: 1.04 },
  };
})();
