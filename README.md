# Sling & Splinter — Make the best physics sandbox game

[![Bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/yovmiar19/best-physics-sandbox-game-20261129-0300-entry/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/yovmiar19/best-physics-sandbox-game-20261129-0300-entry/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 3D physics sandbox game (Three.js, low-poly high-desert canyon). Build a cage of
pine, iron, rubber and sailcloth around a fragile glowing lantern, fling it off a
cliff-top sling, and land it inside the glowing gold ring with the flame still lit.

## How to play

1. **Build** — click two glowing grid points on the cliff-top workbench to place a
   strut. `Q`/`E` move the build layer up/down (7×7×7 snap grid). `1`–`4` pick a
   part: Pine 5¢ (light, snaps at 8% strain), Iron 15¢ (heavy, snaps at 25%),
   Rubber 10¢ (never snaps, absorbs hits), Sail 12¢ (drag panel, slows the fall).
   The ghost strut follows your cursor; the dotted arc shows where the throw lands.
2. **Aim** — `↑`/`↓` sling power (1–5), `←`/`→` angle (20–60°).
3. **Launch** — `Space` or the LAUNCH button. The cage flies, tumbles, and sheds
   struts: pine splinters into halves + wood chips, iron throws sparks, hard hits
   shrink the lantern flame (`−38 FLAME` popups) and kick up dust rings.
4. **Improve** — "Retry Build" keeps your cage. Add iron where it snapped, rubber
   where the lantern took the hit, trim weight to fly further.

## Levels & stars

- **Level 1 · Short Hop** — flat sand, ring at 25 m, par 100¢
- **Level 2 · Rock Garden** — boulders, ring at 35 m, par 120¢
- **Level 3 · Long Gorge** — wind + river gap, ring at 50 m, par 140¢

Each level awards 3 stars: **Delivered** (lantern rests in the ring, flame alive),
**Bright** (flame ≥ 50% on landing), **Thrifty** (spent at or under par). 9 stars total.

## Tech

- Hand-written physics core (`src/physics.js`): verlet point masses, beam length
  constraints, ground + boulder-box collisions, strain breakage. No physics library.
- Three.js r149 vendored as `game/vendor/three.min.js`. Static files only, no build
  step, no network at runtime — open `game/index.html` in desktop Chrome.
- Deterministic screenshots: `?shot=cover|build|flight|result&seed=1` stages a
  frozen frame of the real game with a fixed seed.

## Files

| File | Job |
| --- | --- |
| `src/main.js` | Game state machine: menu → build → flight → result |
| `src/physics.js` | Verlet core, constraints, collisions, breakage |
| `src/parts.js` | Part definitions, costs, strain tints |
| `src/builder.js` | 7×7×7 snap lattice, strut placement, starter cage |
| `src/world.js` | Canyon, cliffs, sling, boulders, river, target ring |
| `src/renderer.js` | Three.js scene, sun + fog, cage meshes, camera |
| `src/fx.js` | Chips, sparks, dust rings, screen shake, popups |
| `src/levels.js` | Level definitions, budget, ring positions |
| `src/goals.js` | Flame damage, delivery check, star scoring |
| `src/input.js` | Mouse picking, orbit/zoom, keyboard |
| `src/shots.js` | Deterministic `?shot=` staging for screenshots |
| `src/hud.js` | DOM HUD: flame bar, budget, toolbar, result card |
| `src/rng.js` | Seeded random source |

## Run

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

## License

MIT — see `LICENSE`.
