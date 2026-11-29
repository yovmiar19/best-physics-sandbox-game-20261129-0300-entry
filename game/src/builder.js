// builder.js — the build workbench: a 7x7x7 snap lattice around the lantern.
// Click one snap point, then another, to place a strut between them. Q/E moves the
// active layer up/down; only that layer's points glow, so placement stays precise.
// A ghost strut follows the cursor from the first picked point.
import { GRID_SIZE, GRID_STEP, BUDGET } from './levels.js';
import { PARTS, makeStrut } from './parts.js';

export function latticeOrigin() {
  // Lantern sits at the lattice centre; the grid is centred on it.
  return { x: 0, y: 7.6, z: 0 };
}

export function gridPoint(ix, iy, iz) {
  const o = latticeOrigin();
  const half = (GRID_SIZE - 1) / 2;
  return {
    x: o.x + (ix - half) * GRID_STEP,
    y: o.y + (iy - half) * GRID_STEP,
    z: o.z + (iz - half) * GRID_STEP,
    ix, iy, iz,
  };
}

export function pointKey(ix, iy, iz) { return `${ix},${iy},${iz}`; }

export class Builder {
  constructor() {
    this.layer = 3; // 0..6, the active build layer (Q/E)
    this.tool = 'pine';
    this.struts = []; // {id, a:{ix,iy,iz}, b:{...}, kind}
    this.nextId = 1;
    this.pick = null; // first picked grid point, or null
    this.hover = null; // grid point under the cursor
  }

  get spent() { return this.struts.reduce((s, st) => s + PARTS[st.kind].cost, 0); }
  get mass() { return this.struts.reduce((s, st) => s + PARTS[st.kind].mass, 0) + 1.2; } // + lantern
  get count() { return this.struts.length; }

  canAfford(kind) { return this.spent + PARTS[kind].cost <= BUDGET; }

  // A strut may join two points at most ~1.6 m apart (adjacent or one diagonal step).
  static legal(a, b) {
    const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    return d > 0.01 && d <= 1.6;
  }

  place(a, b) {
    if (!Builder.legal(a, b)) return { ok: false, why: 'Too far apart — pick closer points' };
    if (this.tool === 'erase') return this.eraseAt(a, b);
    if (!this.canAfford(this.tool)) return { ok: false, why: 'Over budget — erase something first' };
    const key = `${pointKey(a.ix, a.iy, a.iz)}>${pointKey(b.ix, b.iy, b.iz)}`;
    if (this.struts.some((s) => s.key === key || s.key === key.split('>').reverse().join('>'))) {
      return { ok: false, why: 'Strut already there' };
    }
    const st = { id: this.nextId++, a: { ...a }, b: { ...b }, kind: this.tool, key };
    this.struts.push(st);
    return { ok: true, strut: st };
  }

  eraseAt(a, b) {
    const idx = this.struts.findIndex((s) =>
      (s.a.ix === a.ix && s.a.iy === a.iy && s.a.iz === a.iz && s.b.ix === b.ix && s.b.iy === b.iy && s.b.iz === b.iz) ||
      (s.a.ix === b.ix && s.a.iy === b.iy && s.a.iz === b.iz && s.b.ix === a.ix && s.b.iy === a.iy && s.b.iz === a.iz));
    if (idx < 0) return { ok: false, why: 'No strut there to erase' };
    this.struts.splice(idx, 1);
    return { ok: true };
  }

  // A sensible starter cage: a cube of pine around the lantern with iron corners.
  // The player can erase and rebuild from here; it flies, but it will not survive Rock Garden.
  starterCage() {
    this.struts = []; this.nextId = 1;
    const c = 3; // centre index
    const corners = [];
    for (const dx of [-2, 2]) for (const dy of [-2, 2]) for (const dz of [-2, 2]) {
      corners.push([c + dx, c + dy, c + dz]);
    }
    const edges = [];
    for (let i = 0; i < corners.length; i++) for (let j = i + 1; j < corners.length; j++) {
      const a = corners[i], b = corners[j];
      const dist = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
      if (dist === 4) edges.push([a, b]); // cube edges only
    }
    for (const [a, b] of edges) {
      const kind = (a[1] === 1 && b[1] === 1) ? 'iron' : 'pine'; // iron floor only, pine walls
      this.struts.push({
        id: this.nextId++, a: { ix: a[0], iy: a[1], iz: a[2], ...gridPoint(a[0], a[1], a[2]) },
        b: { ix: b[0], iy: b[1], iz: b[2], ...gridPoint(b[0], b[1], b[2]) }, kind,
        key: `${pointKey(...a)}>${pointKey(...b)}`,
      });
    }
    // Rubber bumpers on the floor corners, sail on top.
    this.struts.push({ id: this.nextId++, a: { ...gridPoint(1, 1, 1), ix: 1, iy: 1, iz: 1 }, b: { ...gridPoint(1, 1, 5), ix: 1, iy: 1, iz: 5 }, kind: 'rubber', key: 'r1' });
    this.struts.push({ id: this.nextId++, a: { ...gridPoint(5, 1, 1), ix: 5, iy: 1, iz: 1 }, b: { ...gridPoint(5, 1, 5), ix: 5, iy: 1, iz: 5 }, kind: 'rubber', key: 'r2' });
    return this.struts;
  }

  // Build the physics sim from the current struts: one node per used grid point,
  // one beam per strut, lantern node at the centre.
  toSim() {
    const nodeIndex = new Map();
    const nodes = [];
    const addNode = (p) => {
      const k = pointKey(p.ix, p.iy, p.iz);
      if (!nodeIndex.has(k)) {
        nodeIndex.set(k, nodes.length);
        nodes.push({ x: p.x, y: p.y, z: p.z, px: p.x, py: p.y, pz: p.z, mass: 0.4, inv: 1 / 0.4, fixed: false });
      }
      return nodeIndex.get(k);
    };
    const beams = [];
    for (const s of this.struts) {
      const a = addNode(s.a), b = addNode(s.b);
      beams.push(makeStrut(s.id, { x: s.a.x, y: s.a.y, z: s.a.z }, { x: s.b.x, y: s.b.y, z: s.b.z }, s.kind));
      beams[beams.length - 1].a = a; beams[beams.length - 1].b = b;
    }
    // Lantern node: hangs at the centre, tied to the cage by short cords.
    const o = latticeOrigin();
    const lanternIdx = nodes.length;
    nodes.push({ x: o.x, y: o.y, z: o.z, px: o.x, py: o.y, pz: o.z, mass: 1.2, inv: 1 / 1.2, fixed: false });
    for (const [ix, iy, iz] of [[1, 1, 1], [5, 1, 1], [1, 1, 5], [5, 1, 5], [3, 5, 3]]) {
      const k = pointKey(ix, iy, iz);
      if (nodeIndex.has(k)) {
        const p = gridPoint(ix, iy, iz);
        beams.push(makeStrut(1000 + nodeIndex.get(k), p, o, 'rubber'));
        beams[beams.length - 1].a = nodeIndex.get(k); beams[beams.length - 1].b = lanternIdx;
      }
    }
    return { nodes, beams, lanternIdx, sailCount: this.struts.filter((s) => s.kind === 'sail').length };
  }
}
