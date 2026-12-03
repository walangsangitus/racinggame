import * as THREE from '../vendor/three.module.min.js';
import { buildCarMesh } from './models3d.js';
import {
  createAsphaltTexture,
  createGrassTexture,
  createCheckeredTexture,
  createKerbTexture,
  createSkyTexture,
} from './textures.js';

function buildRibbonMesh(samples, width, yHeight, material, uvScaleV = 160) {
  const n = samples.length;
  const positions = [];
  const uvs = [];
  const indices = [];
  const halfW = width * 0.5;

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const dist = i === n ? samples[n - 1].dist + 20 : s.dist;
    positions.push(s.x + s.nx * halfW, yHeight, s.y + s.ny * halfW);
    positions.push(s.x - s.nx * halfW, yHeight, s.y - s.ny * halfW);
    const v = dist / uvScaleV;
    uvs.push(0, v, 1, v);
  }

  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

export function createEffects3D() {
  const skids = [];
  const particles = [];

  return {
    reset() {
      skids.length = 0;
      particles.length = 0;
    },
    addSkid(lx, ly, rx, ry, alpha) {
      skids.push({ lx, ly, rx, ry, alpha });
      if (skids.length > 160) skids.shift();
    },
    spawnSmoke(x, y, color, alpha) {
      if (particles.length > 90) return;
      particles.push({
        kind: 'smoke',
        x: x + (Math.random() - 0.5) * 4,
        y: 1.8,
        z: y + (Math.random() - 0.5) * 4,
        vx: (Math.random() - 0.5) * 14,
        vy: 5 + Math.random() * 7,
        vz: (Math.random() - 0.5) * 14,
        size: 1.2 + Math.random() * 1.1,
        life: 0.32 + Math.random() * 0.16,
        maxLife: 0.48,
        color,
        alpha,
      });
    },
    spawnSparks(x, y, count) {
      for (let i = 0; i < count; i++) {
        if (particles.length > 90) return;
        const a = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 140;
        particles.push({
          kind: 'spark',
          x,
          y: 4,
          z: y,
          vx: Math.cos(a) * spd,
          vy: 25 + Math.random() * 65,
          vz: Math.sin(a) * spd,
          size: 1.5,
          life: 0.24 + Math.random() * 0.14,
          maxLife: 0.38,
          color: Math.random() < 0.5 ? '#fbbf24' : '#fb7185',
          alpha: 1,
        });
      }
    },
    update(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.kind === 'spark') p.vy -= 180 * dt;
        else p.size += dt * 3.5;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
    },
    skids,
    particles,
  };
}

export function createRenderer3D(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.48;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 2, 6500);
  let cameraMode = 0; // 0: Chase, 1: Close Chase, 2: Hood
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let camInit = false;

  let worldGroup = new THREE.Group();
  scene.add(worldGroup);

  let sunLight = null;
  let carMeshes = new Map();
  let gantryLights = [];

  // Instanced pools for zero-allocation per-frame effects
  const MAX_SMOKE = 70;
  const MAX_SPARKS = 40;
  const MAX_SKIDS = 320;
  let smokeInst = null;
  let sparkInst = null;
  let skidInst = null;
  const dummy = new THREE.Object3D();

  function buildTrackScene(track, cars) {
    scene.remove(worldGroup);
    worldGroup = new THREE.Group();
    scene.add(worldGroup);
    carMeshes.clear();
    gantryLights = [];
    camInit = false;

    const isNight = track.theme.isNight;
    scene.fog = new THREE.FogExp2(0x273554, 0.00018);

    // Sky dome
    const skyGeo = new THREE.SphereGeometry(4200, 18, 12);
    const skyMat = new THREE.MeshBasicMaterial({
      map: createSkyTexture(isNight, track.id),
      side: THREE.BackSide,
      fog: false,
    });
    worldGroup.add(new THREE.Mesh(skyGeo, skyMat));

    // Lighting (Evening / Twilight Dusk so cars, track & neon underglow all pop)
    const hemi = new THREE.HemisphereLight(0xb8d4ff, 0x3b495e, 2.35);
    worldGroup.add(hemi);

    sunLight = new THREE.DirectionalLight(0xffd8b3, 2.55);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 50;
    sunLight.shadow.camera.far = 1400;
    const d = 360;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0006;
    worldGroup.add(sunLight);
    worldGroup.add(sunLight.target);

    // Ground terrain
    const groundGeo = new THREE.PlaneGeometry(8000, 8000);
    groundGeo.rotateX(-Math.PI * 0.5);
    const groundMat = new THREE.MeshStandardMaterial({
      map: createGrassTexture(track.theme.ground, track.theme.groundAlt),
      roughness: 0.95,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    worldGroup.add(ground);

    // Coastal water on Aurelia
    if (track.theme.water) {
      const waterGeo = new THREE.PlaneGeometry(8000, 3000);
      waterGeo.rotateX(-Math.PI * 0.5);
      const waterMat = new THREE.MeshStandardMaterial({
        color: '#0e4d73',
        roughness: 0.18,
        metalness: 0.5,
      });
      const water = new THREE.Mesh(waterGeo, waterMat);
      water.position.set(400, 0.08, 2650);
      worldGroup.add(water);
    }

    // Gravel / apron & Asphalt road
    const apronMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#1f2937' : '#57534e',
      roughness: 0.95,
    });
    worldGroup.add(buildRibbonMesh(track.samples, track.width + 42, 0.12, apronMat, 120));

    const asphaltMat = new THREE.MeshStandardMaterial({
      map: createAsphaltTexture(track.theme.asphalt),
      roughness: 0.78,
      metalness: 0.06,
    });
    worldGroup.add(buildRibbonMesh(track.samples, track.width, 0.24, asphaltMat, 150));

    // Instanced Kerbs & Guardrails
    const kerbMatrices = [];
    const railMatrices = [];
    const halfW = track.width * 0.5;
    const mat4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3(1, 1, 1);

    for (let i = 0; i < track.samples.length; i += 2) {
      const s = track.samples[i];
      if (Math.abs(s.curvature) > 0.085) {
        const ang = -Math.atan2(s.ty, s.tx);
        euler.set(0, ang, 0);
        quat.setFromEuler(euler);
        for (const side of [-1, 1]) {
          pos.set(s.x + s.nx * side * (halfW + 3), 0.65, s.y + s.ny * side * (halfW + 3));
          kerbMatrices.push(new THREE.Matrix4().compose(pos, quat, scl));
        }
        if (Math.abs(s.curvature) > 0.15) {
          const outer = s.curvature > 0 ? -1 : 1;
          pos.set(s.x + s.nx * outer * (halfW + 24), 2.8, s.y + s.ny * outer * (halfW + 24));
          railMatrices.push(new THREE.Matrix4().compose(pos, quat, scl));
        }
      }
    }

    if (kerbMatrices.length > 0) {
      const kerbInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(18, 1.3, 10),
        new THREE.MeshStandardMaterial({ map: createKerbTexture(track.theme.kerbA, track.theme.kerbB), roughness: 0.65 }),
        kerbMatrices.length
      );
      kerbInst.receiveShadow = true;
      kerbMatrices.forEach((m, idx) => kerbInst.setMatrixAt(idx, m));
      worldGroup.add(kerbInst);
    }

    if (railMatrices.length > 0) {
      const railInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(22, 4.5, 2.2),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.7, roughness: 0.35 }),
        railMatrices.length
      );
      railMatrices.forEach((m, idx) => railInst.setMatrixAt(idx, m));
      worldGroup.add(railInst);
    }

    // Checkered Start/Finish strip + Overhead 3D Gantry
    const sf = track.samples[0];
    const sfAngle = -Math.atan2(sf.ty, sf.tx);
    const sfMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(24, track.width - 6),
      new THREE.MeshStandardMaterial({ map: createCheckeredTexture(), roughness: 0.6 })
    );
    sfMesh.rotation.x = -Math.PI * 0.5;
    sfMesh.rotation.z = sfAngle;
    sfMesh.position.set(sf.x, 0.34, sf.y);
    sfMesh.receiveShadow = true;
    worldGroup.add(sfMesh);

    const gantryGroup = new THREE.Group();
    gantryGroup.position.set(sf.x, 0, sf.y);
    gantryGroup.rotation.y = sfAngle;

    const pillarMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6, roughness: 0.4 });
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(8, 36, 8), pillarMat);
      pillar.position.set(0, 18, side * (halfW + 14));
      pillar.castShadow = true;
      gantryGroup.add(pillar);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(12, 8, track.width + 36), pillarMat);
    bridge.position.set(0, 34, 0);
    bridge.castShadow = true;
    gantryGroup.add(bridge);

    for (let i = 0; i < 5; i++) {
      const lightMat = new THREE.MeshStandardMaterial({
        color: '#334155',
        emissive: new THREE.Color('#ff1e1e'),
        emissiveIntensity: 0,
      });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(3.2, 8, 6), lightMat);
      bulb.position.set(-6.5, 34, -36 + i * 18);
      gantryGroup.add(bulb);
      gantryLights.push(lightMat);
    }
    worldGroup.add(gantryGroup);

    // Instanced Trees, Rocks, Grandstands, and Floodlights
    const treeTrunks = [];
    const treeCrowns = [];
    const rockMatrices = [];
    const standMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 });

    for (const p of track.props) {
      if (p.kind === 'grandstand') {
        const g = new THREE.Group();
        g.position.set(p.x, 0, p.y);
        g.rotation.y = -p.angle;
        const base = new THREE.Mesh(new THREE.BoxGeometry(p.length, 28, p.depth), standMat);
        base.position.y = 14;
        base.castShadow = true;
        base.receiveShadow = true;
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(p.length + 10, 4, p.depth + 16), roofMat);
        canopy.position.set(0, 36, 4);
        canopy.castShadow = true;
        g.add(base, canopy);
        worldGroup.add(g);
      } else if (p.kind === 'tree') {
        const s = p.scale;
        pos.set(p.x, 8 * s, p.y);
        scl.set(s, s, s);
        quat.identity();
        treeTrunks.push(new THREE.Matrix4().compose(pos, quat, scl));
        pos.set(p.x, 28 * s, p.y);
        treeCrowns.push(new THREE.Matrix4().compose(pos, quat, scl));
      } else if (p.kind === 'rock') {
        pos.set(p.x, 6 * p.scale, p.y);
        scl.set(p.scale, p.scale, p.scale);
        quat.identity();
        rockMatrices.push(new THREE.Matrix4().compose(pos, quat, scl));
      } else if (p.kind === 'floodlight' && isNight) {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(1.5, 2, 58, 6),
          new THREE.MeshStandardMaterial({ color: '#475569' })
        );
        pole.position.set(p.x, 29, p.y);
        const lamp = new THREE.Mesh(
          new THREE.BoxGeometry(10, 4, 6),
          new THREE.MeshBasicMaterial({ color: '#fef9c3' })
        );
        lamp.position.set(p.x, 58, p.y);
        worldGroup.add(pole, lamp);
      }
    }

    if (treeTrunks.length > 0) {
      const trunkInst = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(2.5, 3.5, 16, 6),
        new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 }),
        treeTrunks.length
      );
      const crownInst = new THREE.InstancedMesh(
        new THREE.ConeGeometry(16, 38, 7),
        new THREE.MeshStandardMaterial({ color: isNight ? '#123324' : '#166534', roughness: 0.85 }),
        treeCrowns.length
      );
      treeTrunks.forEach((m, i) => trunkInst.setMatrixAt(i, m));
      treeCrowns.forEach((m, i) => crownInst.setMatrixAt(i, m));
      worldGroup.add(trunkInst, crownInst);
    }

    if (rockMatrices.length > 0) {
      const rockInst = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(16, 0),
        new THREE.MeshStandardMaterial({ color: '#52525b', roughness: 0.9 }),
        rockMatrices.length
      );
      rockMatrices.forEach((m, i) => rockInst.setMatrixAt(i, m));
      worldGroup.add(rockInst);
    }

    // Distant mountain ring on Kurogane, or Modern City Skyline on Aurelia & Solstice
    if (track.id === 'kurogane') {
      const mMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.95 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const dist = 2500 + (i % 3) * 300;
        const m = new THREE.Mesh(new THREE.ConeGeometry(420, 680 + (i % 4) * 140, 6), mMat);
        m.position.set(400 + Math.cos(a) * dist, 280, 500 + Math.sin(a) * dist);
        worldGroup.add(m);
      }
    } else {
      const towerMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.5 });
      const winMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
      const towerMatrices = [];
      const winMatrices = [];
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const dist = 2350 + (i % 4) * 260;
        const h = 220 + ((i * 97) % 340);
        const w = 90 + ((i * 31) % 70);
        const bx = 400 + Math.cos(a) * dist;
        const bz = 500 + Math.sin(a) * dist;
        pos.set(bx, h * 0.5, bz);
        scl.set(w, h, w);
        quat.identity();
        towerMatrices.push(new THREE.Matrix4().compose(pos, quat, scl));
        pos.set(bx, h - 18, bz);
        scl.set(w + 4, 8, w + 4);
        winMatrices.push(new THREE.Matrix4().compose(pos, quat, scl));
      }
      const towerInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), towerMat, towerMatrices.length);
      const winInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), winMat, winMatrices.length);
      towerMatrices.forEach((m, idx) => towerInst.setMatrixAt(idx, m));
      winMatrices.forEach((m, idx) => winInst.setMatrixAt(idx, m));
      worldGroup.add(towerInst, winInst);
    }

    // Modern Illuminated Trackside LED Pylons & Pit Paddock Building
    const pylonMatrices = [];
    const neonStripMatrices = [];
    for (let i = 0; i < track.samples.length; i += 14) {
      const s = track.samples[i];
      const ang = -Math.atan2(s.ty, s.tx);
      euler.set(0, ang, 0);
      quat.setFromEuler(euler);
      const side = i % 28 === 0 ? 1 : -1;
      const px = s.x + s.nx * side * (halfW + 34);
      const pz = s.y + s.ny * side * (halfW + 34);
      pos.set(px, 22, pz);
      scl.set(1, 1, 1);
      pylonMatrices.push(new THREE.Matrix4().compose(pos, quat, scl));
      pos.set(px, 38, pz);
      neonStripMatrices.push(new THREE.Matrix4().compose(pos, quat, scl));
    }
    if (pylonMatrices.length > 0) {
      const pylonInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(3.5, 44, 3.5),
        new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7, roughness: 0.3 }),
        pylonMatrices.length
      );
      const stripInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(4.2, 6, 4.2),
        new THREE.MeshBasicMaterial({ color: track.theme.kerbA }),
        neonStripMatrices.length
      );
      pylonMatrices.forEach((m, idx) => pylonInst.setMatrixAt(idx, m));
      neonStripMatrices.forEach((m, idx) => stripInst.setMatrixAt(idx, m));
      worldGroup.add(pylonInst, stripInst);
    }

    // Modern Glass Paddock / Pit Complex opposite the Start/Finish straight
    const pitSample = track.samples[10];
    const pitGroup = new THREE.Group();
    pitGroup.position.set(pitSample.x + pitSample.nx * (halfW + 96), 0, pitSample.y + pitSample.ny * (halfW + 96));
    pitGroup.rotation.y = -Math.atan2(pitSample.ty, pitSample.tx);
    const pitBody = new THREE.Mesh(
      new THREE.BoxGeometry(240, 34, 52),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6, roughness: 0.3 })
    );
    pitBody.position.y = 17;
    pitBody.castShadow = true;
    const pitGlass = new THREE.Mesh(
      new THREE.BoxGeometry(224, 14, 54),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    pitGlass.position.y = 20;
    pitGroup.add(pitBody, pitGlass);
    worldGroup.add(pitGroup);

    // Build 3D car meshes
    for (const car of cars) {
      const cm = buildCarMesh(car, isNight);
      carMeshes.set(car, cm);
      worldGroup.add(cm.group);
    }

    // Pre-allocated InstancedMesh pools for particles and skidmarks
    smokeInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 6, 5),
      new THREE.MeshBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.2 }),
      MAX_SMOKE
    );
    smokeInst.count = 0;
    smokeInst.frustumCulled = false;

    sparkInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.6, 1.6, 1.6),
      new THREE.MeshBasicMaterial({ color: '#fbbf24' }),
      MAX_SPARKS
    );
    sparkInst.count = 0;
    sparkInst.frustumCulled = false;

    const skidGeo = new THREE.PlaneGeometry(3.2, 5.2);
    skidGeo.rotateX(-Math.PI * 0.5);
    skidInst = new THREE.InstancedMesh(
      skidGeo,
      new THREE.MeshBasicMaterial({ color: '#090b10', transparent: true, opacity: 0.55 }),
      MAX_SKIDS
    );
    skidInst.count = 0;
    skidInst.frustumCulled = false;

    worldGroup.add(smokeInst, sparkInst, skidInst);
    void mat4;
  }

  function resize(w, h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function cycleCamera() {
    cameraMode = (cameraMode + 1) % 3;
  }

  function render(state, dt) {
    const { cars, playerCar, effects, countdownLights, phase } = state;

    for (let i = 0; i < gantryLights.length; i++) {
      gantryLights[i].emissiveIntensity = i < countdownLights ? 3.5 : 0;
    }

    for (const car of cars) {
      const cm = carMeshes.get(car);
      if (!cm) continue;

      cm.group.position.set(car.x, 0.3, car.y);
      cm.group.rotation.y = -car.angle;

      const roll = car.steerInput * Math.min(1, car.speed / 450) * 0.065;
      const pitch = car.braking ? 0.035 : car.throttleInput > 0 ? -0.02 : 0;
      cm.bodyGroup.rotation.x = roll;
      cm.bodyGroup.rotation.z = pitch;

      cm.wheelSpin += (car.speed / 4.1) * dt;
      for (const w of cm.wheels) {
        w.spinGroup.rotation.z = -cm.wheelSpin;
        if (w.front) {
          w.steerPivot.rotation.y = -car.steerInput * 0.38;
        }
      }

      cm.brakeMat.emissiveIntensity = car.braking || car.drifting ? 3.2 : 0.18;
      cm.flame.visible = car.boosting;
      if (car.boosting) {
        cm.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
      }
    }

    // Zero-allocation update for smoke & sparks
    if (smokeInst && sparkInst) {
      let smokeCount = 0;
      let sparkCount = 0;
      for (const p of effects.particles) {
        if (p.kind === 'smoke' && smokeCount < MAX_SMOKE) {
          dummy.position.set(p.x, p.y, p.z);
          dummy.scale.setScalar(p.size);
          dummy.updateMatrix();
          smokeInst.setMatrixAt(smokeCount++, dummy.matrix);
        } else if (p.kind === 'spark' && sparkCount < MAX_SPARKS) {
          dummy.position.set(p.x, p.y, p.z);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          sparkInst.setMatrixAt(sparkCount++, dummy.matrix);
        }
      }
      smokeInst.count = smokeCount;
      sparkInst.count = sparkCount;
      smokeInst.instanceMatrix.needsUpdate = true;
      sparkInst.instanceMatrix.needsUpdate = true;
    }

    // Zero-allocation update for skidmarks
    if (skidInst) {
      let skidCount = 0;
      for (let i = 0; i < effects.skids.length && skidCount + 1 < MAX_SKIDS; i++) {
        const s = effects.skids[i];
        dummy.scale.setScalar(1);
        dummy.position.set(s.lx, 0.28, s.ly);
        dummy.updateMatrix();
        skidInst.setMatrixAt(skidCount++, dummy.matrix);
        dummy.position.set(s.rx, 0.28, s.ry);
        dummy.updateMatrix();
        skidInst.setMatrixAt(skidCount++, dummy.matrix);
      }
      skidInst.count = skidCount;
      skidInst.instanceMatrix.needsUpdate = true;
    }

    // Chase Camera
    if (playerCar) {
      const cos = Math.cos(playerCar.angle);
      const sin = Math.sin(playerCar.angle);
      const speedRatio = Math.min(1, playerCar.speed / playerCar.topSpeed);

      let dist = 84;
      let height = 31;
      let lookAhead = 75;
      if (phase === 'menu') {
        dist = 115;
        height = 54;
        lookAhead = 55;
      } else if (cameraMode === 1) {
        dist = 58;
        height = 20;
        lookAhead = 95;
      } else if (cameraMode === 2) {
        dist = -4;
        height = 13.5;
        lookAhead = 140;
      }

      const desiredPos = new THREE.Vector3(
        playerCar.x - cos * dist,
        height,
        playerCar.y - sin * dist
      );
      const desiredLook = new THREE.Vector3(
        playerCar.x + cos * lookAhead,
        6.5,
        playerCar.y + sin * lookAhead
      );

      if (!camInit) {
        camPos.copy(desiredPos);
        camLook.copy(desiredLook);
        camInit = true;
      } else {
        const posSmooth = cameraMode === 2 ? 1 : 1 - Math.exp(-9.5 * dt);
        const lookSmooth = cameraMode === 2 ? 1 : 1 - Math.exp(-12 * dt);
        camPos.lerp(desiredPos, posSmooth);
        camLook.lerp(desiredLook, lookSmooth);
      }

      camera.position.copy(camPos);
      camera.lookAt(camLook);

      const targetFov = 62 + speedRatio * 17 + (playerCar.boosting ? 5 : 0);
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
        camera.updateProjectionMatrix();
      }

      if (sunLight) {
        sunLight.position.set(playerCar.x + 220, 360, playerCar.y - 180);
        sunLight.target.position.set(playerCar.x, 0, playerCar.y);
      }
    }

    renderer.render(scene, camera);
  }

  return {
    buildTrackScene,
    resize,
    cycleCamera,
    render,
  };
}
