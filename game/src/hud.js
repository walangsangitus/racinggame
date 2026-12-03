// Off-road motorsport HUD: position, lap timer, minimap, tachometer, and race banners.

export function formatTime(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '--:--.--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function renderHud(ctx, width, height, state) {
  const { track, cars, playerCar, standings, raceTimeMs, phase, countdownLights, bannerText } = state;
  if (!playerCar) return;

  const playerPos = standings.indexOf(playerCar) + 1;

  // Top-left: Position, Lap, and Timing panel
  ctx.save();
  ctx.fillStyle = 'rgba(11, 15, 24, 0.82)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(18, 18, 224, 108, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ff4d2e';
  ctx.font = '900 32px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`P${playerPos}`, 32, 56);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`/ ${cars.length}`, 78, 56);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
  const shownLap = Math.min(playerCar.lap, track.laps);
  ctx.fillText(`LAP ${shownLap} / ${track.laps}`, 132, 54);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('CURRENT', 32, 82);
  ctx.fillText('BEST LAP', 32, 104);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 13px Consolas, monospace';
  const curLapMs = phase === 'racing' ? raceTimeMs - playerCar.lapStartTime : 0;
  ctx.fillText(formatTime(curLapMs), 106, 82);
  ctx.fillStyle = '#facc15';
  ctx.fillText(formatTime(playerCar.bestLapMs), 106, 104);
  ctx.restore();

  // Top-right: Circuit Minimap
  drawMinimap(ctx, width - 196, 18, 178, 134, track, cars, playerCar);

  // Bottom-right: Speedometer, Gear & Boost gauge
  drawSpeedometer(ctx, width - 196, height - 134, 178, 116, playerCar);

  // Top-center: Countdown lights or race banner
  if (phase === 'countdown') {
    drawCountdownBanner(ctx, width * 0.5, 44, countdownLights);
  } else if (bannerText) {
    ctx.save();
    ctx.fillStyle = 'rgba(11, 15, 24, 0.88)';
    ctx.strokeStyle = '#ff4d2e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(width * 0.5 - 150, 22, 300, 44, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 18px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(bannerText, width * 0.5, 50);
    ctx.restore();
  }
}

function drawMinimap(ctx, x, y, w, h, track, cars, playerCar) {
  const b = track.bounds;
  const spanX = b.maxX - b.minX;
  const spanY = b.maxY - b.minY;
  const scale = Math.min((w - 24) / spanX, (h - 24) / spanY);
  const ox = x + (w - spanX * scale) * 0.5 - b.minX * scale;
  const oy = y + (h - spanY * scale) * 0.5 - b.minY * scale;

  ctx.save();
  ctx.fillStyle = 'rgba(11, 15, 24, 0.82)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();

  // Track outline
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const px = ox + s.x * scale;
    const py = oy + s.y * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Start/finish marker
  const sf = track.samples[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + sf.x * scale - 3, oy + sf.y * scale - 3, 6, 6);

  // Rival and player dots
  for (const car of cars) {
    const cx = ox + car.x * scale;
    const cy = oy + car.y * scale;
    ctx.fillStyle = car === playerCar ? '#ff4d2e' : car.color;
    ctx.beginPath();
    ctx.arc(cx, cy, car === playerCar ? 4.8 : 3.2, 0, Math.PI * 2);
    ctx.fill();
    if (car === playerCar) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSpeedometer(ctx, x, y, w, h, car) {
  const kmh = Math.round(car.speed * 0.36);
  const ratio = Math.min(1, car.speed / car.topSpeed);
  const gear = kmh < 5 ? 'N' : Math.min(6, Math.max(1, Math.ceil(ratio * 6)));

  ctx.save();
  ctx.fillStyle = 'rgba(11, 15, 24, 0.84)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();

  // Speed number
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 36px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(String(kmh), x + 16, y + 48);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('KM/H', x + 16, y + 64);

  // Gear badge
  ctx.fillStyle = 'rgba(255, 77, 46, 0.2)';
  ctx.strokeStyle = '#ff4d2e';
  ctx.beginPath();
  ctx.roundRect(x + w - 48, y + 16, 32, 34, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 18px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(gear), x + w - 32, y + 39);
  ctx.textAlign = 'left';

  // RPM bar
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(x + 16, y + 76, w - 32, 8);
  const rpmGrad = ctx.createLinearGradient(x + 16, 0, x + w - 16, 0);
  rpmGrad.addColorStop(0, '#22c55e');
  rpmGrad.addColorStop(0.65, '#facc15');
  rpmGrad.addColorStop(1, '#ef4444');
  ctx.fillStyle = rpmGrad;
  ctx.fillRect(x + 16, y + 76, (w - 32) * ratio, 8);

  // Boost bar
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('BOOST', x + 16, y + 102);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(x + 60, y + 94, w - 76, 7);
  ctx.fillStyle = car.boosting ? '#38bdf8' : '#0ea5e9';
  ctx.fillRect(x + 60, y + 94, (w - 76) * car.boostEnergy, 7);

  ctx.restore();
}

function drawCountdownBanner(ctx, cx, y, lights) {
  ctx.save();
  ctx.fillStyle = 'rgba(11, 15, 24, 0.9)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(cx - 110, y - 22, 220, 44, 12);
  ctx.fill();
  ctx.stroke();

  for (let i = 0; i < 5; i++) {
    const lx = cx - 64 + i * 32;
    const lit = i < lights;
    ctx.fillStyle = lit ? '#ff2a2a' : '#334155';
    ctx.beginPath();
    ctx.arc(lx, y, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
