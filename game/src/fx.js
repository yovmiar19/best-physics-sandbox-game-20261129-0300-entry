// fx.js — force effects: wood chips, iron sparks, dust rings, damage popups, and
// the pine splinter halves. All particles are plain Three.js meshes pooled in one
// group so the sim can spawn them without allocations mid-flight.
import { makeRng, range } from './rng.js';

export class FX {
  constructor(scene, THREE) {
    this.scene = scene; this.THREE = THREE;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.parts = []; // {mesh, vx, vy, vz, life, spin, kind}
    this.rng = makeRng(99);
    this.shake = 0;
    this.chipGeo = new THREE.BoxGeometry(0.16, 0.05, 0.08);
    this.chipMat = new THREE.MeshLambertMaterial({ color: 0xD9B27C });
    this.sparkGeo = new THREE.SphereGeometry(0.05, 6, 4);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xFFD23C });
    this.dustMat = new THREE.MeshBasicMaterial({ color: 0xE8A05C, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
  }

  burstChips(x, y, z, n = 8) {
    for (let i = 0; i < n; i++) {
      const m = new this.THREE.Mesh(this.chipGeo, this.chipMat);
      m.position.set(x, y, z);
      m.rotation.set(this.rng() * 3, this.rng() * 3, this.rng() * 3);
      this.group.add(m);
      this.parts.push({
        mesh: m, vx: range(this.rng, -3, 3), vy: range(this.rng, 1, 4), vz: range(this.rng, -3, 3),
        life: range(this.rng, 0.6, 1.1), spin: range(this.rng, -6, 6), kind: 'chip',
      });
    }
  }

  burstSparks(x, y, z, n = 10) {
    for (let i = 0; i < n; i++) {
      const m = new this.THREE.Mesh(this.sparkGeo, this.sparkMat);
      m.position.set(x, y, z);
      this.group.add(m);
      this.parts.push({
        mesh: m, vx: range(this.rng, -5, 5), vy: range(this.rng, 0, 5), vz: range(this.rng, -5, 5),
        life: range(this.rng, 0.2, 0.5), spin: 0, kind: 'spark',
      });
    }
  }

  // An expanding orange dust ring on the sand, sized to the impact.
  dustRing(x, y, z, size) {
    const m = new this.THREE.Mesh(new this.THREE.RingGeometry(0.3, 1, 24), this.dustMat.clone());
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.05, z);
    m.scale.setScalar(0.4);
    this.group.add(m);
    this.parts.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0.7, spin: 0, kind: 'ring', size });
  }

  addShake(amount) { this.shake = Math.min(0.6, this.shake + amount); }

  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.group.remove(p.mesh); this.parts.splice(i, 1); continue; }
      if (p.kind === 'ring') {
        const s = 0.4 + (0.7 - p.life) * p.size;
        p.mesh.scale.setScalar(s);
        p.mesh.material.opacity = Math.max(0, p.life / 0.7) * 0.5;
      } else {
        p.vy -= 9.8 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        if (p.mesh.position.y < 0.05) { p.mesh.position.y = 0.05; p.vy *= -0.3; p.vx *= 0.7; p.vz *= 0.7; }
        p.mesh.rotation.x += p.spin * dt;
        p.mesh.rotation.y += p.spin * dt;
      }
    }
    this.shake = Math.max(0, this.shake - dt * 1.5);
  }

  // Camera shake offset, decays to zero.
  shakeOffset() {
    if (this.shake <= 0) return { x: 0, y: 0 };
    return { x: (this.rng() - 0.5) * this.shake, y: (this.rng() - 0.5) * this.shake };
  }

  clear() {
    for (const p of this.parts) this.group.remove(p.mesh);
    this.parts = [];
    this.shake = 0;
  }
}

// A floating damage popup ("-38 FLAME") — a DOM element, positioned by the HUD.
export function spawnPopup(container, text, x, y) {
  const el = document.createElement('div');
  el.className = 'popup';
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  container.appendChild(el);
  setTimeout(() => el.remove(), 1100);
}
