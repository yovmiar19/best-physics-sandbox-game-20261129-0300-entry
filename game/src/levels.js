// levels.js — three levels, one canyon, three throws. Each level sets the ring
// distance, the obstacles in the way, the wind, and the thrifty par budget.
// Stars: Delivered (lantern rests in the ring, flame alive), Bright (flame >= 50%),
// Thrifty (spent at or under par).
export const LEVELS = [
  {
    id: 1, name: 'SHORT HOP', sub: 'Flat sand · ring at 25 m',
    distance: 25, par: 100, wind: 0, river: false,
    boulders: [],
    hint: 'A light pine cage flies furthest. Keep it under 100¢ for the Thrifty star.',
  },
  {
    id: 2, name: 'ROCK GARDEN', sub: 'Boulders · ring at 35 m',
    distance: 35, par: 120, wind: 0, river: false,
    boulders: [
      { x: 14, z: -2, s: 2.2 }, { x: 19, z: 3, s: 2.8 }, { x: 24, z: -4, s: 2.0 },
      { x: 28, z: 2, s: 2.4 }, { x: 11, z: 4, s: 1.6 },
    ],
    hint: 'Boulders smash pine. Iron the nose, rubber the belly — or sail over them.',
  },
  {
    id: 3, name: 'LONG GORGE', sub: 'Wind + river gap · ring at 50 m',
    distance: 50, par: 140, wind: 3, river: true,
    boulders: [ { x: 30, z: -3, s: 2.6 }, { x: 38, z: 4, s: 2.2 } ],
    hint: 'Wind pushes right at 3 m/s and the river swallows a short throw. Sailcloth helps.',
  },
];

export const BUDGET = 150; // cents per level; the HUD shows spent / 150¢
export const GRID_SIZE = 7; // 7x7x7 snap lattice, 0.5 m spacing
export const GRID_STEP = 0.5;

// Where the sling sits on the cliff top, and where each level's ring sits.
export function slingPos() { return { x: 0, y: 6.4, z: 0 }; }
export function ringPos(level) { return { x: level.distance, y: 0.4, z: 0 }; }
