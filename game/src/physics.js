// physics.js — the hand-written physics core. No library: verlet point masses,
// beam length constraints, ground + boulder-box collisions, and a strain check that
// snaps beams. The cage is a lattice of nodes (joints) joined by struts (beams);
// the lantern hangs from the central node and takes damage from hard impacts.
import { makeRng } from './rng.js';

export const GRAVITY = -9.8;
export const DT = 1 / 60;

// One joint of the lattice. `prev` is last position (verlet); velocity is implicit.
export function makeNode(x, y, z, mass) {
  return { x, y, z, px: x, py: y, pz: z, mass, inv: mass > 0 ? 1 / mass : 0, fixed: false };
}

export function nodeVel(n) { return { x: n.x - n.px, y: n.y - n.py, z: n.z - n.pz }; }
export function nodeSpeed(n) {
  const v = nodeVel(n);
  return Math.hypot(v.x, v.y, v.z) / DT;
}

// Give every node the same launch velocity (per second), expressed as a verlet offset.
export function launchNodes(nodes, vx, vy, vz) {
  for (const n of nodes) {
    if (n.fixed) continue;
    n.px = n.x - vx * DT; n.py = n.y - vy * DT; n.pz = n.z - vz * DT;
  }
}

// One verlet step: integrate, then satisfy constraints several times.
export function stepPhysics(sim, dt) {
  const { nodes, beams, ground, boxes, wind, dragPanels } = sim;
  const damp = 0.999;
  for (const n of nodes) {
    if (n.fixed || n.inv === 0) continue;
    const vx = (n.x - n.px) * damp, vy = (n.y - n.py) * damp, vz = (n.z - n.pz) * damp;
    n.px = n.x; n.py = n.y; n.pz = n.z;
    n.x += vx; n.y += vy + GRAVITY * dt * dt; n.z += vz;
    // Wind pushes sideways; sailcloth panels add drag against the fall.
    n.x += wind * dt * dt * (sim.sailCount > 0 ? 1 + sim.sailCount * 0.12 : 1);
    if (dragPanels > 0 && vy < 0) n.y -= vy * 0.06 * dragPanels;
  }
  // Constraint relaxation: beams hold their rest length, rubber springs back softly.
  for (let it = 0; it < 4; it++) {
    for (const b of beams) {
      if (b.broken) continue;
      const A = nodes[b.a], B = nodes[b.b];
      let dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z;
      const len = Math.hypot(dx, dy, dz) || 1e-6;
      const diff = (len - b.rest) / len;
      const w = A.inv + B.inv; if (w === 0) continue;
      const k = b.def.springy > 0 ? 0.35 : 0.9; // rubber yields, pine/iron hold stiff
      const push = diff * k;
      dx *= push; dy *= push; dz *= push;
      A.x += dx * (A.inv / w); A.y += dy * (A.inv / w); A.z += dz * (A.inv / w);
      B.x -= dx * (B.inv / w); B.y -= dy * (B.inv / w); B.z -= dz * (B.inv / w);
    }
  }
  collide(sim);
  sim.lastImpact = 0;
  // Re-measure the hardest contact this step from node speeds at the ground.
  for (const n of nodes) {
    if (n.y <= sim.ground(n.x, n.z) + 0.01) sim.lastImpact = Math.max(sim.lastImpact, nodeSpeed(n));
  }
  // The lantern's own impact: only a hit the lantern node itself takes hurts the flame,
  // so a well-cushioned cage can land hard without snuffing it.
  sim.lanternImpact = 0;
  if (sim.lanternIdx != null) {
    const ln = nodes[sim.lanternIdx];
    if (ln && ln.y <= sim.ground(ln.x, ln.z) + 0.05) sim.lanternImpact = nodeSpeed(ln);
  }
}

// Ground plane + axis-aligned boulder boxes. Returns the hardest impact this step
// (speed at contact) so the game can shake, dust, and hurt the lantern.
export function collide(sim) {
  const { nodes, boxes } = sim;
  let hardest = 0;
  for (const n of nodes) {
    if (n.inv === 0) continue;
    const speed = nodeSpeed(n);
    const gy = sim.ground(n.x, n.z);
    if (n.y < gy) {
      n.y = gy;
      if (speed > hardest) hardest = speed;
      // Friction + a little bounce off the sand.
      n.py = n.y + (n.y - n.py) * -0.25;
      n.px = n.x - (n.x - n.px) * 0.6;
      n.pz = n.z - (n.z - n.pz) * 0.6;
    }
    for (const box of boxes) {
      const cx = Math.max(box.minX, Math.min(n.x, box.maxX));
      const cy = Math.max(box.minY, Math.min(n.y, box.maxY));
      const cz = Math.max(box.minZ, Math.min(n.z, box.maxZ));
      const dx = n.x - cx, dy = n.y - cy, dz = n.z - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 0.04) {
        const d = Math.sqrt(d2) || 0.2;
        const push = (0.2 - d) / d;
        n.x += dx * push; n.y += dy * push; n.z += dz * push;
        if (speed > hardest) hardest = speed;
      }
    }
  }
  return hardest;
}

// Measure strain on every beam; returns the beams that snapped this step.
// Pine snaps at 8% stretch, iron at 25%, rubber never snaps.
export function checkBreakage(sim) {
  const snapped = [];
  for (const b of sim.beams) {
    if (b.broken) continue;
    const A = sim.nodes[b.a], B = sim.nodes[b.b];
    const len = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z);
    b.strain = Math.abs(len - b.rest) / b.rest;
    if (b.strain > b.def.breakStrain) {
      b.broken = true;
      snapped.push(b);
    }
  }
  return snapped;
}

// Is the whole cage at rest (slow enough to call the flight over)?
export function isAtRest(sim, threshold = 0.35) {
  let fastest = 0;
  for (const n of sim.nodes) fastest = Math.max(fastest, nodeSpeed(n));
  return fastest < threshold;
}

// Deterministic flight: run the sim from a launch with a fixed seed and step count.
// Used by ?shot= modes so screenshots are reproducible renders of the real sim.
export function simulateFlight(sim, steps, onStep) {
  const rng = makeRng(sim.seed || 1);
  let peakImpact = 0;
  for (let i = 0; i < steps; i++) {
    stepPhysics(sim, DT);
    const snapped = checkBreakage(sim);
    const hit = collide(sim);
    if (hit > peakImpact) peakImpact = hit;
    if (onStep) onStep(i, snapped, hit, rng);
    if (i > 30 && isAtRest(sim)) break;
  }
  return { peakImpact, steps };
}
