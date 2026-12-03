import { findNearestTrackPoint } from './tracks.js';

export function createCarState(carDef, spawn, options = {}) {
  return {
    id: options.id ?? carDef.id,
    name: options.name ?? carDef.name,
    isPlayer: Boolean(options.isPlayer),
    pace: options.pace ?? 1.0,
    classId: carDef.id,
    color: options.color ?? carDef.color,
    accent: options.accent ?? carDef.accent,
    underglow: options.underglow ?? carDef.underglow,
    rimColor: options.rimColor ?? carDef.rimColor,
    trim: carDef.trim,
    length: carDef.length,
    width: carDef.width,
    topSpeed: carDef.topSpeed,
    accel: carDef.accel,
    brakeForce: carDef.brakeForce,
    turnRate: carDef.turnRate,
    lateralGrip: carDef.lateralGrip,
    driftGrip: carDef.driftGrip,
    offroadDrag: carDef.offroadDrag,

    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    angle: spawn.angle,
    speed: 0,
    steerInput: 0,
    throttleInput: 0,
    braking: false,
    drifting: false,
    boosting: false,
    offroad: false,
    boostEnergy: 0.6,
    slipAngle: 0,

    trackIndex: spawn.index,
    lap: 1,
    maxIndexReached: 0,
    lapStartTime: 0,
    bestLapMs: Infinity,
    lastLapMs: null,
    finished: false,
    finishTimeMs: Infinity,
    raceProgress: spawn.index / spawn.totalSamples - 1,
  };
}

export function stepCarPhysics(car, controls, track, dt, raceTimeMs, effects) {
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);

  // Decompose world velocity into car-local forward and lateral components
  let forwardVel = car.vx * cos + car.vy * sin;
  let lateralVel = -car.vx * sin + car.vy * cos;

  car.throttleInput = controls.throttle;
  car.steerInput = controls.steer;
  car.braking = controls.brake > 0.1;

  // Check surface (asphalt vs off-road grass/gravel)
  const nearest = findNearestTrackPoint(track, car.x, car.y, car.trackIndex);
  const halfWidth = track.width * 0.5;
  car.offroad = nearest.dist > halfWidth + 4;

  const isDrifting =
    (controls.drift && Math.abs(forwardVel) > 160) ||
    Math.abs(lateralVel) > 125;
  car.drifting = isDrifting;

  // Boost activation
  const wantsBoost = controls.boost && car.boostEnergy > 0.04 && controls.throttle > 0.1;
  car.boosting = wantsBoost;
  if (wantsBoost) {
    car.boostEnergy = Math.max(0, car.boostEnergy - dt * 0.42);
  } else {
    // Passive slight regen + drift bonus regen
    const driftBonus = isDrifting && !car.offroad ? 0.16 : 0.025;
    car.boostEnergy = Math.min(1, car.boostEnergy + dt * driftBonus);
  }

  // Acceleration & braking
  const surfaceTopSpeed = car.topSpeed * (car.offroad ? car.offroadDrag : 1.0) * car.pace * (wantsBoost ? 1.18 : 1.0);
  const accelPower = car.accel * (wantsBoost ? 1.45 : 1.0) * (car.offroad ? 0.72 : 1.0);

  if (controls.throttle > 0) {
    forwardVel += controls.throttle * accelPower * dt;
  }
  if (controls.brake > 0) {
    if (forwardVel > 25) {
      forwardVel -= controls.brake * car.brakeForce * dt;
    } else {
      forwardVel -= controls.brake * (car.accel * 0.52) * dt;
    }
  }

  // Rolling resistance & aerodynamic drag
  const drag = car.offroad ? 2.4 : 0.48;
  forwardVel -= forwardVel * drag * dt;
  forwardVel = Math.max(-200, Math.min(surfaceTopSpeed, forwardVel));

  // Steering: speed-sensitive with front-bite bonus under trail-braking
  const speedRatio = Math.min(1, Math.abs(forwardVel) / 140);
  const reverseSign = forwardVel >= -10 ? 1 : -1;
  const trailBrakeBite = car.braking && forwardVel > 160 ? 1.16 : 1.0;
  const driftTurnBonus = controls.drift ? 1.24 : 1.0;
  const highSpeedStabilizer = 1 - Math.min(0.32, (Math.abs(forwardVel) / car.topSpeed) * 0.32);

  car.angle +=
    controls.steer *
    car.turnRate *
    speedRatio *
    reverseSign *
    trailBrakeBite *
    driftTurnBonus *
    highSpeedStabilizer *
    dt;

  // Lateral tire grip (lower while handbrake/drifting so tail steps out)
  const activeGrip = (controls.drift ? car.driftGrip : car.lateralGrip) * (car.offroad ? 0.68 : 1.0);
  lateralVel -= lateralVel * Math.min(1, activeGrip * dt);

  // Reconstruct world velocity
  const newCos = Math.cos(car.angle);
  const newSin = Math.sin(car.angle);
  car.vx = forwardVel * newCos - lateralVel * newSin;
  car.vy = forwardVel * newSin + lateralVel * newCos;

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.slipAngle = Math.atan2(lateralVel, Math.abs(forwardVel) + 1);

  // Hard outer boundary cushion so cars never get lost far off-track
  const maxEscape = halfWidth + 145;
  if (nearest.dist > maxEscape) {
    const pushDx = nearest.sample.x - car.x;
    const pushDy = nearest.sample.y - car.y;
    const pushLen = Math.hypot(pushDx, pushDy) || 1;
    const nx = pushDx / pushLen;
    const ny = pushDy / pushLen;
    car.x = nearest.sample.x - nx * maxEscape;
    car.y = nearest.sample.y - ny * maxEscape;

    const vn = car.vx * nx + car.vy * ny;
    if (vn < 0) {
      car.vx -= 1.45 * vn * nx;
      car.vy -= 1.45 * vn * ny;
      car.vx *= 0.78;
      car.vy *= 0.78;
      if (effects && Math.abs(vn) > 80) {
        effects.spawnSparks(car.x, car.y, 6);
      }
    }
  }

  // Emit visual skidmarks & tire smoke/dust
  if (effects) {
    const rearX = car.x - newCos * (car.length * 0.42);
    const rearY = car.y - newSin * (car.length * 0.42);
    if ((isDrifting || (car.braking && car.speed > 260)) && !car.offroad) {
      const sideOffset = car.width * 0.38;
      effects.addSkid(
        rearX - newSin * sideOffset,
        rearY + newCos * sideOffset,
        rearX + newSin * sideOffset,
        rearY - newCos * sideOffset,
        Math.min(0.65, Math.abs(lateralVel) / 240 + 0.25)
      );
      if (Math.random() < 0.65) {
        effects.spawnSmoke(rearX, rearY, '#e2e8f0', 0.35);
      }
    } else if (car.offroad && car.speed > 120 && Math.random() < 0.5) {
      effects.spawnSmoke(rearX, rearY, '#8b7355', 0.42);
    }
  }

  // Update lap & progress tracking
  const n = track.samples.length;
  const prevIdx = car.trackIndex;
  const nextIdx = nearest.index;

  // Detect checkpoint advancement
  if (nextIdx > car.maxIndexReached && nextIdx - car.maxIndexReached < n * 0.5) {
    car.maxIndexReached = nextIdx;
  }

  // Crossed start/finish line forward (from last 15% of track into first 15%)
  if (prevIdx > n * 0.85 && nextIdx < n * 0.15 && car.maxIndexReached > n * 0.65) {
    const lapTime = raceTimeMs - car.lapStartTime;
    if (lapTime > 4000) {
      car.lastLapMs = lapTime;
      if (lapTime < car.bestLapMs) car.bestLapMs = lapTime;
      car.lapStartTime = raceTimeMs;
      car.lap += 1;
      car.maxIndexReached = nextIdx;

      if (!car.finished && car.lap > track.laps) {
        car.finished = true;
        car.finishTimeMs = raceTimeMs;
      }
    }
  }

  car.trackIndex = nextIdx;
  car.raceProgress = (car.lap - 1) + nextIdx / n;
}

export function resolveCarCollisions(cars, effects) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = (a.width + b.width) * 0.62;
      const dist = Math.hypot(dx, dy);

      if (dist > 0 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;
        if (velAlongNormal < 0) {
          const impulse = -0.85 * velAlongNormal;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;

          if (effects && Math.abs(velAlongNormal) > 95) {
            effects.spawnSparks((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 5);
          }
        }
      }
    }
  }
}
