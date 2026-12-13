export const WORLD_SIZE = 112;
export const WORLD_HALF = WORLD_SIZE / 2; // 56
export const SNOW_GRID_RES = 160;

export interface CabinPlacement {
  x: number;
  z: number;
  rotationY: number;
  scale: number;
  roofColor: number;
  wallColor: number;
  collisionRadius: number;
  drivewayPoint: { x: number; z: number };
}

export interface TreePlacement {
  x: number;
  z: number;
  scale: number;
  rotationY: number;
  tint: number;
}

export interface LampPlacement {
  x: number;
  z: number;
  rotationY: number;
  hasLight: boolean;
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
}

export interface BoxCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
}

export interface RoadSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfWidth: number;
}

// Primary drivable road segments for the mountain town
export const ROAD_SEGMENTS: RoadSegment[] = [
  // Outer loop (north, south, west, east)
  { ax: -36, az: -36, bx: 36, bz: -36, halfWidth: 4.6 },
  { ax: -36, az: 36, bx: 36, bz: 36, halfWidth: 4.6 },
  { ax: -36, az: -36, bx: -36, bz: 36, halfWidth: 4.6 },
  { ax: 36, az: -36, bx: 36, bz: 36, halfWidth: 4.6 },

  // Central cross avenues
  { ax: -36, az: 0, bx: 36, bz: 0, halfWidth: 4.3 },
  { ax: 0, az: -36, bx: 0, bz: 36, halfWidth: 4.3 },

  // Scenic diagonal timberline spur (NW -> center & SE -> east loop)
  { ax: -34, az: -34, bx: -10, bz: -10, halfWidth: 3.6 },
  { ax: 10, az: 10, bx: 34, bz: 34, halfWidth: 3.6 },

  // Cozy cabin driveways
  { ax: -18, az: -36, bx: -18, bz: -45, halfWidth: 2.8 },
  { ax: 18, az: -36, bx: 18, bz: -45, halfWidth: 2.8 },
  { ax: -36, az: -18, bx: -45, bz: -18, halfWidth: 2.8 },
  { ax: 36, az: -16, bx: 45, bz: -16, halfWidth: 2.8 },
  { ax: -18, az: 36, bx: -18, bz: 45, halfWidth: 2.8 },
  { ax: 18, az: 36, bx: 18, bz: 45, halfWidth: 2.8 },
  { ax: -16, az: 18, bx: -16, bz: 0, halfWidth: 3.1 },
  { ax: 18, az: -18, bx: 18, bz: 0, halfWidth: 3.1 },
];

export const TOWN_PLAZA = { x: 0, z: 0, outerRadius: 12.2, innerIslandRadius: 3.2 };

function distToSegmentSq(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 0.0001) return wx * wx + wz * wz;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  const cx = ax + t * vx;
  const cz = az + t * vz;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

/**
 * Returns 0..1 road coverage weight at world (x, z) so edges feather smoothly.
 */
export function getRoadCoverageAt(x: number, z: number): number {
  const plazaDist = Math.hypot(x - TOWN_PLAZA.x, z - TOWN_PLAZA.z);
  if (plazaDist < TOWN_PLAZA.innerIslandRadius - 0.1) {
    return 0;
  }
  if (plazaDist <= TOWN_PLAZA.outerRadius && plazaDist >= TOWN_PLAZA.innerIslandRadius) {
    return 1;
  }

  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const seg = ROAD_SEGMENTS[i];
    const dSq = distToSegmentSq(x, z, seg.ax, seg.az, seg.bx, seg.bz);
    if (dSq <= seg.halfWidth * seg.halfWidth) {
      return 1;
    }
  }
  return 0;
}

export const CABIN_PLACEMENTS: CabinPlacement[] = [
  // North ridge cabins
  {
    x: -18,
    z: -49.5,
    rotationY: 0,
    scale: 1.05,
    roofColor: 0x3b4861,
    wallColor: 0x744d34,
    collisionRadius: 4.1,
    drivewayPoint: { x: -18, z: -42.5 },
  },
  {
    x: 18,
    z: -49.5,
    rotationY: 0,
    scale: 1.0,
    roofColor: 0x523b3b,
    wallColor: 0x67422d,
    collisionRadius: 4.0,
    drivewayPoint: { x: 18, z: -42.5 },
  },
  // West & East cabins
  {
    x: -49.5,
    z: -18,
    rotationY: Math.PI / 2,
    scale: 1.02,
    roofColor: 0x344954,
    wallColor: 0x7b5338,
    collisionRadius: 4.0,
    drivewayPoint: { x: -42.5, z: -18 },
  },
  {
    x: 49.5,
    z: -16,
    rotationY: -Math.PI / 2,
    scale: 1.08,
    roofColor: 0x4b3b4c,
    wallColor: 0x6b452f,
    collisionRadius: 4.2,
    drivewayPoint: { x: 42.5, z: -16 },
  },
  // South village cabins
  {
    x: -18,
    z: 49.5,
    rotationY: Math.PI,
    scale: 1.04,
    roofColor: 0x3b4861,
    wallColor: 0x6e4931,
    collisionRadius: 4.1,
    drivewayPoint: { x: -18, z: 42.5 },
  },
  {
    x: 18,
    z: 49.5,
    rotationY: Math.PI,
    scale: 0.98,
    roofColor: 0x543e39,
    wallColor: 0x7a5136,
    collisionRadius: 3.9,
    drivewayPoint: { x: 18, z: 42.5 },
  },
  // Inner town cottages (facing central streets)
  {
    x: -16,
    z: 22.5,
    rotationY: Math.PI,
    scale: 0.95,
    roofColor: 0x394b59,
    wallColor: 0x754e35,
    collisionRadius: 3.7,
    drivewayPoint: { x: -16, z: 14.5 },
  },
  {
    x: 18,
    z: -22.5,
    rotationY: 0,
    scale: 0.96,
    roofColor: 0x4b3d48,
    wallColor: 0x68432d,
    collisionRadius: 3.7,
    drivewayPoint: { x: 18, z: -14.5 },
  },
];

export const LAMP_PLACEMENTS: LampPlacement[] = [
  { x: -12.6, z: -6.4, rotationY: Math.PI * 0.25, hasLight: true },
  { x: 12.6, z: -6.4, rotationY: -Math.PI * 0.25, hasLight: true },
  { x: -12.6, z: 6.4, rotationY: Math.PI * 0.75, hasLight: true },
  { x: 12.6, z: 6.4, rotationY: -Math.PI * 0.75, hasLight: true },
  { x: -30.4, z: -30.4, rotationY: Math.PI * 0.25, hasLight: false },
  { x: 30.4, z: -30.4, rotationY: -Math.PI * 0.25, hasLight: false },
  { x: -30.4, z: 30.4, rotationY: Math.PI * 0.75, hasLight: false },
  { x: 30.4, z: 30.4, rotationY: -Math.PI * 0.75, hasLight: false },
  { x: -6.2, z: -30.2, rotationY: 0, hasLight: false },
  { x: 6.2, z: 30.2, rotationY: Math.PI, hasLight: false },
  { x: -30.2, z: 6.2, rotationY: Math.PI / 2, hasLight: false },
  { x: 30.2, z: -6.2, rotationY: -Math.PI / 2, hasLight: false },
];

// Deterministic pseudo-random helper
function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function generateTreePlacements(): TreePlacement[] {
  const rand = seededRand(20261213);
  const trees: TreePlacement[] = [];

  // Inner park pockets and outer alpine forest ring
  let attempts = 0;
  while (trees.length < 135 && attempts < 2200) {
    attempts++;
    const x = (rand() * 2 - 1) * 94;
    const z = (rand() * 2 - 1) * 94;

    // Keep clear of roads + generous buffer
    let nearRoad = false;
    for (let dx = -3; dx <= 3 && !nearRoad; dx += 3) {
      for (let dz = -3; dz <= 3 && !nearRoad; dz += 3) {
        if (getRoadCoverageAt(x + dx, z + dz) > 0) nearRoad = true;
      }
    }
    if (nearRoad) continue;

    // Keep clear of town plaza & cabins
    if (Math.hypot(x, z) < 14) continue;
    let tooClose = false;
    for (const c of CABIN_PLACEMENTS) {
      if (Math.hypot(x - c.x, z - c.z) < 8.5) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    for (const t of trees) {
      if (Math.hypot(x - t.x, z - t.z) < 4.4) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const palette = [0x244a42, 0x1e403a, 0x2b5548, 0x224645];
    trees.push({
      x,
      z,
      scale: 0.85 + rand() * 0.48,
      rotationY: rand() * Math.PI * 2,
      tint: palette[Math.floor(rand() * palette.length)],
    });
  }

  return trees;
}

export function generateSnowdriftPoints(count: number, day: number): Array<{ x: number; z: number; scale: number }> {
  const rand = seededRand(991 + day * 137);
  const points: Array<{ x: number; z: number; scale: number }> = [];
  let attempts = 0;

  // Ensure several cozy driveway/intersection drifts plus randomized road drifts
  for (const cabin of CABIN_PLACEMENTS) {
    if (points.length >= count) break;
    if (rand() > 0.32) {
      points.push({
        x: cabin.drivewayPoint.x + (rand() - 0.5) * 1.6,
        z: cabin.drivewayPoint.z + (rand() - 0.5) * 1.6,
        scale: 0.95 + rand() * 0.3,
      });
    }
  }

  while (points.length < count && attempts < 1000) {
    attempts++;
    const x = (rand() * 2 - 1) * 40;
    const z = (rand() * 2 - 1) * 40;
    if (getRoadCoverageAt(x, z) < 1) continue;
    // Don't spawn right on truck starting position (0, 8.5)
    if (Math.hypot(x - 0, z - 8.5) < 7) continue;
    if (Math.hypot(x, z) < 4.8) continue;

    let close = false;
    for (const p of points) {
      if (Math.hypot(x - p.x, z - p.z) < 6.5) {
        close = true;
        break;
      }
    }
    if (close) continue;

    points.push({
      x,
      z,
      scale: 0.85 + rand() * 0.45,
    });
  }

  return points;
}

export function buildStaticColliders(trees: TreePlacement[]): CircleCollider[] {
  const colliders: CircleCollider[] = [];
  // Central gazebo island
  colliders.push({ x: 0, z: 0, radius: 3.1 });
  // Cabins
  for (const c of CABIN_PLACEMENTS) {
    colliders.push({ x: c.x, z: c.z, radius: c.collisionRadius });
  }
  // Streetlamps
  for (const l of LAMP_PLACEMENTS) {
    colliders.push({ x: l.x, z: l.z, radius: 0.48 });
  }
  // Trees inside playable bounds
  for (const t of trees) {
    if (Math.abs(t.x) <= WORLD_HALF + 4 && Math.abs(t.z) <= WORLD_HALF + 4) {
      colliders.push({ x: t.x, z: t.z, radius: 0.95 * t.scale });
    }
  }
  return colliders;
}
