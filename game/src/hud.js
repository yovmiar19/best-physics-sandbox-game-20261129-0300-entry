// hud.js — the DOM overlay: flame bar, budget, level name, toolbar, side panel,
// level select, and the result card. The HUD is plain DOM over the WebGL canvas
// so it stays crisp in screenshots.
import { PARTS, PART_ORDER } from './parts.js';
import { BUDGET } from './levels.js';
import { starString } from './goals.js';

export class HUD {
  constructor(root) {
    this.root = root;
    this.el = {};
    for (const id of ['top-left', 'top-right', 'toolbar', 'side', 'banner', 'result', 'menu', 'toast', 'popups']) {
      this.el[id] = document.getElementById(id);
    }
    this.onTool = null; this.onLaunch = null; this.onLevel = null; this.onRetry = null;
    this.buildToolbar();
  }

  buildToolbar() {
    const tb = this.el.toolbar;
    tb.innerHTML = '';
    for (const key of PART_ORDER) {
      const p = PARTS[key];
      const b = document.createElement('button');
      b.className = 'tool';
      b.dataset.tool = key;
      b.innerHTML = `<span class="swatch" style="background:#${p.color.toString(16).padStart(6, '0')}"></span>${p.label} ${p.cost}¢`;
      b.onclick = () => this.onTool && this.onTool(key);
      tb.appendChild(b);
    }
    const erase = document.createElement('button');
    erase.className = 'tool'; erase.dataset.tool = 'erase';
    erase.textContent = '✕ ERASE';
    erase.onclick = () => this.onTool && this.onTool('erase');
    tb.appendChild(erase);
    const launch = document.createElement('button');
    launch.className = 'tool launch';
    launch.textContent = '▶ LAUNCH';
    launch.onclick = () => this.onLaunch && this.onLaunch();
    tb.appendChild(launch);
  }

  setTool(tool) {
    for (const b of this.el.toolbar.querySelectorAll('.tool')) {
      b.classList.toggle('active', b.dataset.tool === tool);
    }
  }

  setLevel(level, stars) {
    this.el['top-left'].innerHTML =
      `<div class="level-name">LEVEL ${level.id} · ${level.name}</div>` +
      `<div class="level-sub">${level.sub} · ★ ${stars}/9 total</div>` +
      `<div class="hint">${level.hint}</div>`;
  }

  setFlame(flame) {
    const pct = Math.max(0, Math.round(flame));
    this.el['top-right'].innerHTML =
      `<div class="flame-row"><span>🔥 FLAME</span><div class="bar"><div class="fill" style="width:${pct}%;background:${pct > 50 ? '#FF9A1F' : pct > 20 ? '#FF6A1F' : '#D93A1F'}"></div></div><b>${pct}%</b></div>` +
      `<div class="budget-row">BUDGET <b id="budget-val">${this.spent ?? 0}/${BUDGET}¢</b></div>` +
      `<div class="wind-row" id="wind-row">${this.windVal ? `WIND → ${this.windVal}` : ''}</div>` +
      `<div id="dist-row">${this.distVal != null ? `${this.distVal.toFixed(0)} m` : ''}</div>`;
  }

  setBudget(spent) {
    this.spent = spent;
    const b = document.getElementById('budget-val');
    if (b) { b.textContent = `${spent}/${BUDGET}¢`; b.style.color = spent > BUDGET ? '#D93A1F' : '#fff'; }
  }

  setWind(wind) {
    this.windVal = wind;
    const w = document.getElementById('wind-row');
    if (w) w.textContent = wind ? `WIND → ${wind}` : '';
  }

  setSide(layer, struts, mass, power, angle) {
    this.el.side.innerHTML =
      `<div class="panel-title">WORKBENCH</div>` +
      `<div>LAYER <b>${layer + 1}/7</b> <span class="dim">(Q / E)</span></div>` +
      `<div>Struts <b>${struts}</b></div>` +
      `<div>Mass <b>${mass.toFixed(1)} kg</b></div>` +
      `<div class="aim">POWER <b>${power}</b> <span class="dim">[1–5]</span><br>ANGLE <b>${angle}°</b> <span class="dim">[Z / X]</span></div>` +
      `<div class="keys">Click 2 points = strut · Drag = orbit<br>Wheel = zoom · T = slow-mo · P = pause</div>`;
  }

  setDistance(m) {
    this.distVal = m;
    const el = document.getElementById('dist-row');
    if (el) el.textContent = m == null ? '' : `${m.toFixed(0)} m`;
  }

  banner(text, ms = 2200) {
    this.el.banner.textContent = text;
    this.el.banner.classList.add('show');
    clearTimeout(this._bt);
    this._bt = setTimeout(() => this.el.banner.classList.remove('show'), ms);
  }

  toast(text) {
    this.el.toast.textContent = text;
    this.el.toast.classList.add('show');
    clearTimeout(this._tt);
    this._tt = setTimeout(() => this.el.toast.classList.remove('show'), 1800);
  }

  showResult({ delivered, flame, stars, peakN, lost, total, spent }) {
    const title = delivered ? 'DELIVERED' : flame <= 0 ? 'FLAME OUT' : 'MISSED THE RING';
    this.el.result.innerHTML =
      `<div class="card"><div class="card-title">${title} ${starString(stars)}</div>` +
      `<div>Flame <b>${Math.round(flame)}%</b></div>` +
      `<div>Peak impact <b>${peakN} N</b></div>` +
      `<div>Struts lost <b>${lost}/${total}</b></div>` +
      `<div>Spent <b>${spent}/${BUDGET}¢</b></div>` +
      `<div class="card-btns"><button id="btn-retry">↻ RETRY BUILD</button><button id="btn-next">NEXT LEVEL →</button></div></div>`;
    this.el.result.style.display = 'block';
    document.getElementById('btn-retry').onclick = () => this.onRetry && this.onRetry('retry');
    document.getElementById('btn-next').onclick = () => this.onRetry && this.onRetry('next');
  }

  hideResult() { this.el.result.style.display = 'none'; this.el.result.innerHTML = ''; }

  showMenu(levels, starsPerLevel, onPick) {
    const total = starsPerLevel.reduce((a, b) => a + b, 0);
    this.el.menu.innerHTML =
      `<div class="card menu-card"><div class="card-title">SLING &amp; SPLINTER</div>` +
      `<div class="menu-sub">Build a cage around the lantern. Fling it off the cliff. Land it in the ring — flame still lit.</div>` +
      levels.map((l, i) =>
        `<button class="level-btn" data-i="${i}"><b>LEVEL ${l.id} · ${l.name}</b><span>${l.sub}</span><span class="stars">${starString(starsPerLevel[i])}</span></button>`).join('') +
      `<div class="menu-total">Total stars ${total}/9</div>` +
      `<div class="menu-keys">Click 2 grid points to place a strut · Q/E layer · 1–4 tools · Space launch</div></div>`;
    this.el.menu.style.display = 'block';
    this.el.menu.querySelectorAll('.level-btn').forEach((b) => {
      b.onclick = () => onPick(Number(b.dataset.i));
    });
  }

  hideMenu() { this.el.menu.style.display = 'none'; this.el.menu.innerHTML = ''; }
}
