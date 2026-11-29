// input.js — mouse + keyboard. Clicking picks snap points (nearest projected grid
// point within 40 px); dragging orbits the camera; the wheel zooms. Keys: Q/E layer,
// 1-4 tools, arrows power/angle, Space launch, T slow-mo, P pause, M menu.
import { gridPoint } from './builder.js';
import { GRID_SIZE } from './levels.js';

export class Input {
  constructor(canvas, cb) {
    this.canvas = canvas; this.cb = cb;
    this.keys = {};
    this.downPos = null; this.dragging = false; this.moved = 0;
    canvas.addEventListener('pointerdown', (e) => {
      this.downPos = { x: e.clientX, y: e.clientY };
      this.dragging = true; this.moved = 0;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.dragging && this.downPos) {
        const dx = e.clientX - this.downPos.x, dy = e.clientY - this.downPos.y;
        this.moved += Math.abs(dx) + Math.abs(dy);
        if (this.moved > 6) this.cb.onOrbit(dx, dy);
        this.downPos = { x: e.clientX, y: e.clientY };
      }
      this.cb.onHover(e.clientX, e.clientY);
    });
    canvas.addEventListener('pointerup', (e) => {
      this.dragging = false;
      if (this.moved <= 6) this.cb.onClick(e.clientX, e.clientY);
      this.downPos = null;
    });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.cb.onZoom(e.deltaY); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys[e.key.toLowerCase()] = true;
      this.cb.onKey(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => { this.keys[e.key.toLowerCase()] = false; });
  }

  // Nearest active-layer grid point to a screen position (projected with the camera).
  pickGridPoint(camera, layer, sx, sy) {
    const THREE = window.THREE;
    const v = new THREE.Vector3();
    let best = null, bestD = 42; // px threshold — precise but forgiving
    for (let ix = 0; ix < GRID_SIZE; ix++) for (let iz = 0; iz < GRID_SIZE; iz++) {
      const p = gridPoint(ix, layer, iz);
      v.set(p.x, p.y, p.z).project(camera);
      if (v.z > 1) continue;
      const px = (v.x * 0.5 + 0.5) * this.canvas.clientWidth;
      const py = (-v.y * 0.5 + 0.5) * this.canvas.clientHeight;
      const d = Math.hypot(px - sx, py - sy);
      if (d < bestD) { bestD = d; best = { ...p }; }
    }
    return best;
  }
}
