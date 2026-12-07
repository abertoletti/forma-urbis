/** Move the displayed year toward the target with exponential damping and a minimum speed, snapping at the endpoint. */
export function stepTowards(current, target, dt, tau = 0.16, speedMinimum = 12) {
  const d = target - current;
  const step = Math.max(Math.abs(d) * (1 - Math.exp(-dt / tau)), speedMinimum * dt);
  return step >= Math.abs(d) ? target : current + Math.sign(d) * step;
}
