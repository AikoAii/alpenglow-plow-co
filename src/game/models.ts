import * as THREE from 'three';
import { CabinPlacement } from './townLayout';

// Shared radial contact shadow texture (procedural 2D canvas)
let cachedShadowTex: THREE.CanvasTexture | null = null;
export function getRadialShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(8, 12, 24, 0.72)');
  grad.addColorStop(0.55, 'rgba(10, 14, 28, 0.34)');
  grad.addColorStop(1, 'rgba(10, 14, 28, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedShadowTex = tex;
  return tex;
}

// Procedural hazard stripe texture for plow blade trim
let cachedHazardTex: THREE.CanvasTexture | null = null;
export function getHazardStripeTexture(): THREE.CanvasTexture {
  if (cachedHazardTex) return cachedHazardTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 128, 32);
  ctx.fillStyle = '#1e222d';
  for (let x = -32; x < 160; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 32);
    ctx.lineTo(x + 12, 32);
    ctx.lineTo(x + 26, 0);
    ctx.lineTo(x + 14, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  cachedHazardTex = tex;
  return tex;
}

export interface SnowplowTruckRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  bladeGroup: THREE.Group;
  paintMaterial: THREE.MeshPhysicalMaterial;
  beaconGroup: THREE.Group;
  beaconLensMat: THREE.MeshStandardMaterial;
  headlightBeamLeft: THREE.Mesh;
  headlightBeamRight: THREE.Mesh;
  brakeMat: THREE.MeshStandardMaterial;
  wheels: THREE.Group[];
  frontSteerPivots: THREE.Group[];
  setPlowWidthScale: (widthMeters: number) => void;
  setPaintColor: (hex: number) => void;
}

export function createSnowplowTruck(initialPaintHex: number, initialWidthMeters: number): SnowplowTruckRig {
  const root = new THREE.Group();

  // Ground contact shadow
  const shadowGeo = new THREE.PlaneGeometry(4.2, 6.2);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getRadialShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.04;
  root.add(shadowMesh);

  // Chassis group (leans/pitches on acceleration and drifting)
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: initialPaintHex,
    roughness: 0.28,
    metalness: 0.25,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
  });

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1d222c,
    roughness: 0.78,
    metalness: 0.35,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xcfd7e3,
    roughness: 0.22,
    metalness: 0.88,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x18263b,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    emissive: 0x1e2c42,
    emissiveIntensity: 0.22,
  });

  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x161920,
    roughness: 0.9,
    metalness: 0.05,
  });

  // 1. Lower heavy frame rails
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.32, 4.1), frameMat);
  frame.position.set(0, 0.56, 0.05);
  frame.castShadow = true;
  frame.receiveShadow = true;
  chassisGroup.add(frame);

  // 2. Sculpted hood (extruded bevel profile)
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(-0.88, 0);
  hoodShape.lineTo(0.88, 0);
  hoodShape.lineTo(0.82, 0.66);
  hoodShape.lineTo(-0.82, 0.66);
  hoodShape.closePath();

  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 1.25,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  hoodGeo.center();
  const hood = new THREE.Mesh(hoodGeo, paintMaterial);
  hood.position.set(0, 1.04, 1.15);
  hood.castShadow = true;
  chassisGroup.add(hood);

  // 3. Front chrome grille + bumper
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.42, 0.14), chromeMat);
  grille.position.set(0, 1.0, 1.82);
  chassisGroup.add(grille);

  // 4. Main Cabin body
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.86, 1.08, 1.45), paintMaterial);
  cab.position.set(0, 1.48, -0.05);
  cab.castShadow = true;
  cab.receiveShadow = true;
  chassisGroup.add(cab);

  // Cab roof overhang cap
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 1.56), paintMaterial);
  roofCap.position.set(0, 2.04, -0.05);
  roofCap.castShadow = true;
  chassisGroup.add(roofCap);

  // 5. Windshield & Side Windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.56, 0.12), glassMat);
  windshield.position.set(0, 1.62, 0.66);
  windshield.rotation.x = -0.14;
  chassisGroup.add(windshield);

  const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 0.96), glassMat);
  sideWindows.position.set(0, 1.62, -0.06);
  chassisGroup.add(sideWindows);

  // 6. Rear Salt Spreader Hopper + Bed
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.54, 1.55), frameMat);
  bed.position.set(0, 0.98, -1.45);
  bed.castShadow = true;
  chassisGroup.add(bed);

  const hopperGeo = new THREE.CylinderGeometry(0.75, 0.42, 0.8, 4);
  hopperGeo.rotateY(Math.PI / 4);
  const hopper = new THREE.Mesh(hopperGeo, new THREE.MeshStandardMaterial({
    color: 0xe69524,
    roughness: 0.42,
    metalness: 0.35,
  }));
  hopper.position.set(0, 1.45, -1.42);
  hopper.castShadow = true;
  chassisGroup.add(hopper);

  // 7. Twin vertical exhaust stacks
  const exhaustGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.25, 10);
  const exhaustL = new THREE.Mesh(exhaustGeo, chromeMat);
  exhaustL.position.set(-0.92, 1.72, -0.68);
  const exhaustR = new THREE.Mesh(exhaustGeo, chromeMat);
  exhaustR.position.set(0.92, 1.72, -0.68);
  chassisGroup.add(exhaustL, exhaustR);

  // 8. Amber Roof Beacon Lightbar
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 2.16, 0.02);
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.1, 0.28), frameMat);
  const beaconLensMat = new THREE.MeshStandardMaterial({
    color: 0xffae19,
    emissive: 0xff8800,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.1,
  });
  const lensL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.18, 12), beaconLensMat);
  lensL.position.set(-0.34, 0.1, 0);
  const lensR = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.18, 12), beaconLensMat);
  lensR.position.set(0.34, 0.1, 0);
  beaconGroup.add(barBase, lensL, lensR);
  chassisGroup.add(beaconGroup);

  // 9. Headlights & Taillights
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3cc,
    emissive: 0xffd27d,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.08), headlightMat);
  hlL.position.set(-0.62, 0.98, 1.86);
  const hlR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.08), headlightMat);
  hlR.position.set(0.62, 0.98, 1.86);
  chassisGroup.add(hlL, hlR);

  // Subtle soft ground light cones from headlights
  const coneGeo = new THREE.ConeGeometry(1.35, 6.2, 16, 1, true);
  coneGeo.rotateX(-Math.PI / 2);
  coneGeo.translate(0, 0, 3.1);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffe4a8,
    transparent: true,
    opacity: 0.075,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const headlightBeamLeft = new THREE.Mesh(coneGeo, coneMat);
  headlightBeamLeft.position.set(-0.62, 0.28, 1.9);
  const headlightBeamRight = new THREE.Mesh(coneGeo, coneMat);
  headlightBeamRight.position.set(0.62, 0.28, 1.9);
  chassisGroup.add(headlightBeamLeft, headlightBeamRight);

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xc92a2a,
    emissive: 0x991b1b,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), brakeMat);
  tlL.position.set(-0.68, 0.88, -2.23);
  const tlR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), brakeMat);
  tlR.position.set(0.68, 0.88, -2.23);
  chassisGroup.add(tlL, tlR);

  // 10. 4 Knobby Snow Wheels with Steering Front Knuckles
  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  const wheelOffsets: Array<{ x: number; z: number; front: boolean }> = [
    { x: -0.98, z: 1.32, front: true },
    { x: 0.98, z: 1.32, front: true },
    { x: -0.98, z: -1.32, front: false },
    { x: 0.98, z: -1.32, front: false },
  ];

  const tireGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.36, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.38, 12);
  hubGeo.rotateZ(Math.PI / 2);

  for (const wo of wheelOffsets) {
    const pivot = new THREE.Group();
    pivot.position.set(wo.x, 0.46, wo.z);

    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, rubberMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    spinGroup.add(tire, hub);

    pivot.add(spinGroup);
    root.add(pivot);
    wheels.push(spinGroup);
    if (wo.front) {
      frontSteerPivots.push(pivot);
    }
  }

  // 11. Articulated V-Plow Blade (scales smoothly with Plow Width upgrade)
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.44, 2.28);

  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.36,
    metalness: 0.42,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d7e2,
    roughness: 0.25,
    metalness: 0.85,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: getHazardStripeTexture(),
    roughness: 0.45,
    metalness: 0.2,
  });

  // Hydraulic push arms
  const armGeo = new THREE.BoxGeometry(0.14, 0.14, 0.72);
  const armL = new THREE.Mesh(armGeo, frameMat);
  armL.position.set(-0.55, 0.04, -0.3);
  const armR = new THREE.Mesh(armGeo, frameMat);
  armR.position.set(0.55, 0.04, -0.3);
  bladeGroup.add(armL, armR);

  // Curved V-blade halves inside a scalable sub-group
  const bladeSpanGroup = new THREE.Group();
  const halfBladeShape = new THREE.Shape();
  halfBladeShape.moveTo(0, -0.34);
  halfBladeShape.lineTo(0.16, -0.34);
  halfBladeShape.quadraticCurveTo(0.06, 0.08, 0.24, 0.46);
  halfBladeShape.lineTo(0.05, 0.48);
  halfBladeShape.quadraticCurveTo(-0.08, 0.12, 0, -0.34);

  const halfGeo = new THREE.ExtrudeGeometry(halfBladeShape, {
    depth: 1.0,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 1,
  });
  halfGeo.rotateY(Math.PI / 2);

  const leftWing = new THREE.Mesh(halfGeo, bladeMat);
  leftWing.position.set(-0.02, 0, 0.18);
  leftWing.rotation.y = -0.22;
  leftWing.castShadow = true;

  const rightWing = new THREE.Mesh(halfGeo, bladeMat);
  rightWing.scale.z = -1;
  rightWing.position.set(0.02, 0, 0.18);
  rightWing.rotation.y = 0.22;
  rightWing.castShadow = true;

  // Steel bottom scraper bar & top hazard stripe bar
  const scraper = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.1, 0.14), edgeMat);
  scraper.position.set(0, -0.32, 0.1);
  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.12, 0.12), hazardMat);
  topTrim.position.set(0, 0.48, 0.12);

  // Blade side marker poles
  const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.65, 8);
  const poleL = new THREE.Mesh(poleGeo, bladeMat);
  poleL.position.set(-1.02, 0.72, 0.06);
  const poleR = new THREE.Mesh(poleGeo, bladeMat);
  poleR.position.set(1.02, 0.72, 0.06);

  bladeSpanGroup.add(leftWing, rightWing, scraper, topTrim, poleL, poleR);
  bladeGroup.add(bladeSpanGroup);
  chassisGroup.add(bladeGroup);

  const setPlowWidthScale = (widthMeters: number) => {
    // Base visual span is ~2.16 units; scale X symmetrically
    const scaleFactor = widthMeters / 2.25;
    bladeSpanGroup.scale.set(scaleFactor, 1, 1);
  };
  setPlowWidthScale(initialWidthMeters);

  const setPaintColor = (hex: number) => {
    paintMaterial.color.setHex(hex);
  };

  return {
    root,
    chassisGroup,
    bladeGroup,
    paintMaterial,
    beaconGroup,
    beaconLensMat,
    headlightBeamLeft,
    headlightBeamRight,
    brakeMat,
    wheels,
    frontSteerPivots,
    setPlowWidthScale,
    setPaintColor,
  };
}

export function createAlpineCabin(cfg: CabinPlacement): THREE.Group {
  const group = new THREE.Group();
  group.position.set(cfg.x, 0, cfg.z);
  group.rotation.y = cfg.rotationY;
  group.scale.setScalar(cfg.scale);

  // Soft contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 7.6),
    new THREE.MeshBasicMaterial({
      map: getRadialShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  group.add(shadowPlane);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x555c6e, roughness: 0.92, metalness: 0.05 });
  const timberMat = new THREE.MeshStandardMaterial({ color: cfg.wallColor, roughness: 0.84, metalness: 0.04 });
  const roofMat = new THREE.MeshStandardMaterial({ color: cfg.roofColor, roughness: 0.65, metalness: 0.1 });
  const snowRoofMat = new THREE.MeshStandardMaterial({ color: 0xe6effa, roughness: 0.72, metalness: 0.02 });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd584,
    emissive: 0xff9d2e,
    emissiveIntensity: 2.1,
    roughness: 0.25,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.88 });

  // 1. Stone foundation plinth
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.6, 4.8), stoneMat);
  foundation.position.y = 0.3;
  foundation.castShadow = true;
  foundation.receiveShadow = true;
  group.add(foundation);

  // 2. Main timber cabin body
  const walls = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.7, 4.4), timberMat);
  walls.position.y = 1.95;
  walls.castShadow = true;
  walls.receiveShadow = true;
  group.add(walls);

  // 3. Steep gable roof + thick snow cap
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-3.25, 0);
  roofShape.lineTo(0, 2.3);
  roofShape.lineTo(3.25, 0);
  roofShape.lineTo(2.9, -0.25);
  roofShape.lineTo(0, 1.85);
  roofShape.lineTo(-2.9, -0.25);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 5.2,
    bevelEnabled: true,
    bevelSize: 0.06,
    bevelThickness: 0.06,
    bevelSegments: 1,
  });
  roofGeo.translate(0, 0, -2.6);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 3.22;
  roof.castShadow = true;
  group.add(roof);

  // Snow blanket layer resting on top of gable roof
  const snowShape = new THREE.Shape();
  snowShape.moveTo(-3.3, 0.06);
  snowShape.lineTo(0, 2.46);
  snowShape.lineTo(3.3, 0.06);
  snowShape.lineTo(3.15, -0.05);
  snowShape.lineTo(0, 2.25);
  snowShape.lineTo(-3.15, -0.05);
  snowShape.closePath();

  const snowGeo = new THREE.ExtrudeGeometry(snowShape, {
    depth: 5.3,
    bevelEnabled: true,
    bevelSize: 0.08,
    bevelThickness: 0.08,
    bevelSegments: 2,
  });
  snowGeo.translate(0, 0, -2.65);
  const snowRoof = new THREE.Mesh(snowGeo, snowRoofMat);
  snowRoof.position.y = 3.28;
  snowRoof.receiveShadow = true;
  group.add(snowRoof);

  // 4. Brick chimney
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 2.1, 0.76),
    new THREE.MeshStandardMaterial({ color: 0x7c4438, roughness: 0.88 })
  );
  chimney.position.set(1.55, 4.7, -0.85);
  chimney.castShadow = true;
  group.add(chimney);

  // 5. Cozy front porch deck + posts + door
  const porch = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, 1.3), darkWoodMat);
  porch.position.set(0, 0.44, 2.75);
  porch.receiveShadow = true;
  group.add(porch);

  const postGeo = new THREE.BoxGeometry(0.16, 2.2, 0.16);
  const postL = new THREE.Mesh(postGeo, darkWoodMat);
  postL.position.set(-1.12, 1.65, 3.2);
  const postR = new THREE.Mesh(postGeo, darkWoodMat);
  postR.position.set(1.12, 1.65, 3.2);
  group.add(postL, postR);

  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.16, 1.5), snowRoofMat);
  porchRoof.position.set(0, 2.8, 2.75);
  porchRoof.rotation.x = 0.2;
  group.add(porchRoof);

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.65, 0.12), darkWoodMat);
  door.position.set(0, 1.4, 2.22);
  group.add(door);

  // 6. Warm glowing windows (front + sides + attic gable)
  const winPositions = [
    { x: -1.65, y: 1.85, z: 2.23, w: 0.88, h: 0.88, ry: 0 },
    { x: 1.65, y: 1.85, z: 2.23, w: 0.88, h: 0.88, ry: 0 },
    { x: 0, y: 3.9, z: 2.23, w: 0.72, h: 0.68, ry: 0 },
    { x: -2.73, y: 1.85, z: 0.7, w: 0.9, h: 0.85, ry: Math.PI / 2 },
    { x: -2.73, y: 1.85, z: -0.9, w: 0.9, h: 0.85, ry: Math.PI / 2 },
    { x: 2.73, y: 1.85, z: 0.7, w: 0.9, h: 0.85, ry: Math.PI / 2 },
    { x: 2.73, y: 1.85, z: -0.9, w: 0.9, h: 0.85, ry: Math.PI / 2 },
  ];

  for (const wp of winPositions) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(wp.w + 0.16, wp.h + 0.16, 0.1), darkWoodMat);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(wp.w, wp.h, 0.12), windowGlowMat);
    frame.position.set(wp.x, wp.y, wp.z);
    pane.position.set(wp.x, wp.y, wp.z);
    frame.rotation.y = wp.ry;
    pane.rotation.y = wp.ry;
    group.add(frame, pane);
  }

  return group;
}

export function createTownGazebo(): THREE.Group {
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x626b7f, roughness: 0.88 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x61402a, roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x35445c, roughness: 0.6 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xe6effa, roughness: 0.72 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffdf9a,
    emissive: 0xffa024,
    emissiveIntensity: 2.5,
  });

  // Stone octagonal plinth
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 3.1, 0.65, 8), stoneMat);
  base.position.y = 0.325;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // 6 Timber pillars
  const pillarGeo = new THREE.CylinderGeometry(0.14, 0.16, 2.8, 8);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const pillar = new THREE.Mesh(pillarGeo, woodMat);
    pillar.position.set(Math.cos(angle) * 2.15, 2.0, Math.sin(angle) * 2.15);
    pillar.castShadow = true;
    group.add(pillar);
  }

  // Hanging central warm lantern
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.56, 6), lanternMat);
  lantern.position.y = 2.65;
  group.add(lantern);

  // Stepped spire roof + snow cap
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.25, 2.2, 8), roofMat);
  roof.position.y = 4.45;
  roof.castShadow = true;
  group.add(roof);

  const snowCap = new THREE.Mesh(new THREE.ConeGeometry(2.95, 1.9, 8), snowMat);
  snowCap.position.y = 4.68;
  group.add(snowCap);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), lanternMat);
  finial.position.y = 5.75;
  group.add(finial);

  return group;
}

export function createStreetlamp(hasPointLight: boolean): THREE.Group {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x202634, roughness: 0.5, metalness: 0.7 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffe49e,
    emissive: 0xffa730,
    emissiveIntensity: 2.6,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.45, 8), ironMat);
  base.position.y = 0.225;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.6, 8), ironMat);
  pole.position.y = 2.05;
  pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.08), ironMat);
  arm.position.set(0.32, 3.82, 0);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 6), ironMat);
  cap.position.set(0.64, 3.74, 0);
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.28, 6), glowMat);
  bulb.position.set(0.64, 3.52, 0);

  group.add(base, pole, arm, cap, bulb);

  if (hasPointLight) {
    const light = new THREE.PointLight(0xffad42, 14, 18, 1.7);
    light.position.set(0.64, 3.3, 0);
    group.add(light);
  }

  return group;
}

export function createSnowdriftMesh(scale: number): THREE.Group {
  const group = new THREE.Group();
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xeaf2ff,
    roughness: 0.75,
    metalness: 0.03,
  });
  const sparkleMat = new THREE.MeshStandardMaterial({
    color: 0xcbe4ff,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.18,
    roughness: 0.55,
  });

  const mainLobe = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 10), snowMat);
  mainLobe.scale.set(1.25, 0.52, 1.05);
  mainLobe.position.y = 0.28;
  mainLobe.castShadow = true;
  mainLobe.receiveShadow = true;

  const sideLobe = new THREE.Mesh(new THREE.SphereGeometry(0.78, 12, 8), snowMat);
  sideLobe.scale.set(1.1, 0.5, 0.95);
  sideLobe.position.set(0.72, 0.2, 0.36);

  const crest = new THREE.Mesh(new THREE.SphereGeometry(0.58, 10, 8), sparkleMat);
  crest.scale.set(1.2, 0.45, 0.8);
  crest.position.set(-0.42, 0.32, -0.22);

  group.add(mainLobe, sideLobe, crest);
  group.scale.setScalar(scale);
  return group;
}
