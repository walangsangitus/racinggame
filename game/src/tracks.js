// Closed Catmull-Rom circuit definitions, geometry sampling, and deterministic scenery.

export const TRACKS = [
  {
    id: 'aurelia',
    name: 'Aurelia Dusk Harbor',
    subtitle: 'Twilight coastal S-bends & marina straight',
    laps: 3,
    width: 196,
    theme: {
      ground: '#223b30',
      groundAlt: '#1b3027',
      water: '#123e5e',
      waterShore: '#736553',
      asphalt: '#2e3442',
      asphaltEdge: '#cbd5e1',
      kerbA: '#e11d48',
      kerbB: '#f1f5f9',
      isNight: true,
      duskMode: 'harbor',
      ambientLight: 0.75,
    },
    controlPoints: [
      { x: 0, y: 0 },
      { x: 680, y: -20 },
      { x: 1280, y: 40 },
      { x: 1580, y: 380 },
      { x: 1320, y: 780 },
      { x: 860, y: 660 },
      { x: 560, y: 980 },
      { x: 80, y: 1120 },
      { x: -460, y: 920 },
      { x: -320, y: 520 },
      { x: -640, y: 260 },
      { x: -520, y: -120 },
    ],
  },
  {
    id: 'kurogane',
    name: 'Kurogane Midnight Pass',
    subtitle: 'Evening mountain hairpins & heavy braking',
    laps: 3,
    width: 174,
    theme: {
      ground: '#26362b',
      groundAlt: '#1e2b22',
      water: null,
      waterShore: null,
      asphalt: '#2b303c',
      asphaltEdge: '#cbd5e1',
      kerbA: '#f59e0b',
      kerbB: '#1e293b',
      isNight: true,
      duskMode: 'mountain',
      ambientLight: 0.72,
    },
    controlPoints: [
      { x: 0, y: 0 },
      { x: 760, y: 0 },
      { x: 1220, y: 180 },
      { x: 1140, y: 560 },
      { x: 620, y: 460 },
      { x: 460, y: 820 },
      { x: 960, y: 1020 },
      { x: 780, y: 1360 },
      { x: 120, y: 1260 },
      { x: -320, y: 940 },
      { x: -160, y: 540 },
      { x: -580, y: 320 },
      { x: -480, y: -80 },
    ],
  },
  {
    id: 'solstice',
    name: 'Solstice Dusk Ring',
    subtitle: 'High-speed floodlit stadium circuit',
    laps: 4,
    width: 212,
    theme: {
      ground: '#151b26',
      groundAlt: '#10151e',
      water: null,
      waterShore: null,
      asphalt: '#1e222b',
      asphaltEdge: '#64748b',
      kerbA: '#06b6d4',
      kerbB: '#f97316',
      isNight: true,
      ambientLight: 0.42,
    },
    controlPoints: [
      { x: 0, y: 0 },
      { x: 860, y: 0 },
      { x: 1520, y: 120 },
      { x: 1740, y: 520 },
      { x: 1440, y: 940 },
      { x: 820, y: 1060 },
      { x: 240, y: 880 },
      { x: -360, y: 1020 },
      { x: -820, y: 740 },
      { x: -840, y: 260 },
      { x: -520, y: -40 },
    ],
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildTrack(trackDef) {
  const pts = trackDef.controlPoints;
  const n = pts.length;
  const samplesPerSegment = 32;
  const raw = [];

  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < samplesPerSegment; j++) {
      raw.push(catmullRom(p0, p1, p2, p3, j / samplesPerSegment));
    }
  }

  const count = raw.length;
  const samples = [];
  let totalLength = 0;

  for (let i = 0; i < count; i++) {
    const prev = raw[(i - 1 + count) % count];
    const curr = raw[i];
    const next = raw[(i + 1) % count];

    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;

    if (i > 0) {
      totalLength += Math.hypot(curr.x - raw[i - 1].x, curr.y - raw[i - 1].y);
    }

    samples.push({
      x: curr.x,
      y: curr.y,
      tx,
      ty,
      nx,
      ny,
      dist: totalLength,
      curvature: 0,
    });
  }

  totalLength += Math.hypot(raw[0].x - raw[count - 1].x, raw[0].y - raw[count - 1].y);

  // Compute signed curvature at each sample for kerbs, braking zones, and AI speed
  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 3 + count) % count];
    const next = samples[(i + 3) % count];
    const cross = prev.tx * next.ty - prev.ty * next.tx;
    const dot = Math.max(-1, Math.min(1, prev.tx * next.tx + prev.ty * next.ty));
    const angle = Math.acos(dot);
    samples[i].curvature = (cross >= 0 ? 1 : -1) * angle;
  }

  // Generate deterministic scenery (trees, grandstands, tire barriers, floodlights)
  const rand = seededRandom(trackDef.id.length * 9187 + count);
  const halfW = trackDef.width * 0.5;
  const props = [];

  // Grandstands along the main straight
  const startSample = samples[8];
  props.push({
    kind: 'grandstand',
    x: startSample.x - startSample.nx * (halfW + 105),
    y: startSample.y - startSample.ny * (halfW + 105),
    angle: Math.atan2(startSample.ty, startSample.tx),
    length: 280,
    depth: 64,
  });

  // Tire barriers and braking markers on sharp corners
  for (let i = 0; i < count; i += 6) {
    const s = samples[i];
    if (Math.abs(s.curvature) > 0.16) {
      const side = s.curvature > 0 ? -1 : 1; // outside of the corner
      props.push({
        kind: 'barrier',
        x: s.x + s.nx * side * (halfW + 24),
        y: s.y + s.ny * side * (halfW + 24),
        angle: Math.atan2(s.ty, s.tx),
        radius: 14,
      });
    }
    if (trackDef.theme.isNight && i % 18 === 0) {
      const side = i % 36 === 0 ? 1 : -1;
      props.push({
        kind: 'floodlight',
        x: s.x + s.nx * side * (halfW + 42),
        y: s.y + s.ny * side * (halfW + 42),
      });
    }
  }

  // Trees / rocks scattered safely away from the asphalt
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const s of samples) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.y > maxY) maxY = s.y;
  }
  const pad = 420;
  for (let attempt = 0; attempt < 260; attempt++) {
    const px = minX - pad + rand() * (maxX - minX + pad * 2);
    const py = minY - pad + rand() * (maxY - minY + pad * 2);
    let minDist = Infinity;
    for (let i = 0; i < count; i += 3) {
      const d = Math.hypot(px - samples[i].x, py - samples[i].y);
      if (d < minDist) minDist = d;
    }
    if (minDist > halfW + 72) {
      props.push({
        kind: trackDef.id === 'kurogane' && rand() < 0.25 ? 'rock' : 'tree',
        x: px,
        y: py,
        scale: 0.75 + rand() * 0.7,
        hue: Math.floor(rand() * 3),
      });
    }
  }

  return {
    ...trackDef,
    samples,
    totalLength,
    props,
    bounds: { minX: minX - pad, maxX: maxX + pad, minY: minY - pad, maxY: maxY + pad },
  };
}

export function findNearestTrackPoint(track, x, y, hintIndex = -1) {
  const samples = track.samples;
  const n = samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIndex >= 0 && hintIndex < n) {
    const window = 28;
    for (let offset = -window; offset <= window; offset++) {
      const idx = (hintIndex + offset + n) % n;
      const dx = x - samples[idx].x;
      const dy = y - samples[idx].y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = idx;
      }
    }
    if (bestDistSq < (track.width * 1.8) ** 2) {
      return { index: bestIdx, dist: Math.sqrt(bestDistSq), sample: samples[bestIdx] };
    }
  }

  for (let i = 0; i < n; i++) {
    const dx = x - samples[i].x;
    const dy = y - samples[i].y;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }
  return { index: bestIdx, dist: Math.sqrt(bestDistSq), sample: samples[bestIdx] };
}
