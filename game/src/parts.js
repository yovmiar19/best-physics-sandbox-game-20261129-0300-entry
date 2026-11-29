// parts.js — the four buildable parts. Every behaviour the player can predict
// lives here: cost, mass, how much strain it takes before it snaps, and how it looks.
// Pine is cheap and light but brittle; iron is strong and heavy; rubber never snaps
// and soaks up hits; sailcloth is a drag panel that slows the fall.
export const PARTS = {
  pine:   { key: 'pine',   label: 'PINE',   cost: 5,  mass: 0.6, breakStrain: 0.08, color: 0xD9B27C, dark: 0x8A6B3F, radius: 0.045, springy: 0,    damp: 0.02 },
  iron:   { key: 'iron',   label: 'IRON',   cost: 15, mass: 1.8, breakStrain: 0.25, color: 0x4A4E55, dark: 0x2A2D33, radius: 0.05,  springy: 0,    damp: 0.01 },
  rubber: { key: 'rubber', label: 'RUBBER', cost: 10, mass: 1.0, breakStrain: Infinity, color: 0x222222, dark: 0x111111, radius: 0.085, springy: 0.35, damp: 0.25 },
  sail:   { key: 'sail',   label: 'SAIL',   cost: 12, mass: 0.4, breakStrain: Infinity, color: 0xF2E6CC, dark: 0xC9B98F, radius: 0.02,  springy: 0,    damp: 0.05, drag: 1.6 },
};

export const PART_ORDER = ['pine', 'iron', 'rubber', 'sail'];

// A strut is a beam between two lattice joints. `broken` halves are spawned by breakage.js.
export function makeStrut(id, a, b, kind) {
  const def = PARTS[kind];
  return {
    id, a, b, kind, def,
    rest: Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z),
    strain: 0, broken: false, born: 0,
  };
}

// Strain tint: at rest a strut shows its own material colour; as strain nears the
// breaking point it warms toward yellow, then red — so the player can predict the snap.
export function strainColor(baseHex, strain, breakStrain) {
  const base = [((baseHex >> 16) & 255) / 255, ((baseHex >> 8) & 255) / 255, (baseHex & 255) / 255];
  const t = breakStrain === Infinity ? 0 : Math.min(1, strain / (breakStrain * 0.9));
  const lerp = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
  if (t < 0.6) return lerp(base, [0.95, 0.8, 0.15], (t / 0.6) * 0.6);
  return lerp([0.95, 0.8, 0.15], [0.95, 0.15, 0.05], (t - 0.6) / 0.4);
}
