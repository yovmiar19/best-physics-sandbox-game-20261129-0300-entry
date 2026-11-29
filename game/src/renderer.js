// renderer.js — everything the player sees: warm low sun, blue-grey canyon fog,
// the terraced cliff, and the cage itself. Struts are cylinders stretched between
// their two joints each frame, tinted by strain; the lantern glows with a point
// light and a flame that shrinks as it takes damage.
import { strainColor } from './parts.js';
import { gridPoint } from './builder.js';
import { GRID_SIZE } from './levels.js';

export class Renderer {
  constructor(canvas) {
    this.THREE = window.THREE;
    const T = this.THREE;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.scene = new T.Scene();
    this.scene.background = new T.Color(0xF4D8B0);
    this.scene.fog = new T.Fog(0x9FB4C8, 30, 110);
    this.camera = new T.PerspectiveCamera(55, 1, 0.1, 300);
    this.camAz = 0.9; this.camEl = 0.42; this.camDist = 16;
    this.camTarget = new T.Vector3(6, 4, 0);

    const sun = new T.DirectionalLight(0xFFD9A0, 1.6);
    sun.position.set(-18, 26, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -40; sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 40; sun.shadow.camera.bottom = -40;
    this.scene.add(sun);
    this.scene.add(new T.AmbientLight(0x8FB8D8, 0.55));
    this.sun = sun;

    this.cageGroup = new T.Group();
    this.scene.add(this.cageGroup);
    this.beamMeshes = new Map(); // beam id -> mesh
    this.halfMeshes = []; // broken pine halves, tumbling
    this.gridGroup = new T.Group();
    this.scene.add(this.gridGroup);
    this.ghost = null;
    this.arc = null;
    this.trail = null;
    this.trailPts = [];
    this.lantern = null;
    this.flameMesh = null;
    this.lanternLight = null;
    this.frozen = false; // shot mode: staged splinters hold their pose, no drift
    this._tmpV = new T.Vector3();
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // --- cage meshes -----------------------------------------------------------
  clearCage() {
    for (const m of this.beamMeshes.values()) this.cageGroup.remove(m);
    this.beamMeshes.clear();
    if (this.jointMeshes) {
      for (const m of this.jointMeshes) this.cageGroup.remove(m);
      this.jointMeshes = [];
    }
    for (const m of this.halfMeshes) this.cageGroup.remove(m);
    this.halfMeshes = [];
    if (this.lantern) { this.cageGroup.remove(this.lantern); this.lantern = null; }
    this.trailPts = [];
    if (this.trail) { this.scene.remove(this.trail); this.trail = null; }
  }

  buildCage(sim) {
    this.clearCage();
    const T = this.THREE;
    for (const b of sim.beams) {
      if (b.id >= 1000) continue; // lantern cords are thin lines, not beams
      const geo = new T.CylinderGeometry(b.def.radius, b.def.radius, 1, 8);
      const mat = new T.MeshLambertMaterial({ color: b.def.color });
      const mesh = new T.Mesh(geo, mat);
      mesh.castShadow = true;
      this.cageGroup.add(mesh);
      this.beamMeshes.set(b.id, mesh);
      // Brass joint spheres at each end.
      for (const end of [b.a, b.b]) {
        const j = new T.Mesh(new T.SphereGeometry(0.09, 8, 6),
          new T.MeshLambertMaterial({ color: 0xC9A227 }));
        j.userData.joint = end;
        this.cageGroup.add(j);
        (this.jointMeshes = this.jointMeshes || []).push(j);
      }
    }
    // Lantern: glass sphere, brass cap, flame cone, point light, glow sprite.
    const g = new T.Group();
    const glass = new T.Mesh(new T.SphereGeometry(0.42, 16, 12),
      new T.MeshLambertMaterial({ color: 0xFFE9B0, transparent: true, opacity: 0.4, emissive: 0xFFB347, emissiveIntensity: 0.7 }));
    g.add(glass);
    const cap = new T.Mesh(new T.CylinderGeometry(0.2, 0.3, 0.18, 8),
      new T.MeshLambertMaterial({ color: 0x8A6B3F }));
    cap.position.y = 0.45;
    g.add(cap);
    const flame = new T.Mesh(new T.ConeGeometry(0.16, 0.5, 8),
      new T.MeshBasicMaterial({ color: 0xFF9A1F }));
    flame.position.y = 0.05;
    g.add(flame);
    this.flameMesh = flame;
    const light = new T.PointLight(0xFFB347, 2.2, 12);
    light.position.y = 0.2;
    g.add(light);
    this.lanternLight = light;
    const sprite = new T.Sprite(new T.SpriteMaterial({
      color: 0xFFB347, transparent: true, opacity: 0.35, depthWrite: false,
    }));
    sprite.scale.setScalar(2.2);
    g.add(sprite);
    this.cageGroup.add(g);
    this.lantern = g;
  }

  syncCage(sim, flame) {
    const T = this.THREE;
    const up = new T.Vector3(0, 1, 0);
    for (const b of sim.beams) {
      const mesh = this.beamMeshes.get(b.id);
      if (!mesh || b.broken) { if (mesh) mesh.visible = false; continue; }
      mesh.visible = true;
      const A = sim.nodes[b.a], B = sim.nodes[b.b];
      const ax = new T.Vector3(A.x, A.y, A.z), bx = new T.Vector3(B.x, B.y, B.z);
      const mid = ax.clone().add(bx).multiplyScalar(0.5);
      const dir = bx.clone().sub(ax);
      const len = dir.length() || 1e-6;
      mesh.position.copy(mid);
      mesh.scale.set(1, len, 1);
      mesh.quaternion.setFromUnitVectors(up, dir.normalize());
      // Strain tint: blue -> yellow -> red as the beam nears breaking.
      const [r, g, bl] = strainColor(b.def.color, b.strain, b.def.breakStrain);
      mesh.material.color.setRGB(r, g, bl);
    }
    // Joint spheres follow their nodes.
    if (this.jointMeshes) {
      for (const j of this.jointMeshes) {
        const n = sim.nodes[j.userData.joint];
        if (n) j.position.set(n.x, n.y, n.z);
      }
    }
    // Broken pine halves: two long tumbling halves flung away from the break
    // point. Frozen in shot mode so the staged pose holds for the screenshot.
    if (!this.frozen) for (const h of this.halfMeshes) {
      h.mesh.position.x += h.vx * 0.016; h.mesh.position.y += h.vy * 0.016; h.mesh.position.z += h.vz * 0.016;
      h.vy -= 9.8 * 0.016;
      h.mesh.rotation.x += h.spin * 0.016;
      if (h.mesh.position.y < 0.05) { h.mesh.position.y = 0.05; h.vy *= -0.3; }
    }
    // Lantern follows its node; flame shrinks with health, light dims with it.
    if (this.lantern) {
      const n = sim.nodes[sim.lanternIdx];
      this.lantern.position.set(n.x, n.y, n.z);
      const f = Math.max(0.15, flame / 100);
      this.flameMesh.scale.set(f, f, f);
      this.flameMesh.material.color.setHex(flame > 50 ? 0xFF9A1F : flame > 20 ? 0xFF6A1F : 0xD93A1F);
      this.lanternLight.intensity = 0.4 + 1.8 * f;
      // Faint flight trail behind the lantern.
      this.trailPts.push(new T.Vector3(n.x, n.y, n.z));
      if (this.trailPts.length > 220) this.trailPts.shift();
      if (this.trailPts.length > 2) {
        if (this.trail) this.scene.remove(this.trail);
        const geo = new T.BufferGeometry().setFromPoints(this.trailPts);
        this.trail = new T.Line(geo, new T.LineDashedMaterial({ color: 0xFFC93C, dashSize: 0.4, gapSize: 0.3, transparent: true, opacity: 0.7 }));
        this.trail.computeLineDistances();
        this.scene.add(this.trail);
      }
    }
  }

  // Spawn two tumbling halves where a pine strut snapped — long, thick, and
  // flung wide so they read as wreckage even at thumbnail size.
  splinter(x, y, z, vx, vy, vz) {
    const T = this.THREE;
    for (const s of [-1, 1]) {
      const m = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 1.0, 6),
        new T.MeshLambertMaterial({ color: 0xD9B27C }));
      m.position.set(x, y, z);
      m.castShadow = true;
      this.cageGroup.add(m);
      this.halfMeshes.push({ mesh: m, vx: vx + s * 2.5, vy: vy + 2.5, vz: vz + s * 1.5, spin: s * 5 });
    }
  }

  // --- build-mode overlays ---------------------------------------------------
  showGrid(layer, hover) {
    const T = this.THREE;
    while (this.gridGroup.children.length) this.gridGroup.remove(this.gridGroup.children[0]);
    const geo = new T.SphereGeometry(0.07, 8, 6);
    for (let ix = 0; ix < GRID_SIZE; ix++) for (let iz = 0; iz < GRID_SIZE; iz++) {
      const p = gridPoint(ix, layer, iz);
      const mat = new T.MeshBasicMaterial({
        color: hover && hover.ix === ix && hover.iz === iz ? 0xFFC93C : 0x7FD4FF,
        transparent: true, opacity: 0.75,
      });
      const s = new T.Mesh(geo, mat);
      s.position.set(p.x, p.y, p.z);
      this.gridGroup.add(s);
    }
    // Layer plane: a faint glowing sheet so the player sees which layer is active.
    const plane = new T.Mesh(new T.PlaneGeometry(3.4, 3.4),
      new T.MeshBasicMaterial({ color: 0x7FD4FF, transparent: true, opacity: 0.08, side: T.DoubleSide }));
    plane.rotation.x = -Math.PI / 2;
    const c = gridPoint(3, layer, 3);
    plane.position.set(c.x, c.y, c.z);
    this.gridGroup.add(plane);
  }

  hideGrid() { while (this.gridGroup.children.length) this.gridGroup.remove(this.gridGroup.children[0]); }

  showGhost(a, b) {
    const T = this.THREE;
    if (this.ghost) { this.scene.remove(this.ghost); this.ghost = null; }
    if (!a || !b) return;
    const geo = new T.CylinderGeometry(0.05, 0.05, 1, 8);
    const mat = new T.MeshBasicMaterial({ color: 0x7FD4FF, transparent: true, opacity: 0.55 });
    const m = new T.Mesh(geo, mat);
    const av = new T.Vector3(a.x, a.y, a.z), bv = new T.Vector3(b.x, b.y, b.z);
    const dir = bv.clone().sub(av);
    m.position.copy(av.clone().add(bv).multiplyScalar(0.5));
    m.scale.set(1, dir.length(), 1);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    this.scene.add(m);
    this.ghost = m;
  }

  // Dotted predicted arc from the sling, given power (1-5) and angle (deg).
  showArc(power, angleDeg, wind) {
    const T = this.THREE;
    if (this.arc) { this.scene.remove(this.arc); this.arc = null; }
    const speed = 6 + power * 2.2;
    const a = (angleDeg * Math.PI) / 180;
    let vx = Math.cos(a) * speed, vy = Math.sin(a) * speed;
    const pts = [];
    let x = -0.4, y = 9.2, z = 0;
    for (let i = 0; i < 90; i++) {
      pts.push(new T.Vector3(x, y, z));
      vy -= 9.8 * 0.05; x += vx * 0.05; y += vy * 0.05; z += wind * 0.05 * 0.05 * 4;
      if (y < 0.2) break;
    }
    const geo = new T.BufferGeometry().setFromPoints(pts);
    this.arc = new T.Line(geo, new T.LineDashedMaterial({ color: 0xFFFFFF, dashSize: 0.5, gapSize: 0.35 }));
    this.arc.computeLineDistances();
    this.scene.add(this.arc);
    return pts.length ? pts[pts.length - 1] : null; // landing marker
  }

  hideArc() { if (this.arc) { this.scene.remove(this.arc); this.arc = null; } }

  // --- camera ----------------------------------------------------------------
  updateCamera(target, shake) {
    const t = this.camTarget;
    t.x += (target.x - t.x) * 0.08; t.y += (target.y - t.y) * 0.08; t.z += (target.z - t.z) * 0.08;
    const az = this.camAz, el = this.camEl, d = this.camDist;
    this.camera.position.set(
      t.x + Math.cos(el) * Math.sin(az) * d,
      t.y + Math.sin(el) * d,
      t.z + Math.cos(el) * Math.cos(az) * d,
    );
    this.camera.lookAt(t.x + (shake ? shake.x : 0), t.y + (shake ? shake.y : 0), t.z);
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
