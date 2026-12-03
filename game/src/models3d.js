import * as THREE from '../vendor/three.module.min.js';
import { createUnderglowTexture } from './textures.js';

let sharedUnderglowTex = null;

export function buildCarMesh(car, isNight = false) {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const paintMat = new THREE.MeshStandardMaterial({
    color: car.color,
    metalness: 0.62,
    roughness: 0.2,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: car.accent,
    metalness: 0.35,
    roughness: 0.28,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: '#151821',
    metalness: 0.3,
    roughness: 0.5,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#060a14',
    metalness: 0.92,
    roughness: 0.08,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#111318',
    roughness: 0.85,
    metalness: 0.1,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: car.rimColor ?? '#e2e8f0',
    metalness: 0.9,
    roughness: 0.18,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: '#7f1d1d',
    emissive: new THREE.Color('#ff1e1e'),
    emissiveIntensity: 0.2,
    roughness: 0.25,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: new THREE.Color('#e0f2fe'),
    emissiveIntensity: isNight ? 2.6 : 1.0,
  });

  // Underground Neon Underglow Strip + Asphalt Neon Pool
  if (!sharedUnderglowTex) sharedUnderglowTex = createUnderglowTexture();
  const glowColor = car.underglow ?? '#22d3ee';
  const underglowMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    map: sharedUnderglowTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const underglowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(car.length + 22, car.width + 22),
    underglowMat
  );
  underglowPlane.rotation.x = -Math.PI * 0.5;
  underglowPlane.position.set(0, 0.38, 0);
  group.add(underglowPlane);

  if (car.isPlayer) {
    const neonLight = new THREE.PointLight(glowColor, 2.8, 56, 1.5);
    neonLight.position.set(0, 2.2, 0);
    group.add(neonLight);
  }

  // Side skirts & front splitter
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(car.length + 2.5, 1.2, car.width + 1.5), carbonMat);
  splitter.position.set(0.5, 2.2, 0);
  splitter.castShadow = true;
  bodyGroup.add(splitter);

  if (car.classId === 'hyperion') {
    // Low-slung Underground Supercar
    const lower = new THREE.Mesh(new THREE.BoxGeometry(44, 4.6, 21), paintMat);
    lower.position.set(0, 4.6, 0);
    lower.castShadow = true;
    bodyGroup.add(lower);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(16, 0.8, 15), carbonMat);
    hood.position.set(12, 7.0, 0);
    bodyGroup.add(hood);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(19, 3.8, 14), glassMat);
    cabin.position.set(0, 8.4, 0);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(11, 0.8, 13.4), carbonMat);
    roof.position.set(-1, 10.5, 0);
    bodyGroup.add(roof);

    const rearWing = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.0, 22), carbonMat);
    rearWing.position.set(-20.5, 10.4, 0);
    rearWing.castShadow = true;
    bodyGroup.add(rearWing);
  } else if (car.classId === 'kestrel') {
    // Aggressive Street Tuner Hatch / Widebody
    const lower = new THREE.Mesh(new THREE.BoxGeometry(39, 5.8, 21), paintMat);
    lower.position.set(0, 5.1, 0);
    lower.castShadow = true;
    bodyGroup.add(lower);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(13, 0.8, 15.5), carbonMat);
    hood.position.set(11, 8.2, 0);
    bodyGroup.add(hood);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(19, 4.6, 15.5), glassMat);
    cabin.position.set(-3, 9.8, 0);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(14, 1.0, 14.8), accentMat);
    roof.position.set(-3.5, 12.4, 0);
    bodyGroup.add(roof);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.2, 20), carbonMat);
    wing.position.set(-18.5, 12.8, 0);
    bodyGroup.add(wing);
  } else {
    // Spectre Z-Spec & Monarch GT-R: Widebody Street Tuner Coupes
    const lower = new THREE.Mesh(new THREE.BoxGeometry(42.5, 5.2, 21), paintMat);
    lower.position.set(0, 4.8, 0);
    lower.castShadow = true;
    bodyGroup.add(lower);

    // Carbon-fiber vented hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(14, 0.8, 14.5), carbonMat);
    hood.position.set(12, 7.6, 0);
    bodyGroup.add(hood);

    // Tuner side decals
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(28, 1.8, 21.4), accentMat);
    stripe.position.set(-2, 4.6, 0);
    bodyGroup.add(stripe);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(19, 4.2, 15), glassMat);
    cabin.position.set(-2, 9.2, 0);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(12, 0.9, 14.2), paintMat);
    roof.position.set(-3, 11.5, 0);
    bodyGroup.add(roof);

    // Big GT Carbon Wing + Pylons
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.0, 21.5), carbonMat);
    wing.position.set(-20, 11.4, 0);
    wing.castShadow = true;
    bodyGroup.add(wing);

    for (const sz of [-5.5, 5.5]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.2, 0.9), carbonMat);
      pylon.position.set(-19.5, 9.0, sz);
      bodyGroup.add(pylon);
    }
  }

  // Headlights & Taillights
  for (const sz of [-6.8, 6.8]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.6, 3.8), headMat);
    hl.position.set(car.length * 0.49, 4.8, sz);
    bodyGroup.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.8, 4.4), brakeMat);
    tl.position.set(-car.length * 0.49, 5.4, sz);
    bodyGroup.add(tl);
  }

  // Dual Titanium Exhaust Tips
  for (const sz of [-4.2, 4.2]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 3, 8), rimMat);
    pipe.rotation.z = Math.PI * 0.5;
    pipe.position.set(-car.length * 0.5 - 0.8, 2.8, sz);
    bodyGroup.add(pipe);
  }

  // Nitro Boost Flame
  const flameMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.92,
  });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(2.8, 14, 8), flameMat);
  flame.rotation.z = Math.PI * 0.5;
  flame.position.set(-car.length * 0.5 - 6, 3.2, 0);
  flame.visible = false;
  bodyGroup.add(flame);

  // 4 Deep-dish Wheels with steering pivots for front pair
  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(4.1, 4.1, 3.5, 14);
  wheelGeo.rotateX(Math.PI * 0.5);
  const rimGeo = new THREE.CylinderGeometry(2.5, 2.5, 3.7, 10);
  rimGeo.rotateX(Math.PI * 0.5);

  const wheelCoords = [
    { x: car.length * 0.31, z: -car.width * 0.48, front: true },
    { x: car.length * 0.31, z: car.width * 0.48, front: true },
    { x: -car.length * 0.31, z: -car.width * 0.48, front: false },
    { x: -car.length * 0.31, z: car.width * 0.48, front: false },
  ];

  for (const wc of wheelCoords) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wc.x, 4.1, wc.z);
    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    spinGroup.add(tire, rim);
    steerPivot.add(spinGroup);
    group.add(steerPivot);
    wheels.push({ steerPivot, spinGroup, front: wc.front });
  }

  // Headlight SpotLight for player on night/dusk track
  if (isNight && car.isPlayer) {
    const headlight = new THREE.SpotLight(0xfff4d6, 4.5, 420, Math.PI * 0.24, 0.45, 1.2);
    headlight.position.set(car.length * 0.45, 7, 0);
    const target = new THREE.Object3D();
    target.position.set(car.length * 0.5 + 180, 0, 0);
    group.add(target);
    headlight.target = target;
    group.add(headlight);
  }

  return {
    group,
    bodyGroup,
    wheels,
    brakeMat,
    flame,
    wheelSpin: 0,
  };
}
