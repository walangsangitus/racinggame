import { TRACKS, buildTrack, findNearestTrackPoint } from './tracks.js';
import { CAR_CLASSES, RIVAL_PROFILES } from './cars.js';
import { createCarState, stepCarPhysics, resolveCarCollisions } from './physics.js';
import { computeAiControls } from './ai.js';
import { createEffects3D, createRenderer3D } from './renderer3d.js';
import { renderHud, formatTime } from './hud.js';
import { createAudioEngine } from './audio.js';

const glCanvas = document.getElementById('game-canvas');
const hudCanvas = document.getElementById('hud-canvas');
const hudCtx = hudCanvas.getContext('2d');

const menuOverlay = document.getElementById('menu-overlay');
const finishOverlay = document.getElementById('finish-overlay');
const trackListEl = document.getElementById('track-list');
const carListEl = document.getElementById('car-list');
const startRaceBtn = document.getElementById('start-race-btn');
const soundToggleBtn = document.getElementById('sound-toggle');
const menuBtn = document.getElementById('menu-btn');
const retryBtn = document.getElementById('retry-btn');

const finishBadgeEl = document.getElementById('finish-badge');
const finishHeadlineEl = document.getElementById('finish-headline');
const finishStatsEl = document.getElementById('finish-stats');
const finishStandingsEl = document.getElementById('finish-standings');

const audio = createAudioEngine();
const effects = createEffects3D();
const renderer3d = createRenderer3D(glCanvas);

const keys = new Set();
let selectedTrackId = TRACKS[0].id;
let selectedCarId = CAR_CLASSES[0].id;

const state = {
  phase: 'menu', // 'menu' | 'countdown' | 'racing' | 'finished'
  track: buildTrack(TRACKS[0]),
  cars: [],
  playerCar: null,
  standings: [],
  effects,
  raceTimeMs: 0,
  countdownTimerMs: 0,
  countdownLights: 0,
  bannerText: '',
  bannerTimerMs: 0,
  lastPlayerLap: 1,
};

function resizeCanvases() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  hudCanvas.width = Math.floor(w * dpr);
  hudCanvas.height = Math.floor(h * dpr);
  hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderer3d.resize(w, h);
}
window.addEventListener('resize', resizeCanvases);
resizeCanvases();

window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  if (e.code === 'KeyR' && state.phase === 'racing' && state.playerCar) {
    resetCarToTrack(state.playerCar);
  }
  if (e.code === 'KeyC' && (state.phase === 'racing' || state.phase === 'countdown')) {
    renderer3d.cycleCamera();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

function resetCarToTrack(car) {
  const nearest = findNearestTrackPoint(state.track, car.x, car.y, car.trackIndex);
  car.x = nearest.sample.x;
  car.y = nearest.sample.y;
  car.vx = 0;
  car.vy = 0;
  car.angle = Math.atan2(nearest.sample.ty, nearest.sample.tx);
}

function getGridSpawns(track) {
  const n = track.samples.length;
  const halfW = track.width * 0.5;
  const spawns = [];
  for (let slot = 0; slot < 6; slot++) {
    const idx = (n - 4 - slot * 3 + n) % n;
    const s = track.samples[idx];
    const side = slot % 2 === 0 ? -1 : 1;
    spawns.push({
      x: s.x + s.nx * side * (halfW * 0.36),
      y: s.y + s.ny * side * (halfW * 0.36),
      angle: Math.atan2(s.ty, s.tx),
      index: idx,
      totalSamples: n,
    });
  }
  return spawns;
}

function setupRace(isDemo) {
  const trackDef = TRACKS.find((t) => t.id === selectedTrackId) ?? TRACKS[0];
  const playerDef = CAR_CLASSES.find((c) => c.id === selectedCarId) ?? CAR_CLASSES[0];
  state.track = buildTrack(trackDef);
  effects.reset();

  const spawns = getGridSpawns(state.track);
  const cars = [];

  for (let i = 0; i < RIVAL_PROFILES.length; i++) {
    const rival = RIVAL_PROFILES[i];
    const rDef = CAR_CLASSES.find((c) => c.id === rival.classId) ?? CAR_CLASSES[1];
    cars.push(
      createCarState(rDef, spawns[i], {
        id: `rival-${i}`,
        name: rival.name,
        color: rival.color,
        accent: rival.accent,
        underglow: rival.underglow,
        pace: rival.pace,
        isPlayer: false,
      })
    );
  }

  const playerCar = createCarState(playerDef, spawns[5], {
    id: 'player',
    name: 'YOU',
    isPlayer: !isDemo,
    pace: 1.0,
  });
  cars.push(playerCar);

  state.cars = cars;
  state.playerCar = playerCar;
  state.standings = [...cars];
  state.raceTimeMs = 0;
  state.lastPlayerLap = 1;
  state.bannerText = '';
  state.bannerTimerMs = 0;

  renderer3d.buildTrackScene(state.track, state.cars);

  if (isDemo) {
    state.phase = 'menu';
    state.countdownLights = 0;
  } else {
    state.phase = 'countdown';
    state.countdownTimerMs = 0;
    state.countdownLights = 1;
    audio.startEngine();
    audio.playCountdownBeep();
  }
}

function renderSelectors() {
  trackListEl.innerHTML = '';
  for (const t of TRACKS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `option-btn${t.id === selectedTrackId ? ' selected' : ''}`;
    btn.innerHTML = `
      <div>
        <div class="option-name">${t.name}</div>
        <div class="option-meta">${t.laps} Laps · ${t.subtitle}</div>
      </div>
    `;
    btn.addEventListener('click', () => {
      selectedTrackId = t.id;
      renderSelectors();
      setupRace(true);
    });
    trackListEl.appendChild(btn);
  }

  carListEl.innerHTML = '';
  for (const c of CAR_CLASSES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `option-btn${c.id === selectedCarId ? ' selected' : ''}`;
    btn.innerHTML = `
      <div>
        <div class="option-name">${c.name}</div>
        <div class="option-meta">${c.role}</div>
      </div>
      <span class="car-swatch" style="background:${c.color}"></span>
    `;
    btn.addEventListener('click', () => {
      selectedCarId = c.id;
      renderSelectors();
      setupRace(true);
    });
    carListEl.appendChild(btn);
  }
}

function getPlayerControls() {
  const throttle = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0;
  const brake = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0;
  let steer = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) steer -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) steer += 1;
  const drift = keys.has('Space');
  const boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
  return { throttle, brake, steer, drift, boost };
}

function updateStandings() {
  state.standings.sort((a, b) => {
    if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.raceProgress - a.raceProgress;
  });
}

function showFinishScreen() {
  state.phase = 'finished';
  audio.playFinishFanfare();
  updateStandings();

  const pos = state.standings.indexOf(state.playerCar) + 1;
  finishBadgeEl.textContent = pos <= 3 ? 'PODIUM FINISH' : 'RACE COMPLETE';
  finishHeadlineEl.textContent = `P${pos} — ${pos === 1 ? 'VICTORY!' : pos <= 3 ? 'PODIUM!' : 'FINISHED'}`;

  finishStatsEl.innerHTML = `
    <div class="stat-box">
      <div class="stat-label">TOTAL TIME</div>
      <div class="stat-value">${formatTime(state.playerCar.finishTimeMs)}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">BEST LAP</div>
      <div class="stat-value">${formatTime(state.playerCar.bestLapMs)}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">TRACK</div>
      <div class="stat-value">${state.track.name.split(' ')[0]}</div>
    </div>
  `;

  finishStandingsEl.innerHTML = state.standings
    .map((car, i) => {
      const gapText = car.finished ? formatTime(car.finishTimeMs) : `Lap ${Math.min(car.lap, state.track.laps)}`;
      return `
        <div class="standing-row${car === state.playerCar ? ' player' : ''}">
          <span>P${i + 1} · ${car.name}</span>
          <span>${gapText}</span>
        </div>
      `;
    })
    .join('');

  finishOverlay.classList.remove('hidden');
}

startRaceBtn.addEventListener('click', () => {
  menuOverlay.classList.add('hidden');
  finishOverlay.classList.add('hidden');
  setupRace(false);
});

retryBtn.addEventListener('click', () => {
  finishOverlay.classList.add('hidden');
  setupRace(false);
});

menuBtn.addEventListener('click', () => {
  finishOverlay.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
  setupRace(true);
});

soundToggleBtn.addEventListener('click', () => {
  const next = !audio.isEnabled();
  audio.setEnabled(next);
  soundToggleBtn.textContent = `Audio: ${next ? 'ON' : 'OFF'}`;
});

let lastFrameTime = performance.now();

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;

  if (state.phase === 'countdown') {
    state.countdownTimerMs += dt * 1000;
    const nextLights = Math.min(5, Math.floor(state.countdownTimerMs / 580) + 1);
    if (nextLights !== state.countdownLights && state.countdownTimerMs < 2900) {
      state.countdownLights = nextLights;
      audio.playCountdownBeep();
    }
    if (state.countdownTimerMs >= 3200) {
      state.phase = 'racing';
      state.countdownLights = 0;
      state.bannerText = 'LIGHTS OUT — GO!';
      state.bannerTimerMs = 1500;
      audio.playGoBeep();
    }
    audio.updateEngine(0, state.playerCar.topSpeed, false);
  } else if (state.phase === 'racing' || state.phase === 'menu') {
    state.raceTimeMs += dt * 1000;

    if (state.bannerTimerMs > 0) {
      state.bannerTimerMs -= dt * 1000;
      if (state.bannerTimerMs <= 0) state.bannerText = '';
    }

    for (const car of state.cars) {
      const controls =
        car === state.playerCar && state.phase === 'racing'
          ? getPlayerControls()
          : computeAiControls(car, state.cars, state.playerCar, state.track);
      stepCarPhysics(car, controls, state.track, dt, state.raceTimeMs, effects);
    }

    resolveCarCollisions(state.cars, effects);
    updateStandings();

    if (state.phase === 'racing' && state.playerCar) {
      if (state.playerCar.lap > state.lastPlayerLap && !state.playerCar.finished) {
        state.lastPlayerLap = state.playerCar.lap;
        audio.playLapChime();
        if (state.playerCar.lap === state.track.laps) {
          state.bannerText = 'FINAL LAP!';
          state.bannerTimerMs = 2000;
        }
      }
      if (state.playerCar.finished) {
        showFinishScreen();
      }
      audio.updateEngine(state.playerCar.speed, state.playerCar.topSpeed, true);
    }
  }

  effects.update(dt);
  renderer3d.render(state, dt);

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  hudCtx.clearRect(0, 0, vw, vh);
  if (state.phase !== 'menu') {
    renderHud(hudCtx, vw, vh, state);
  }

  requestAnimationFrame(frame);
}

renderSelectors();
setupRace(true);
requestAnimationFrame(frame);
