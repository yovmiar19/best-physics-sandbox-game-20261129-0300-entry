// main.js — Sling & Splinter: build a cage around a glowing lantern, fling it off
// a canyon cliff, land it in the gold ring with the flame still lit.
// State machine: menu -> build -> flight -> result. Shot mode (?shot=cover etc.)
// stages a frozen deterministic frame for screenshots.
import { Renderer } from './renderer.js';
import { Builder, gridPoint } from './builder.js';
import { LEVELS, BUDGET } from './levels.js';
import { buildWorld, groundHeight } from './world.js';
import { stepPhysics, checkBreakage, isAtRest, launchNodes, DT } from './physics.js';
import { FX, spawnPopup } from './fx.js';
import { HUD } from './hud.js';
import { Input } from './input.js';
import { CAPTURE } from './shots.js';
import { damageFromImpact, flameAfterHit, isDelivered, scoreStars, impactNewtons } from './goals.js';
import { makeRng } from './rng.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 1);

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.renderer = new Renderer(this.canvas);
    this.fx = new FX(this.renderer.scene, window.THREE);
    this.hud = new HUD(document.body);
    this.builder = new Builder();
    this.levelIndex = 0;
    this.stars = [0, 0, 0];
    this.mode = 'menu';
    this.power = 3; this.angle = 42;
    this.flame = 100;
    this.sim = null;
    this.flightTime = 0; this.peakImpact = 0; this.peakN = 0;
    this.timescale = 1; this.paused = false;
    this.frozen = false;
    this.world = null;
    this.rng = makeRng(SEED);

    this.input = new Input(this.canvas, {
      onClick: (x, y) => this.clickAt(x, y),
      onHover: (x, y) => this.hoverAt(x, y),
      onOrbit: (dx, dy) => {
        this.renderer.camAz -= dx * 0.005;
        this.renderer.camEl = Math.max(0.05, Math.min(1.2, this.renderer.camEl + dy * 0.004));
      },
      onZoom: (d) => { this.renderer.camDist = Math.max(6, Math.min(40, this.renderer.camDist + d * 0.01)); },
      onKey: (k) => this.key(k),
    });

    this.hud.onTool = (tool) => { this.builder.tool = tool; this.hud.setTool(tool); this.refreshSide(); };
    this.hud.onLaunch = () => this.launch();
    this.hud.onRetry = (what) => {
      this.hud.hideResult();
      if (what === 'next') this.selectLevel((this.levelIndex + 1) % LEVELS.length);
      else this.startBuild();
    };

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.selectLevel(0);
    this.showMenu();

    if (SHOT && CAPTURE[SHOT]) {
      // Deterministic screenshot capture: hide the menu, pose, freeze.
      this.hud.hideMenu();
      CAPTURE[SHOT](this);
    } else {
      requestAnimationFrame((t) => this.loop(t));
    }
    if (SHOT) {
      // Frozen shots still render every frame so the screenshot catches a full frame.
      requestAnimationFrame((t) => this.loop(t));
    }
  }

  get level() { return LEVELS[this.levelIndex]; }

  resize() {
    this.renderer.resize(window.innerWidth, window.innerHeight);
  }

  selectLevel(i) {
    this.levelIndex = i;
    const level = this.level;
    if (this.world) this.renderer.scene.remove(this.world.group);
    this.world = buildWorld(this.renderer.scene, window.THREE, level, SEED + i);
    this.builder = new Builder();
    this.builder.starterCage();
    this.flame = 100;
    this.hud.setLevel(level, this.stars.reduce((a, b) => a + b, 0));
    this.hud.setFlame(100);
    this.hud.setBudget(this.builder.spent);
    this.hud.setWind(level.wind);
    this.hud.hideResult();
    this.startBuild();
  }

  showMenu() {
    this.mode = 'menu';
    this.hud.showMenu(LEVELS, this.stars, (i) => {
      this.hud.hideMenu();
      this.selectLevel(i);
    });
  }

  startBuild() {
    this.mode = 'build';
    this.flame = 100;
    this.peakImpact = 0;
    document.getElementById('side').style.display = 'block';
    this.hud.setFlame(100);
    this.hud.setBudget(this.builder.spent);
    this.hud.setWind(this.level.wind);
    this.refreshBuildView();
    this.renderer.camTarget.set(0, 7.6, 0);
    this.renderer.camDist = 14;
    this.hud.banner(`LEVEL ${this.level.id} · ${this.level.name} — build your cage`);
    this.refreshSide();
  }

  refreshBuildView() {
    const built = this.builder.toSim();
    this.sim = {
      ...built,
      seed: SEED,
      ground: (x, z) => groundHeight(this.level, x, z),
      boxes: this.world.boulderBoxes,
      wind: this.level.wind,
      dragPanels: built.sailCount,
      sailCount: built.sailCount,
      lastImpact: 0,
    };
    this.renderer.buildCage(this.sim);
    this.renderer.syncCage(this.sim, this.flame);
    this.renderer.showGrid(this.builder.layer, this.builder.hover);
    this.renderer.showArc(this.power, this.angle, this.level.wind);
    this.hud.setBudget(this.builder.spent);
  }

  refreshSide() {
    this.hud.setSide(this.builder.layer, this.builder.count, this.builder.mass, this.power, this.angle);
    this.hud.setTool(this.builder.tool);
  }

  clickAt(x, y) {
    if (this.mode !== 'build') return;
    const p = this.input.pickGridPoint(this.renderer.camera, this.builder.layer, x, y);
    if (!p) return;
    if (!this.builder.pick) { this.builder.pick = p; return; }
    const a = this.builder.pick;
    this.builder.pick = null;
    const res = this.builder.place(a, p);
    if (!res.ok) { this.hud.toast(res.why); return; }
    this.refreshBuildView();
    this.refreshSide();
  }

  hoverAt(x, y) {
    if (this.mode !== 'build') return;
    const p = this.input.pickGridPoint(this.renderer.camera, this.builder.layer, x, y);
    this.builder.hover = p;
    if (this.builder.pick && p) this.renderer.showGhost(this.builder.pick, p);
    else this.renderer.showGhost(null, null);
    this.renderer.showGrid(this.builder.layer, p);
  }

  key(k) {
    if (k === 'm') { this.showMenu(); return; }
    if (k === 'p') { this.paused = !this.paused; this.hud.toast(this.paused ? 'Paused — camera still free' : 'Resumed'); return; }
    if (k === 't') { this.timescale = this.timescale === 1 ? 0.15 : 1; this.hud.toast(this.timescale === 1 ? 'Full speed' : 'Slow-mo 0.15×'); return; }
    if (this.mode !== 'build') return;
    if (k === 'q') { this.builder.layer = Math.max(0, this.builder.layer - 1); this.refreshBuildView(); this.refreshSide(); }
    if (k === 'e') { this.builder.layer = Math.min(6, this.builder.layer + 1); this.refreshBuildView(); this.refreshSide(); }
    if (k >= '1' && k <= '4') {
      const tools = ['pine', 'iron', 'rubber', 'sail'];
      this.builder.tool = tools[Number(k) - 1];
      this.refreshSide();
    }
    if (k === 'arrowup') { this.power = Math.min(5, this.power + 0.5); this.refreshSide(); this.renderer.showArc(this.power, this.angle, this.level.wind); }
    if (k === 'arrowdown') { this.power = Math.max(1, this.power - 0.5); this.refreshSide(); this.renderer.showArc(this.power, this.angle, this.level.wind); }
    if (k === 'arrowright') { this.angle = Math.min(60, this.angle + 2); this.refreshSide(); this.renderer.showArc(this.power, this.angle, this.level.wind); }
    if (k === 'arrowleft') { this.angle = Math.max(20, this.angle - 2); this.refreshSide(); this.renderer.showArc(this.power, this.angle, this.level.wind); }
    if (k === ' ' || k === 'enter') { this.launch(); }
  }

  launch() {
    if (this.mode !== 'build' || !this.sim) return;
    if (this.builder.count === 0) { this.hud.toast('Build a cage first — click two grid points'); return; }
    this.mode = 'flight';
    this.flightTime = 0;
    this.renderer.hideGrid();
    this.renderer.hideArc();
    this.renderer.showGhost(null, null);
    document.getElementById('side').style.display = 'none'; // workbench panel is build-only
    const speed = 6 + this.power * 2.2;
    const a = (this.angle * Math.PI) / 180;
    launchNodes(this.sim.nodes, Math.cos(a) * speed, Math.sin(a) * speed, 0);
    this.hud.banner('LAUNCH!');
    this.blip(660);
  }

  onStrutBreak(b, sim, silent) {
    const A = sim.nodes[b.a], B = sim.nodes[b.b];
    const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, mz = (A.z + B.z) / 2;
    const v = { x: (A.x - A.px) / DT, y: (A.y - A.py) / DT, z: (A.z - A.pz) / DT };
    if (b.kind === 'pine') {
      this.fx.burstChips(mx, my, mz, 8);
      this.renderer.splinter(mx, my, mz, v.x * 0.2, v.y * 0.2, v.z * 0.2);
    } else if (b.kind === 'iron') {
      this.fx.burstSparks(mx, my, mz, 10);
    }
    if (!silent) this.fx.addShake(0.15);
  }

  blip(freq) {
    try {
      const ctx = this._audio || (this._audio = new (window.AudioContext || window.webkitAudioContext)());
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq; g.gain.setValueAtTime(0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.16);
    } catch { /* audio is optional */ }
  }

  showResultCard(data) {
    this.hud.showResult(data);
    this.mode = 'result';
  }

  finishFlight() {
    const sim = this.sim;
    const ln = sim.nodes[sim.lanternIdx];
    const delivered = isDelivered(ln, this.level) && this.flame > 0;
    const lost = sim.beams.filter((b) => b.broken && b.id < 1000).length;
    const total = sim.beams.filter((b) => b.id < 1000).length;
    const stars = scoreStars({ delivered, flame: this.flame, spent: this.builder.spent, par: this.level.par });
    this.stars[this.levelIndex] = Math.max(this.stars[this.levelIndex], stars);
    this.hud.setLevel(this.level, this.stars.reduce((a, b) => a + b, 0));
    this.showResultCard({
      delivered, flame: this.flame, stars,
      peakN: impactNewtons(this.builder.mass, this.peakImpact),
      lost, total, spent: this.builder.spent,
    });
    this.blip(delivered ? 880 : 220);
  }

  freeze(note) {
    this.frozen = true;
    this.mode = 'frozen';
    // Frozen shots hold their staged frame: particles stop ageing and the
    // splinter halves stop tumbling, so the screenshot is reproducible.
    this.renderer.frozen = true;
    this.renderer.syncCage(this.sim, this.flame);
    document.getElementById('shot-note').textContent = note || '';
  }

  loop(t) {
    requestAnimationFrame((tt) => this.loop(tt));
    const dt = Math.min(0.05, 0.016);
    if (!this.paused && this.mode === 'flight' && this.sim) {
      for (let s = 0; s < 1; s++) {
        stepPhysics(this.sim, DT * this.timescale);
        const snapped = checkBreakage(this.sim);
        for (const b of snapped) this.onStrutBreak(b, this.sim);
        const hit = this.sim.lastImpact || 0;
        if (hit > this.peakImpact) this.peakImpact = hit;
        const lhit = this.sim.lanternImpact || 0;
        if (lhit > 3.5) {
          const dmg = damageFromImpact(lhit);
          if (dmg > 0) {
            this.flame = flameAfterHit(this.flame, lhit);
            this.hud.setFlame(this.flame);
            const ln = this.sim.nodes[this.sim.lanternIdx];
            this.fx.dustRing(ln.x, this.sim.ground(ln.x, ln.z), ln.z, Math.min(3, hit * 0.25));
            this.fx.addShake(Math.min(0.4, hit * 0.05));
            spawnPopup(document.getElementById('popups'), `−${dmg} FLAME`, window.innerWidth / 2, window.innerHeight / 2 - 60);
            this.blip(180);
          }
        }
        this.flightTime += DT * this.timescale;
      }
      const ln = this.sim.nodes[this.sim.lanternIdx];
      this.hud.setDistance(Math.max(0, ln.x));
      if ((isAtRest(this.sim) && this.flightTime > 1) || this.flightTime > 14 || this.flame <= 0) {
        this.finishFlight();
      }
    }
    if (!this.frozen) this.fx.update(dt); // frozen shots hold their staged effects
    if (this.sim && (this.mode === 'build' || this.mode === 'flight' || this.mode === 'frozen' || this.mode === 'result')) {
      this.renderer.syncCage(this.sim, this.flame);
    }
    let target = { x: 6, y: 4, z: 0 };
    if (this.frozen) {
      // Shot mode: the staged camera target stays put; the loop must not drag it back.
      target = { x: this.renderer.camTarget.x, y: this.renderer.camTarget.y, z: this.renderer.camTarget.z };
    } else if (this.sim && this.mode !== 'build' && this.mode !== 'menu') {
      const ln = this.sim.nodes[this.sim.lanternIdx];
      target = { x: ln.x, y: ln.y, z: ln.z };
    } else if (this.mode === 'build') {
      target = { x: 0, y: 7.6, z: 0 };
    }
    this.renderer.updateCamera(target, this.fx.shakeOffset());
    this.renderer.render();
  }
}

const game = new Game();
window.__game = game; // debug handle for live play-testing (harmless in production)
