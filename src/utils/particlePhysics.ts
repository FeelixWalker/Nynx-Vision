export type Particle = { x: number; y: number; vx: number; vy: number; phase: number; depth: number; size: number };
export type Wave = { x: number; y: number; age: number };
export function springStep(position: number, velocity: number, target: number, dt: number) {
  const step = Math.max(0, Math.min(.04, dt));
  const nextVelocity = (velocity + (target - position) * 160 * step) * Math.exp(-20 * step);
  return [position + nextVelocity * step, nextVelocity] as const;
}

export function roundedPerimeterPoint(width: number, height: number, radius: number, progress: number) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  const horizontal = width - 2 * r, vertical = height - 2 * r, arc = Math.PI * r / 2;
  const length = 2 * horizontal + 2 * vertical + 4 * arc;
  let distance = ((progress % 1) + 1) % 1 * length;
  const segments = [horizontal, arc, vertical, arc, horizontal, arc, vertical, arc];
  for (let i = 0; i < segments.length; i++) {
    if (distance <= segments[i] || i === 7) {
      if (i === 0) return { x: r + distance, y: 0 };
      if (i === 2) return { x: width, y: r + distance };
      if (i === 4) return { x: width - r - distance, y: height };
      if (i === 6) return { x: 0, y: height - r - distance };
      const corner = (i - 1) / 2, angle = -Math.PI / 2 + corner * Math.PI / 2 + (r ? distance / r : 0);
      return { x: [width - r, width - r, r, r][corner] + Math.cos(angle) * r, y: [r, height - r, height - r, r][corner] + Math.sin(angle) * r };
    }
    distance -= segments[i];
  }
  return { x: r, y: 0 };
}
export function advanceParticle(p: Particle, seconds: number, width: number, height: number, speed: number, cursor: { x: number; y: number } | null, strength: number, waves: Wave[]) {
  const dt = Math.min(.04, Math.max(0, seconds));
  p.phase += dt;
  p.vx += Math.sin(p.phase * .6 + p.depth * 9) * dt * 2;
  p.vy += Math.cos(p.phase * .4 + p.depth * 6) * dt * 2;
  if (cursor && strength > 0) {
    const dx = p.x - cursor.x, dy = p.y - cursor.y, distance = Math.hypot(dx, dy);
    if (distance < 125) {
      const force = (1 - distance / 125) * strength * 160 * dt;
      p.vx += (distance > .01 ? dx / distance : 1) * force;
      p.vy += (distance > .01 ? dy / distance : 0) * force;
    }
  }
  for (const wave of waves) {
    const dx = p.x - wave.x, dy = p.y - wave.y, distance = Math.hypot(dx, dy);
    if (distance > .01 && Math.abs(distance - wave.age * 180) < 24) {
      const force = (1 - wave.age / 1.4) * 130 * dt;
      p.vx += dx / distance * force; p.vy += dy / distance * force;
    }
  }
  const damping = Math.pow(.97, dt * 60);
  p.vx = Math.max(-90, Math.min(90, p.vx * damping));
  p.vy = Math.max(-90, Math.min(90, p.vy * damping));
  p.x += (p.vx + Math.sin(p.phase + p.depth) * 5) * dt * speed;
  p.y += (p.vy - 8 - p.depth * 6) * dt * speed;
  if (p.x < -12) p.x = width + 12;
  if (p.x > width + 12) p.x = -12;
  if (p.y < -12) p.y = height + 12;
  if (p.y > height + 12) p.y = -12;
}
export function particleBudget(area: number, density: number, quality: "low" | "balanced" | "high") {
  const cap = quality === "low" ? 36 : quality === "high" ? 150 : 80;
  return Math.max(0, Math.min(cap, Math.round(area / 14000 * density)));
}
