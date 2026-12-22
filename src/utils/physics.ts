/**
 * Computes steady-state cycling speed (m/s) from power, gradient, and surface resistance
 * using Newton-Raphson iteration on the standard road cycling power equation:
 * P = v * (F_gravity + F_rolling + F_aero)
 */
export function calculateCyclingSpeedMs(
  powerWatts: number,
  gradePercent: number,
  crr = 0.004,
  cw = 0.51,
  massKg = 78
): number {
  if (powerWatts <= 1) return 0;

  const g = 9.80665;
  const rho = 1.225;
  const grade = gradePercent / 100;
  const fGravity = massKg * g * Math.sin(Math.atan(grade));
  const fRolling = massKg * g * Math.cos(Math.atan(grade)) * crr;
  const aeroFactor = 0.5 * rho * cw;

  // Initial guess in m/s
  let v = 6.0;
  for (let i = 0; i < 12; i++) {
    const fTotal = fGravity + fRolling + aeroFactor * v * v;
    const pEst = v * fTotal;
    const dpDv = fGravity + fRolling + 3 * aeroFactor * v * v;
    if (Math.abs(dpDv) < 1e-5) break;
    const nextV = v - (pEst - powerWatts) / dpDv;
    v = Math.max(0.5, Math.min(28, nextV));
  }

  return v;
}

/**
 * Computes the effective simulation grade (%) to send to the Wahoo Kickr.
 * Caps combined route + detour grade at +10.0% so penalties remain pedalable,
 * then applies the virtual gear offset (0.55% per gear).
 */
export function computeKickrTargetGrade(
  routeGradePercent: number,
  detourExtraGradePercent: number,
  virtualGear: number,
  neutralGear = 12
): number {
  const MAX_ROAD_AND_DETOUR_GRADE = 10.0;
  const roadGrade = Math.min(MAX_ROAD_AND_DETOUR_GRADE, routeGradePercent + detourExtraGradePercent);
  const gearOffset = (virtualGear - neutralGear) * 0.55;
  return roadGrade + gearOffset;
}
