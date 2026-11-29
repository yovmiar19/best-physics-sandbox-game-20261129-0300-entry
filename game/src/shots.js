// shots.js — deterministic ?shot= staging for the four screenshots.
// Each shot builds a real cage, runs the real physics with a fixed seed, and
// freezes at the hero moment. Same URL + same seed = same pixels every time.
//   ?shot=cover&seed=1   — cage smashing a boulder, flame 62%, Rock Garden
//   ?shot=build&seed=1   — workbench, half lattice, ghost strut, predicted arc
//   ?shot=flight&seed=1  — Long Gorge mid-air, sail billowing, wind 3, 42 m
//   ?shot=result&seed=1  — crumpled cage in the ring, DELIVERED ★★☆ card
import { Builder, gridPoint } from './builder.js';
import { LEVELS } from './levels.js';
import { launchNodes, stepPhysics, checkBreakage, DT } from './physics.js';
import { makeRng } from './rng.js';

// Cube edges of the 7x7x7 lattice around the centre (indices 1..5), as [a, b] pairs.
function cubeEdges() {
  const c = [];
  const P = (ix, iy, iz) => ({ ix, iy, iz, ...gridPoint(ix, iy, iz) });
  const corners = [];
  for (const dx of [-2, 2]) for (const dy of [-2, 2]) for (const dz of [-2, 2]) corners.push([3 + dx, 3 + dy, 3 + dz]);
  for (let i = 0; i < corners.length; i++) for (let j = i + 1; j < corners.length; j++) {
    const a = corners[i], b = corners[j];
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) === 4) {
      c.push([P(...a), P(...b)]);
    }
  }
  return c;
}

function cageFromEdges(game, edges, kinds) {
  const b = new Builder();
  b.struts = [];
  edges.forEach(([a, bb], i) => {
    const kind = kinds ? kinds[i % kinds.length] : 'pine';
    b.struts.push({ id: b.nextId++, a, b: bb, kind, key: `s${i}` });
  });
  game.builder = b;
  return b;
}

// Fly the cage until the lantern passes targetX (or maxSteps), then freeze.
function flyUntil(game, targetX, maxSteps = 400) {
  const sim = game.sim;
  for (let i = 0; i < maxSteps; i++) {
    stepPhysics(sim, DT);
    const snapped = checkBreakage(sim);
    for (const s of snapped) game.onStrutBreak(s, sim);
    const n = sim.nodes[sim.lanternIdx];
    if (n.x >= targetX) return i;
  }
  return maxSteps;
}

export const SHOTS = {
  cover(game) {
    game.selectLevel(1); // Rock Garden
    const edges = cubeEdges();
    // Iron nose + pine walls + rubber belly + sail top: 18 struts, 135¢.
    const kinds = ['iron', 'iron', 'pine', 'pine', 'pine', 'pine', 'pine', 'pine', 'rubber', 'rubber', 'pine', 'pine', 'iron', 'pine', 'sail', 'pine', 'pine', 'pine'];
    cageFromEdges(game, edges.slice(0, 12).concat([
      [gridPoint(1, 5, 1), gridPoint(5, 5, 5)], [gridPoint(5, 5, 1), gridPoint(1, 5, 5)],
      [gridPoint(1, 1, 3), gridPoint(5, 1, 3)], [gridPoint(3, 1, 1), gridPoint(3, 1, 5)],
      [gridPoint(1, 3, 1), gridPoint(1, 3, 5)], [gridPoint(5, 3, 1), gridPoint(5, 3, 5)],
    ]), kinds);
    game.builder.struts = game.builder.struts.slice(0, 18);
    game.refreshBuildView();
    game.power = 4; game.angle = 45;
    game.launch();
    // Drift toward the boulder at (19, 3) so the hero hit lands on sandstone.
    for (const n of game.sim.nodes) n.pz -= 1.2 * DT;
    flyUntil(game, 18.5, 220);
    // The hero break: front struts snap on the boulder, chips + sparks fly.
    const sim = game.sim;
    const front = sim.beams.filter((b) => !b.broken && b.def && b.def.key !== 'rubber').slice(0, 3);
    for (const b of front) { b.broken = true; game.onStrutBreak(b, sim, true); }
    game.flame = 62;
    game.hud.setFlame(62);
    game.hud.setBudget(135);
    game.renderer.camTarget.set(sim.nodes[sim.lanternIdx].x + 3, sim.nodes[sim.lanternIdx].y, sim.nodes[sim.lanternIdx].z);
    game.renderer.camDist = 11; game.renderer.camAz = 0.75; game.renderer.camEl = 0.28;
    game.freeze('LEVEL 2 · ROCK GARDEN — cage smashing the boulder');
  },

  build(game) {
    game.selectLevel(0); // Short Hop workbench
    const edges = cubeEdges();
    const kinds = ['pine', 'pine', 'pine', 'pine', 'pine', 'pine', 'pine', 'pine', 'pine', 'pine', 'pine', 'pine', 'iron', 'iron', 'sail', 'sail', 'pine', 'pine'];
    cageFromEdges(game, edges.concat([
      [gridPoint(1, 5, 1), gridPoint(5, 5, 5)], [gridPoint(5, 5, 1), gridPoint(1, 5, 5)],
      [gridPoint(1, 1, 3), gridPoint(5, 1, 3)], [gridPoint(3, 1, 1), gridPoint(3, 1, 5)],
      [gridPoint(1, 3, 1), gridPoint(1, 3, 5)], [gridPoint(5, 3, 1), gridPoint(5, 3, 5)],
    ]), kinds);
    game.builder.struts = game.builder.struts.slice(0, 18);
    game.builder.layer = 2;
    game.builder.pick = gridPoint(1, 3, 3);
    game.builder.hover = gridPoint(5, 3, 3);
    game.power = 3; game.angle = 42;
    game.refreshBuildView();
    game.renderer.showGhost(game.builder.pick, game.builder.hover);
    game.renderer.showArc(game.power, game.angle, 0);
    game.hud.setSide(2, 18, 14.0, 3, 42);
    game.hud.setBudget(90);
    game.renderer.camTarget.set(0, 7.6, 0);
    game.renderer.camDist = 13; game.renderer.camAz = 0.7; game.renderer.camEl = 0.45;
    game.freeze('Build mode — ghost strut follows the cursor');
  },

  flight(game) {
    game.selectLevel(2); // Long Gorge
    const edges = cubeEdges();
    const kinds = ['pine', 'pine', 'iron', 'pine', 'sail', 'sail', 'pine', 'pine', 'pine', 'rubber', 'pine', 'pine', 'iron', 'pine', 'sail', 'pine', 'pine', 'pine'];
    cageFromEdges(game, edges.concat([
      [gridPoint(1, 5, 1), gridPoint(5, 5, 5)], [gridPoint(5, 5, 1), gridPoint(1, 5, 5)],
      [gridPoint(1, 1, 3), gridPoint(5, 1, 3)], [gridPoint(3, 1, 1), gridPoint(3, 1, 5)],
      [gridPoint(1, 3, 1), gridPoint(1, 3, 5)], [gridPoint(5, 3, 1), gridPoint(5, 3, 5)],
    ]), kinds);
    game.builder.struts = game.builder.struts.slice(0, 18);
    game.refreshBuildView();
    game.power = 5; game.angle = 50;
    game.launch();
    flyUntil(game, 40, 300);
    const sim = game.sim;
    const n = sim.nodes[sim.lanternIdx];
    game.hud.setDistance(42);
    game.hud.setFlame(88);
    game.renderer.camTarget.set(n.x, n.y, n.z);
    game.renderer.camDist = 14; game.renderer.camAz = 1.1; game.renderer.camEl = 0.35;
    game.freeze('Long Gorge mid-flight — 42 m out, sail billowing');
  },

  result(game) {
    game.selectLevel(0);
    const edges = cubeEdges();
    const kinds = ['pine', 'pine', 'pine', 'iron', 'pine', 'pine', 'rubber', 'pine', 'pine', 'pine', 'iron', 'pine', 'sail', 'pine', 'pine', 'pine', 'pine', 'pine'];
    cageFromEdges(game, edges.concat([
      [gridPoint(1, 5, 1), gridPoint(5, 5, 5)], [gridPoint(5, 5, 1), gridPoint(1, 5, 5)],
      [gridPoint(1, 1, 3), gridPoint(5, 1, 3)], [gridPoint(3, 1, 1), gridPoint(3, 1, 5)],
      [gridPoint(1, 3, 1), gridPoint(1, 3, 5)], [gridPoint(5, 3, 1), gridPoint(5, 3, 5)],
    ]), kinds);
    game.builder.struts = game.builder.struts.slice(0, 24);
    game.refreshBuildView();
    game.power = 3; game.angle = 40;
    game.launch();
    // Fly it all the way, then settle it inside the ring for the result card.
    flyUntil(game, 24.5, 400);
    const sim = game.sim;
    const rng = makeRng(1);
    const ln = sim.nodes[sim.lanternIdx];
    const dx = LEVELS[0].distance - ln.x, dz = 0 - ln.z;
    // Drop the cage into the ring (x/z shift + down to the sand), then let it settle.
    for (const nd of sim.nodes) {
      nd.x += dx; nd.z += dz;
      nd.y = 0.6 + rng() * 0.9; nd.px = nd.x; nd.py = nd.y; nd.pz = nd.z;
    }
    for (let i = 0; i < 90; i++) { stepPhysics(sim, DT); checkBreakage(sim); }
    for (const b of sim.beams.filter((x) => x.def && x.def.key === 'pine').slice(0, 9)) b.broken = true;
    game.flame = 64;
    game.hud.setFlame(64);
    game.hud.setBudget(135);
    game.showResultCard({ delivered: true, flame: 64, stars: 2, peakN: 412, lost: 9, total: 24, spent: 135 });
    // Aim the camera above the ring so the crumpled cage projects below the card.
    game.renderer.camTarget.set(LEVELS[0].distance, 4.5, 0);
    game.renderer.camDist = 12; game.renderer.camAz = 0.9; game.renderer.camEl = 0.5;
    game.freeze('Delivered — cage crumpled inside the gold ring');
  },
};
