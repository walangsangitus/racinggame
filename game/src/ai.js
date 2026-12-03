// AI spline follower with corner braking lookahead, overtaking, and pack pacing.

export function computeAiControls(car, allCars, playerCar, track) {
  const samples = track.samples;
  const n = samples.length;
  const idx = car.trackIndex;

  // Look ahead farther at higher speeds
  const lookAheadSteps = Math.round(7 + (car.speed / car.topSpeed) * 14);
  const targetSample = samples[(idx + lookAheadSteps) % n];

  // Check for slower car directly ahead to pick an overtaking lane
  let laneOffset = Math.sin((car.id.charCodeAt(0) % 5) * 1.3) * (track.width * 0.14);
  for (const other of allCars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 110) {
      const forwardDot = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
      if (forwardDot > 15) {
        const sideDot = -dx * Math.sin(car.angle) + dy * Math.cos(car.angle);
        laneOffset += sideDot >= 0 ? -track.width * 0.24 : track.width * 0.24;
        break;
      }
    }
  }

  const maxLane = track.width * 0.34;
  laneOffset = Math.max(-maxLane, Math.min(maxLane, laneOffset));

  const tx = targetSample.x + targetSample.nx * laneOffset;
  const ty = targetSample.y + targetSample.ny * laneOffset;

  const desiredAngle = Math.atan2(ty - car.y, tx - car.x);
  let angleDiff = desiredAngle - car.angle;
  while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
  while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

  const steer = Math.max(-1, Math.min(1, angleDiff * 2.4));

  // Corner braking lookahead: inspect upcoming curvature
  let maxUpcomingCurvature = 0;
  for (let step = 4; step <= 22; step += 2) {
    const c = Math.abs(samples[(idx + step) % n].curvature);
    if (c > maxUpcomingCurvature) maxUpcomingCurvature = c;
  }

  // Subtle rubber-banding keeps the field competitive without feeling fake
  let packFactor = 1.0;
  if (playerCar && !playerCar.finished) {
    const gap = car.raceProgress - playerCar.raceProgress;
    if (gap > 0.25) packFactor = 0.94;
    else if (gap < -0.25) packFactor = 1.05;
  }

  const cornerTargetSpeed =
    maxUpcomingCurvature > 0.22
      ? car.topSpeed * 0.56
      : maxUpcomingCurvature > 0.12
      ? car.topSpeed * 0.76
      : car.topSpeed * 1.02;

  const desiredSpeed = cornerTargetSpeed * car.pace * packFactor;
  let throttle = 1;
  let brake = 0;

  if (car.speed > desiredSpeed + 35) {
    throttle = 0;
    brake = Math.min(1, (car.speed - desiredSpeed) / 140);
  } else if (car.speed > desiredSpeed) {
    throttle = 0.45;
  }

  const boost =
    maxUpcomingCurvature < 0.08 &&
    Math.abs(angleDiff) < 0.14 &&
    car.boostEnergy > 0.55 &&
    car.raceProgress < (playerCar ? playerCar.raceProgress : 0);

  return {
    throttle,
    brake,
    steer,
    drift: Math.abs(angleDiff) > 0.55 && car.speed > 340,
    boost,
  };
}
