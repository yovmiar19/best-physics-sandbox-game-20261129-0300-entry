// goals.js — scoring: what counts as delivered, how many stars, and the result card.
// The lantern IS the health bar: flame starts at 100 and shrinks with hard hits.
// A hit's damage scales with impact speed past a safe threshold.
export const FLAME_START = 100;

export function damageFromImpact(speed) {
  if (speed < 3.5) return 0;
  return Math.min(30, Math.round((speed - 3.5) * 2.5));
}

export function flameAfterHit(flame, speed) {
  return Math.max(0, flame - damageFromImpact(speed));
}

// Did the lantern come to rest inside the gold ring?
export function isDelivered(lanternPos, level) {
  const dx = lanternPos.x - level.distance;
  const dz = lanternPos.z - 0;
  return Math.hypot(dx, dz) < 3.0;
}

export function scoreStars({ delivered, flame, spent, par }) {
  let stars = 0;
  if (delivered && flame > 0) stars += 1;
  if (delivered && flame >= 50) stars += 1;
  if (delivered && spent <= par) stars += 1;
  return stars;
}

export function starString(n) { return '★'.repeat(n) + '☆'.repeat(3 - n); }

// Peak impact in newtons, for the result card: force ~= mass * speed / contact time.
export function impactNewtons(massKg, speed) {
  return Math.round(massKg * speed / 0.12);
}
