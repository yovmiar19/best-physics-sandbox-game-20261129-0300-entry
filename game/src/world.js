// world.js — the high-desert canyon: terraced sandstone cliffs, a flat sand floor,
// a wooden sling frame on the cliff top, boulders, a river far below in the gorge,
// and the glowing gold target ring. Pure data + Three.js mesh building; no game logic.
import { makeRng, range } from './rng.js';

export const CLIFF_TOP = 6.0; // cliff-top height; the canyon floor is y = 0

// Ground height: flat sand beyond the cliff edge, a river dip in the gorge level.
export function groundHeight(level, x, z) {
  if (level && level.river && x > 22 && x < 34) return -1.2; // river channel
  if (x < 2) return CLIFF_TOP; // the cliff-top plateau the sling stands on
  // Gentle sand undulation past the cliff.
  return 0.15 * Math.sin(x * 0.35 + z * 0.2) + 0.1 * Math.cos(z * 0.5);
}

export function buildWorld(scene, THREE, level, rngSeed) {
  const rng = makeRng(rngSeed || 7);
  const group = new THREE.Group();
  scene.add(group);
  const strata = [0xC8643B, 0xE39A5B, 0x8A4A2F, 0xD97B4A];

  // Canyon floor: a wide sand plane with a warm gradient look via vertex colours.
  const floorGeo = new THREE.PlaneGeometry(120, 70, 60, 24);
  floorGeo.rotateX(-Math.PI / 2);
  const pos = floorGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + 30, z = pos.getZ(i);
    pos.setY(i, x < 2 ? CLIFF_TOP : groundHeight(level, x, z));
  }
  floorGeo.computeVertexNormals();
  const floor = new THREE.Mesh(floorGeo, new THREE.MeshLambertMaterial({ color: 0xD9A066 }));
  floor.position.set(30, 0, 0);
  floor.receiveShadow = true;
  group.add(floor);

  // Cliff face: stacked strata boxes stepping down from the plateau to the sand.
  for (let i = 0; i < 5; i++) {
    const h = CLIFF_TOP - i * 1.2;
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.3, 46),
      new THREE.MeshLambertMaterial({ color: strata[i % strata.length], flatShading: true }),
    );
    slab.position.set(1.2 - i * 0.3, h - 0.6, 0);
    slab.castShadow = true; slab.receiveShadow = true;
    group.add(slab);
  }

  // Far canyon walls, left and right, fading into the blue fog.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(14, 7 + rng() * 4, 8),
        new THREE.MeshLambertMaterial({ color: strata[(i + 1) % strata.length], flatShading: true }),
      );
      wall.position.set(18 + i * 15 + rng() * 3, 3.5, side * (26 + rng() * 4));
      group.add(wall);
    }
  }

  // Sagebrush clusters scattered on the sand.
  const bushMat = new THREE.MeshLambertMaterial({ color: 0x7A8B5A, flatShading: true });
  for (let i = 0; i < 26; i++) {
    const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35 + rng() * 0.3, 0), bushMat);
    const bx = 6 + rng() * 55, bz = (rng() - 0.5) * 34;
    bush.position.set(bx, groundHeight(level, bx, bz) + 0.3, bz);
    bush.scale.y = 0.7;
    group.add(bush);
  }

  // River: a blue strip in the gorge channel (Long Gorge only).
  if (level.river) {
    const river = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 60),
      new THREE.MeshLambertMaterial({ color: 0x4A7FA5, transparent: true, opacity: 0.85 }),
    );
    river.rotation.x = -Math.PI / 2;
    river.position.set(28, -1.1, 0);
    group.add(river);
  }

  // Boulders: sandstone boxes the cage can smash into.
  const boulderMeshes = [];
  const bMat = new THREE.MeshLambertMaterial({ color: 0x9A6B4A, flatShading: true });
  for (const b of level.boulders) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.s, b.s * 0.9, b.s), bMat);
    m.position.set(b.x, groundHeight(level, b.x, b.z) + b.s * 0.42, b.z);
    m.rotation.y = rng() * 0.8;
    m.castShadow = true;
    group.add(m);
    boulderMeshes.push({
      minX: b.x - b.s / 2, maxX: b.x + b.s / 2,
      minY: groundHeight(level, b.x, b.z), maxY: groundHeight(level, b.x, b.z) + b.s * 0.9,
      minZ: b.z - b.s / 2, maxZ: b.z + b.s / 2,
    });
  }

  // Wooden sling frame on the cliff top: two posts, a crossbar, and the pouch.
  const wood = new THREE.MeshLambertMaterial({ color: 0x6B4A2F });
  for (const dz of [-1.2, 1.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.2, 6), wood);
    post.position.set(-0.4, CLIFF_TOP + 1.6, dz);
    post.castShadow = true;
    group.add(post);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.8, 6), wood);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(-0.4, CLIFF_TOP + 3.1, 0);
  group.add(bar);

  // The gold target ring: a glowing torus flat on the sand + a light pillar.
  const ring = new THREE.Group();
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.16, 10, 40),
    new THREE.MeshBasicMaterial({ color: 0xFFC93C }),
  );
  torus.rotation.x = Math.PI / 2;
  ring.add(torus);
  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.2, 6, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xFFC93C, transparent: true, opacity: 0.12, side: THREE.DoubleSide }),
  );
  pillar.position.y = 3;
  ring.add(pillar);
  ring.position.set(level.distance, groundHeight(level, level.distance, 0) + 0.25, 0);
  group.add(ring);

  return { group, boulderBoxes: boulderMeshes, ring };
}
