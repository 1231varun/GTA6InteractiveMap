/** What a surface is. The shader paints each one differently. */
export const PIECE = { wall: 0, roof: 1, tiles: 2, trim: 3, helipad: 4, hull: 5 } as const;
/** What a building is used for, which decides its windows, doors and colours. */
export const STYLE = { house: 0, flats: 1, glass: 2, shop: 3, shed: 4 } as const;
/** One storey and one window bay, in map units: 3.4 m each. */
export const STOREY = 0.2465;
