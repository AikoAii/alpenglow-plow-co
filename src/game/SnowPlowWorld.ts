import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SoundEngine } from '../audio/soundEngine';
import {
  GamePhase,
  HudSnapshot,
  PAINT_OPTIONS,
  PaintId,
  ShiftSummary,
  StormConfig,
  UpgradeLevels,
  getStormConfig,
} from '../types/game';
import {
  createAlpineCabin,
  createSnowdriftMesh,
  createSnowplowTruck,
  createStreetlamp,
  createTownGazebo,
  SnowplowTruckRig,
} from './models';
import {
  CABIN_PLACEMENTS,
  CircleCollider,
  LAMP_PLACEMENTS,
  SNOW_GRID_RES,
  WORLD_HALF,
  WORLD_SIZE,
  buildStaticColliders,
  generateSnowdriftPoints,
  generateTreePlacements,
  getRoadCoverageAt,
} from './townLayout';

// Pre-allocated scratch math objects (zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scaleVec = new THREE.Vector3();
const _color = new THREE.Color();

interface SnowParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  rx: number;
  ry: number;
}

interface DriftMoundRuntime {
  x: number;
  z: number;
  radius: number;
  cleared: boolean;
  mesh: THREE.Group;
  popScale: number;
}

export interface SnowPlowCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onShiftComplete: (summary: ShiftSummary) => void;
  onPauseRequested: () => void;
}

export interface VirtualControlsState {
  throttle: number; // -1..1
  steer: number; // -1..1
  drift: boolean;
}

export class SnowPlowWorld {
  private container: HTMLElement;
  private callbacks: SnowPlowCallbacks;
  private sound: SoundEngine;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.OrthographicCamera;
  private isSoftwareGl = false;

  private keyLight!: THREE.DirectionalLight;
  private truckRig!: SnowplowTruckRig;
  private truckLight!: THREE.PointLight;

  // Snow grid state
  private roadMask = new Uint8Array(SNOW_GRID_RES * SNOW_GRID_RES);
  private snowDepth = new Float32Array(SNOW_GRID_RES * SNOW_GRID_RES);
  private bermHeight = new Float32Array(SNOW_GRID_RES * SNOW_GRID_RES);
  private texBytes = new Uint8Array(SNOW_GRID_RES * SNOW_GRID_RES * 4);
  private snowDataTexture!: THREE.DataTexture;
  private totalRoadCells = 0;
  private clearedRoadCells = 0;

  // Town props & colliders
  private colliders: CircleCollider[] = [];
  private driftMounds: DriftMoundRuntime[] = [];
  private moundContainer = new THREE.Group();

  // Instanced particles (snow spray + chimney smoke + falling ambient snow)
  private sprayParticles: SnowParticle[] = [];
  private sprayInstanced!: THREE.InstancedMesh;
  private readonly MAX_SPRAY = 260;

  private smokeParticles: SnowParticle[] = [];
  private smokeInstanced!: THREE.InstancedMesh;
  private readonly MAX_SMOKE = 72;
  private smokeSpawnTimer = 0;

  private ambientSnowPoints!: THREE.Points;
  private ambientSnowPositions!: Float32Array;
  private readonly AMBIENT_FLAKES = 900;

  // Game & physics state
  private phase: GamePhase = 'title';
  private stormConfig: StormConfig = getStormConfig(1);
  private upgrades: UpgradeLevels = { plowWidth: 1, engineSpeed: 1, driftTurbo: 1 };
  private paintId: PaintId = 'vermilion';

  private truckX = 0;
  private truckZ = 8.8;
  private truckHeading = Math.PI * 0.5;
  private truckVx = 0;
  private truckVz = 0;
  private steerAngle = 0;
  private wheelSpin = 0;
  private rollAngle = 0;
  private pitchAngle = 0;

  // Drift & combo state
  private isDrifting = false;
  private driftDuration = 0;
  private comboMultiplier = 1;
  private pendingComboScore = 0;
  private bestComboReached = 1;
  private turboCharge = 0;
  private boostTimer = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;

  // Shift scoring & timer
  private timeRemaining = 75;
  private score = 0;
  private shiftCoins = 0;
  private moundsCleared = 0;
  private targetReached = false;
  private popupText: string | null = null;
  private popupTimer = 0;
  private popupId = 0;
  private snowAccumTimer = 0;
  private bumpCooldown = 0;

  // Camera state
  private frustumSize = 27;
  private camFocusX = 0;
  private camFocusZ = 0;
  private titleOrbitAngle = 0.78;

  // Input state
  private heldKeys = new Set<string>();
  private virtualControls: VirtualControlsState = { throttle: 0, steer: 0, drift: false };

  // Loop & lifecycle
  private clock = new THREE.Clock();
  private frameId = 0;
  private hudEmitTimer = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    sound: SoundEngine,
    initialUpgrades: UpgradeLevels,
    initialPaint: PaintId,
    callbacks: SnowPlowCallbacks
  ) {
    this.container = container;
    this.sound = sound;
    this.upgrades = { ...initialUpgrades };
    this.paintId = initialPaint;
    this.callbacks = callbacks;

    this.initRenderer();
    this.initScene();
    this.initSnowGrid();
    this.buildTownEnvironment();
    this.initParticles();
    this.initTruck();
    this.setupShift(1, false);
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.clock.start();
    this.startLoop();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRenderer(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.container.appendChild(canvas);
  }

  private initScene(): void {
    this.scene = new THREE.Scene();
    const horizonColor = 0x1e243d;
    this.scene.background = new THREE.Color(horizonColor);
    this.scene.fog = new THREE.FogExp2(horizonColor, 0.0066);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const aspect = Math.max(0.5, this.container.clientWidth / Math.max(1, this.container.clientHeight));
    this.camera = new THREE.OrthographicCamera(
      (-this.frustumSize * aspect) / 2,
      (this.frustumSize * aspect) / 2,
      this.frustumSize / 2,
      -this.frustumSize / 2,
      1,
      260
    );
    this.updateCameraTransform(0, 0, 1, 0.785);

    // Twilight alpine 3-point lighting: cool dusk sky + warm sunset alpenglow key + blue rim
    const hemi = new THREE.HemisphereLight(0x88a8ec, 0x262e48, 0.92);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xffb570, 2.05);
    this.keyLight.position.set(28, 36, 18);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    const d = 34;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 110;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x7aa4f8, 0.65);
    rimLight.position.set(-32, 22, -28);
    this.scene.add(rimLight);
  }

  private initSnowGrid(): void {
    this.totalRoadCells = 0;
    for (let gz = 0; gz < SNOW_GRID_RES; gz++) {
      const wz = -WORLD_HALF + ((gz + 0.5) / SNOW_GRID_RES) * WORLD_SIZE;
      for (let gx = 0; gx < SNOW_GRID_RES; gx++) {
        const wx = -WORLD_HALF + ((gx + 0.5) / SNOW_GRID_RES) * WORLD_SIZE;
        const idx = gz * SNOW_GRID_RES + gx;
        const cov = getRoadCoverageAt(wx, wz);
        const isRoad = cov > 0.5 ? 1 : 0;
        this.roadMask[idx] = isRoad;
        if (isRoad) this.totalRoadCells++;
      }
    }

    this.snowDataTexture = new THREE.DataTexture(
      this.texBytes,
      SNOW_GRID_RES,
      SNOW_GRID_RES,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    this.snowDataTexture.magFilter = THREE.LinearFilter;
    this.snowDataTexture.minFilter = THREE.LinearFilter;
    this.snowDataTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.snowDataTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.snowDataTexture.flipY = false;

    // Extended surrounding alpine snowground (never exposed void)
    const outerGroundGeo = new THREE.PlaneGeometry(300, 300, 64, 64);
    outerGroundGeo.rotateX(-Math.PI / 2);
    const pos = outerGroundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const dist = Math.max(Math.abs(vx), Math.abs(vz));
      if (dist > 55) {
        const hill =
          Math.sin(vx * 0.065) * Math.cos(vz * 0.06) * 2.6 +
          Math.max(0, (dist - 58) * 0.14);
        pos.setY(i, hill);
      } else {
        pos.setY(i, -0.04);
      }
    }
    outerGroundGeo.computeVertexNormals();
    const outerGroundMat = new THREE.MeshStandardMaterial({
      color: 0xd0dcf0,
      roughness: 0.86,
      metalness: 0.02,
    });
    const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
    outerGround.receiveShadow = true;
    this.scene.add(outerGround);

    // Playable town road & snow surface with custom PBR onBeforeCompile shader
    const townGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 140, 140);
    townGeo.rotateX(-Math.PI / 2);

    const townMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.04,
    });

    const snowTexUniform = { value: this.snowDataTexture };
    townMat.onBeforeCompile = (shader) => {
      shader.uniforms.uSnowMap = snowTexUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uSnowMap;
          varying vec2 vSnowUv;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vSnowUv = uv;
          vec4 sData = texture2D(uSnowMap, vSnowUv);
          float roadBit = sData.r;
          float depthVal = sData.g;
          float bermVal = sData.b;
          float heightOffset = mix(0.24, depthVal * 0.22 + bermVal * 0.24, roadBit);
          transformed.y += heightOffset;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uSnowMap;
          varying vec2 vSnowUv;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec4 sFrag = texture2D(uSnowMap, vSnowUv);
          float fRoad = smoothstep(0.35, 0.65, sFrag.r);
          float fSnow = smoothstep(0.08, 0.34, sFrag.g);
          float fBerm = sFrag.b;

          // Subtle procedural grain for salted asphalt vs powdery snow
          float grain = fract(sin(dot(vSnowUv * 420.0, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 asphaltCol = vec3(0.145, 0.165, 0.215) + (grain - 0.5) * 0.025;
          // Subtle road curb edge darkening
          float curb = smoothstep(0.35, 0.72, sFrag.r) * (1.0 - smoothstep(0.72, 0.95, sFrag.r));
          asphaltCol = mix(asphaltCol, vec3(0.22, 0.25, 0.32), curb * 0.45);

          vec3 roadSnowCol = vec3(0.84, 0.89, 0.96) + (grain - 0.5) * 0.018;
          vec3 meadowSnowCol = vec3(0.78, 0.85, 0.95) + (grain - 0.5) * 0.022;
          vec3 bermCol = vec3(0.92, 0.95, 1.0);

          vec3 roadSurface = mix(asphaltCol, roadSnowCol, fSnow);
          roadSurface = mix(roadSurface, bermCol, clamp(fBerm * 0.85, 0.0, 0.9));
          vec3 finalGround = mix(meadowSnowCol, roadSurface, fRoad);
          diffuseColor.rgb *= finalGround;`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          vec4 sRough = texture2D(uSnowMap, vSnowUv);
          float rRoad = smoothstep(0.35, 0.65, sRough.r);
          float rSnow = smoothstep(0.08, 0.34, sRough.g);
          float targetRough = mix(0.86, mix(0.36, 0.84, rSnow), rRoad);
          roughnessFactor = targetRough;`
        );
    };

    const townMesh = new THREE.Mesh(townGeo, townMat);
    townMesh.position.y = 0.02;
    townMesh.receiveShadow = true;
    this.scene.add(townMesh);
  }

  private buildTownEnvironment(): void {
    // 1. Distant Twilight Alpine Mountain Peaks Ring
    const peakGeo = new THREE.ConeGeometry(16, 26, 6);
    const peakMat = new THREE.MeshStandardMaterial({
      color: 0x2d3756,
      roughness: 0.9,
      flatShading: true,
    });
    const peakCapGeo = new THREE.ConeGeometry(8.6, 13.5, 6);
    const peakCapMat = new THREE.MeshStandardMaterial({
      color: 0xc8d8f2,
      roughness: 0.78,
      flatShading: true,
    });

    const peakCount = 22;
    const peakInst = new THREE.InstancedMesh(peakGeo, peakMat, peakCount);
    const capInst = new THREE.InstancedMesh(peakCapGeo, peakCapMat, peakCount);
    for (let i = 0; i < peakCount; i++) {
      const ang = (i / peakCount) * Math.PI * 2 + (i % 2) * 0.08;
      const rad = 96 + (i % 3) * 14;
      const s = 0.95 + (i % 4) * 0.28;
      _vec3A.set(Math.cos(ang) * rad, 11 * s, Math.sin(ang) * rad);
      _euler.set(0, ang * 1.7, 0);
      _quat.setFromEuler(_euler);
      _scaleVec.set(s * 1.15, s, s * 1.15);
      _mat4.compose(_vec3A, _quat, _scaleVec);
      peakInst.setMatrixAt(i, _mat4);

      _vec3A.set(Math.cos(ang) * rad, 17.5 * s, Math.sin(ang) * rad);
      _mat4.compose(_vec3A, _quat, _scaleVec);
      capInst.setMatrixAt(i, _mat4);
    }
    peakInst.computeBoundingSphere();
    capInst.computeBoundingSphere();
    this.scene.add(peakInst, capInst);

    // 2. Central Town Gazebo
    const gazebo = createTownGazebo();
    this.scene.add(gazebo);

    // 3. Cozy Alpine Cabins
    for (const cabinCfg of CABIN_PLACEMENTS) {
      const cabin = createAlpineCabin(cabinCfg);
      this.scene.add(cabin);
    }

    // 4. Amber Streetlamps
    for (const lampCfg of LAMP_PLACEMENTS) {
      const lamp = createStreetlamp(lampCfg.hasLight);
      lamp.position.set(lampCfg.x, 0, lampCfg.z);
      lamp.rotation.y = lampCfg.rotationY;
      this.scene.add(lamp);
    }

    // 5. Instanced Snow-Dusted Pine Trees (multi-tier composite via InstancedMesh)
    const trees = generateTreePlacements();
    const count = trees.length;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.3, 7);
    trunkGeo.translate(0, 0.65, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3325, roughness: 0.9 });

    const tier1Geo = new THREE.ConeGeometry(1.45, 2.3, 7);
    tier1Geo.translate(0, 2.0, 0);
    const tier2Geo = new THREE.ConeGeometry(1.12, 2.0, 7);
    tier2Geo.translate(0, 3.15, 0);
    const tier3Geo = new THREE.ConeGeometry(0.75, 1.6, 7);
    tier3Geo.translate(0, 4.2, 0);

    const boughMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const snowCapGeo = new THREE.ConeGeometry(0.68, 1.1, 7);
    snowCapGeo.translate(0, 4.5, 0);
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xe3edfa, roughness: 0.75 });

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const t1Inst = new THREE.InstancedMesh(tier1Geo, boughMat, count);
    const t2Inst = new THREE.InstancedMesh(tier2Geo, boughMat, count);
    const t3Inst = new THREE.InstancedMesh(tier3Geo, boughMat, count);
    const capInstTree = new THREE.InstancedMesh(snowCapGeo, snowCapMat, count);

    t1Inst.castShadow = !this.isSoftwareGl;
    t2Inst.castShadow = !this.isSoftwareGl;
    t3Inst.castShadow = !this.isSoftwareGl;

    for (let i = 0; i < count; i++) {
      const t = trees[i];
      _vec3A.set(t.x, 0, t.z);
      _euler.set(0, t.rotationY, 0);
      _quat.setFromEuler(_euler);
      _scaleVec.setScalar(t.scale);
      _mat4.compose(_vec3A, _quat, _scaleVec);

      trunkInst.setMatrixAt(i, _mat4);
      t1Inst.setMatrixAt(i, _mat4);
      t2Inst.setMatrixAt(i, _mat4);
      t3Inst.setMatrixAt(i, _mat4);
      capInstTree.setMatrixAt(i, _mat4);

      _color.setHex(t.tint);
      t1Inst.setColorAt(i, _color);
      t2Inst.setColorAt(i, _color);
      t3Inst.setColorAt(i, _color);
    }
    trunkInst.computeBoundingSphere();
    t1Inst.computeBoundingSphere();
    t2Inst.computeBoundingSphere();
    t3Inst.computeBoundingSphere();
    capInstTree.computeBoundingSphere();
    this.scene.add(trunkInst, t1Inst, t2Inst, t3Inst, capInstTree);

    // 6. Rustic Split-Rail Perimeter Fences at outer corners
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x5c3e2b, roughness: 0.88 });
    const fencePostGeo = new THREE.BoxGeometry(0.22, 1.05, 0.22);
    const fenceRailGeo = new THREE.BoxGeometry(3.8, 0.14, 0.1);
    const fenceGroup = new THREE.Group();
    const fenceOffsets = [
      { x: -43, z: -43, ry: 0 },
      { x: -39, z: -43, ry: 0 },
      { x: 43, z: -43, ry: 0 },
      { x: 39, z: -43, ry: 0 },
      { x: -43, z: 43, ry: 0 },
      { x: -39, z: 43, ry: 0 },
      { x: 43, z: 43, ry: 0 },
      { x: 39, z: 43, ry: 0 },
    ];
    for (const f of fenceOffsets) {
      const seg = new THREE.Group();
      const p1 = new THREE.Mesh(fencePostGeo, fenceMat);
      p1.position.set(-1.8, 0.52, 0);
      const p2 = new THREE.Mesh(fencePostGeo, fenceMat);
      p2.position.set(1.8, 0.52, 0);
      const r1 = new THREE.Mesh(fenceRailGeo, fenceMat);
      r1.position.set(0, 0.45, 0);
      const r2 = new THREE.Mesh(fenceRailGeo, fenceMat);
      r2.position.set(0, 0.82, 0);
      seg.add(p1, p2, r1, r2);
      seg.position.set(f.x, 0, f.z);
      seg.rotation.y = f.ry;
      fenceGroup.add(seg);
    }
    this.scene.add(fenceGroup);

    this.scene.add(this.moundContainer);
    this.colliders = buildStaticColliders(trees);
  }

  private initParticles(): void {
    // 1. Snow spray / boost spark instanced chunks
    const sprayGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const sprayMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
      metalness: 0.02,
    });
    this.sprayInstanced = new THREE.InstancedMesh(sprayGeo, sprayMat, this.MAX_SPRAY);
    this.sprayInstanced.frustumCulled = false;

    for (let i = 0; i < this.MAX_SPRAY; i++) {
      this.sprayParticles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        rx: 0,
        ry: 0,
      });
      _mat4.makeScale(0, 0, 0);
      this.sprayInstanced.setMatrixAt(i, _mat4);
      _color.setHex(0xeaf2ff);
      this.sprayInstanced.setColorAt(i, _color);
    }
    this.scene.add(this.sprayInstanced);

    // 2. Cozy chimney smoke puffs
    const smokeGeo = new THREE.IcosahedronGeometry(0.45, 1);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xd0d8ea,
      transparent: true,
      opacity: 0.42,
      roughness: 1.0,
      depthWrite: false,
    });
    this.smokeInstanced = new THREE.InstancedMesh(smokeGeo, smokeMat, this.MAX_SMOKE);
    this.smokeInstanced.frustumCulled = false;
    for (let i = 0; i < this.MAX_SMOKE; i++) {
      this.smokeParticles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        rx: 0,
        ry: 0,
      });
      _mat4.makeScale(0, 0, 0);
      this.smokeInstanced.setMatrixAt(i, _mat4);
    }
    this.scene.add(this.smokeInstanced);

    // 3. Ambient twilight falling snow
    const snowGeo = new THREE.BufferGeometry();
    this.ambientSnowPositions = new Float32Array(this.AMBIENT_FLAKES * 3);
    for (let i = 0; i < this.AMBIENT_FLAKES; i++) {
      this.ambientSnowPositions[i * 3] = (Math.random() - 0.5) * 120;
      this.ambientSnowPositions[i * 3 + 1] = Math.random() * 34;
      this.ambientSnowPositions[i * 3 + 2] = (Math.random() - 0.5) * 120;
    }
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.ambientSnowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xe6efff,
      size: 0.28,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    this.ambientSnowPoints = new THREE.Points(snowGeo, snowMat);
    this.scene.add(this.ambientSnowPoints);
  }

  private initTruck(): void {
    const paint = PAINT_OPTIONS.find((p) => p.id === this.paintId) ?? PAINT_OPTIONS[0];
    const widthMeters = this.getPlowWidthMeters();
    this.truckRig = createSnowplowTruck(paint.hex, widthMeters);
    this.scene.add(this.truckRig.root);

    // Warm forward illumination light attached to truck
    this.truckLight = new THREE.PointLight(0xffe0a3, 9, 14, 1.6);
    this.truckLight.position.set(0, 1.4, 3.0);
    this.truckRig.root.add(this.truckLight);
  }

  private getPlowWidthMeters(): number {
    return 3.4 + (this.upgrades.plowWidth - 1) * 0.65;
  }

  public applyUpgradesAndPaint(upgrades: UpgradeLevels, paintId: PaintId): void {
    this.upgrades = { ...upgrades };
    this.paintId = paintId;
    const paint = PAINT_OPTIONS.find((p) => p.id === paintId) ?? PAINT_OPTIONS[0];
    this.truckRig.setPaintColor(paint.hex);
    this.truckRig.setPlowWidthScale(this.getPlowWidthMeters());
  }

  public setPhase(nextPhase: GamePhase): void {
    this.phase = nextPhase;
    if (nextPhase !== 'playing') {
      this.heldKeys.clear();
      this.sound.updateLoop(false, 0, 0, false, false);
    }
  }

  public startNewShift(day: number): void {
    this.setupShift(day, true);
    this.phase = 'playing';
  }

  public resetToTitle(day: number): void {
    this.setupShift(day, false);
    this.phase = 'title';
  }

  public finishShiftEarly(): void {
    if (this.phase === 'playing' && this.targetReached) {
      this.finishShift();
    }
  }

  private setupShift(day: number, clearCenterStart: boolean): void {
    this.stormConfig = getStormConfig(day);
    this.timeRemaining = this.stormConfig.durationSec;
    this.score = 0;
    this.shiftCoins = 0;
    this.moundsCleared = 0;
    this.targetReached = false;
    this.popupText = null;
    this.popupTimer = 0;

    // Reset truck at south edge of Town Square facing East
    this.truckX = 0;
    this.truckZ = 8.4;
    this.truckHeading = Math.PI * 0.5;
    this.truckVx = 0;
    this.truckVz = 0;
    this.steerAngle = 0;
    this.rollAngle = 0;
    this.pitchAngle = 0;
    this.isDrifting = false;
    this.driftDuration = 0;
    this.comboMultiplier = 1;
    this.pendingComboScore = 0;
    this.bestComboReached = 1;
    this.turboCharge = 0;
    this.boostTimer = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;

    this.truckRig.root.position.set(this.truckX, 0, this.truckZ);
    this.truckRig.root.rotation.y = this.truckHeading;
    this.camFocusX = this.truckX;
    this.camFocusZ = this.truckZ;

    // Fill road snow grid
    this.clearedRoadCells = 0;
    for (let i = 0; i < this.snowDepth.length; i++) {
      if (this.roadMask[i]) {
        this.snowDepth[i] = this.stormConfig.initialSnowDepth;
      } else {
        this.snowDepth[i] = 1.0;
      }
      this.bermHeight[i] = 0;
    }

    if (clearCenterStart) {
      this.clearSnowCircle(this.truckX, this.truckZ, 2.1, false);
    }
    this.syncSnowTexture();

    // Rebuild 3D snowdrift mounds
    while (this.moundContainer.children.length > 0) {
      const child = this.moundContainer.children[0];
      this.moundContainer.remove(child);
    }
    const moundPts = generateSnowdriftPoints(this.stormConfig.driftMoundCount, day);
    this.driftMounds = moundPts.map((pt) => {
      const mesh = createSnowdriftMesh(pt.scale);
      mesh.position.set(pt.x, 0, pt.z);
      this.moundContainer.add(mesh);
      return {
        x: pt.x,
        z: pt.z,
        radius: 1.45 * pt.scale,
        cleared: false,
        mesh,
        popScale: 1,
      };
    });

    this.emitHud();
  }

  private clearSnowCircle(wx: number, wz: number, radius: number, awardPoints: boolean): number {
    const gxCenter = Math.floor(((wx + WORLD_HALF) / WORLD_SIZE) * SNOW_GRID_RES);
    const gzCenter = Math.floor(((wz + WORLD_HALF) / WORLD_SIZE) * SNOW_GRID_RES);
    const cellRadius = Math.ceil((radius / WORLD_SIZE) * SNOW_GRID_RES);
    const cellSize = WORLD_SIZE / SNOW_GRID_RES;

    let clearedDelta = 0;
    const minX = Math.max(0, gxCenter - cellRadius);
    const maxX = Math.min(SNOW_GRID_RES - 1, gxCenter + cellRadius);
    const minZ = Math.max(0, gzCenter - cellRadius);
    const maxZ = Math.min(SNOW_GRID_RES - 1, gzCenter + cellRadius);

    for (let gz = minZ; gz <= maxZ; gz++) {
      const cz = -WORLD_HALF + (gz + 0.5) * cellSize;
      const dz = cz - wz;
      for (let gx = minX; gx <= maxX; gx++) {
        const idx = gz * SNOW_GRID_RES + gx;
        if (!this.roadMask[idx]) continue;

        const cx = -WORLD_HALF + (gx + 0.5) * cellSize;
        const dx = cx - wx;
        if (dx * dx + dz * dz <= radius * radius) {
          const prev = this.snowDepth[idx];
          if (prev > 0.02) {
            const wasUnclean = prev > 0.25;
            this.snowDepth[idx] = 0;
            this.bermHeight[idx] = Math.max(0, this.bermHeight[idx] - 0.5);
            clearedDelta += prev;
            if (wasUnclean) {
              this.clearedRoadCells++;
            }
          }
        }
      }
    }

    if (awardPoints && clearedDelta > 0) {
      const mult = this.isDrifting ? this.comboMultiplier : 1;
      const pts = Math.round(clearedDelta * 8 * mult);
      this.score += pts;
      if (this.isDrifting) {
        this.pendingComboScore += Math.round(clearedDelta * 6 * mult);
      }
      this.shiftCoins += Math.floor(clearedDelta * 0.45);
    }

    return clearedDelta;
  }

  private depositBerm(wx: number, wz: number, amount: number): void {
    const gx = Math.floor(((wx + WORLD_HALF) / WORLD_SIZE) * SNOW_GRID_RES);
    const gz = Math.floor(((wz + WORLD_HALF) / WORLD_SIZE) * SNOW_GRID_RES);
    if (gx < 1 || gx >= SNOW_GRID_RES - 1 || gz < 1 || gz >= SNOW_GRID_RES - 1) return;
    const idx = gz * SNOW_GRID_RES + gx;
    if (!this.roadMask[idx]) return;
    if (this.snowDepth[idx] > 0.2) {
      this.bermHeight[idx] = Math.min(1, this.bermHeight[idx] + amount);
    }
  }

  private syncSnowTexture(): void {
    const total = SNOW_GRID_RES * SNOW_GRID_RES;
    for (let i = 0; i < total; i++) {
      const o = i * 4;
      this.texBytes[o] = this.roadMask[i] ? 255 : 0;
      this.texBytes[o + 1] = Math.max(0, Math.min(255, Math.round(this.snowDepth[i] * 255)));
      this.texBytes[o + 2] = Math.max(0, Math.min(255, Math.round(this.bermHeight[i] * 255)));
      this.texBytes[o + 3] = 255;
    }
    this.snowDataTexture.needsUpdate = true;
  }

  private spawnSprayParticle(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, isSpark: boolean): void {
    for (let i = 0; i < this.MAX_SPRAY; i++) {
      const p = this.sprayParticles[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.life = 0;
        p.maxLife = isSpark ? 0.32 + Math.random() * 0.18 : 0.45 + Math.random() * 0.35;
        p.size = size;
        p.rx = Math.random() * Math.PI;
        p.ry = Math.random() * Math.PI;
        _color.setHex(isSpark ? 0xffb02e : 0xedf4ff);
        this.sprayInstanced.setColorAt(i, _color);
        if (this.sprayInstanced.instanceColor) {
          this.sprayInstanced.instanceColor.needsUpdate = true;
        }
        return;
      }
    }
  }

  private spawnSmokePuff(x: number, y: number, z: number): void {
    for (let i = 0; i < this.MAX_SMOKE; i++) {
      const p = this.smokeParticles[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = (Math.random() - 0.3) * 0.45;
        p.vy = 1.2 + Math.random() * 0.55;
        p.vz = (Math.random() - 0.5) * 0.35;
        p.life = 0;
        p.maxLife = 2.4 + Math.random() * 0.8;
        p.size = 0.5 + Math.random() * 0.35;
        p.rx = Math.random() * Math.PI;
        p.ry = Math.random() * Math.PI;
        return;
      }
    }
  }

  public setVirtualControls(next: Partial<VirtualControlsState>): void {
    Object.assign(this.virtualControls, next);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      if (this.phase === 'playing') {
        e.preventDefault();
      }
    }
    if (code === 'Escape' && !e.repeat) {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.callbacks.onPauseRequested();
      }
      return;
    }
    this.heldKeys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private handleWindowBlur = (): void => {
    this.heldKeys.clear();
    this.virtualControls.throttle = 0;
    this.virtualControls.steer = 0;
    this.virtualControls.drift = false;
  };

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h);
    this.updateFrustum(w, h);
  }

  private updateFrustum(w: number, h: number): void {
    const aspect = w / h;
    this.camera.left = (-this.frustumSize * aspect) / 2;
    this.camera.right = (this.frustumSize * aspect) / 2;
    this.camera.top = this.frustumSize / 2;
    this.camera.bottom = -this.frustumSize / 2;
    this.camera.updateProjectionMatrix();
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    const elapsed = this.clock.elapsedTime;

    // Ambient beacon flash & falling snow run even on title/paused screens
    const beaconFlash = 0.7 + 1.8 * Math.pow(Math.max(0, Math.sin(elapsed * 7.5)), 2);
    this.truckRig.beaconLensMat.emissiveIntensity = beaconFlash;
    this.truckRig.beaconGroup.rotation.y += dt * 4.5;

    this.updateAmbientSnow(dt, elapsed);
    this.updateChimneySmoke(dt);
    this.updateSprayParticles(dt);

    if (this.phase === 'title') {
      this.titleOrbitAngle += dt * 0.14;
      const targetFrustum = 30;
      this.frustumSize += (targetFrustum - this.frustumSize) * (1 - Math.exp(-4 * dt));
      this.updateFrustum(this.container.clientWidth, Math.max(1, this.container.clientHeight));

      this.camFocusX = Math.sin(this.titleOrbitAngle) * 7;
      this.camFocusZ = Math.cos(this.titleOrbitAngle) * 7;
      this.updateCameraTransform(this.camFocusX, this.camFocusZ, dt, this.titleOrbitAngle);
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    // Brief crunchy hitstop when smashing deep snowdrifts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.5);
      return;
    }

    if (this.popupTimer > 0) {
      this.popupTimer -= dt;
      if (this.popupTimer <= 0) this.popupText = null;
    }
    if (this.bumpCooldown > 0) this.bumpCooldown -= dt;

    // Update shift timer
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (this.timeRemaining <= 0) {
      this.finishShift();
      return;
    }

    // Light continuous snowfall re-dusts cleared spots slightly during heavier storms
    this.snowAccumTimer += dt;
    if (this.snowAccumTimer > 0.45 && this.stormConfig.snowfallRate > 0) {
      const stepSnow = this.stormConfig.snowfallRate * this.snowAccumTimer;
      this.snowAccumTimer = 0;
      for (let k = 0; k < 28; k++) {
        const idx = Math.floor(Math.random() * this.snowDepth.length);
        if (this.roadMask[idx] && this.snowDepth[idx] < 0.24) {
          this.snowDepth[idx] = Math.min(0.24, this.snowDepth[idx] + stepSnow * 6);
        }
      }
    }

    // 1. Read separated held inputs
    let throttle = this.virtualControls.throttle;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) throttle += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) throttle -= 1;
    throttle = Math.max(-1, Math.min(1, throttle));

    let steerInput = this.virtualControls.steer;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) steerInput += 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) steerInput -= 1;
    steerInput = Math.max(-1, Math.min(1, steerInput));

    const wantDrift = this.heldKeys.has('Space') || this.virtualControls.drift;

    // 2. Arcade Snowplow & Drift Physics
    const engineLvl = this.upgrades.engineSpeed;
    const driftLvl = this.upgrades.driftTurbo;
    const maxSpeed = 16.5 + (engineLvl - 1) * 2.3 + (this.boostTimer > 0 ? 7.2 : 0);
    const accel = 28 + (engineLvl - 1) * 4.0 + (this.boostTimer > 0 ? 18 : 0);

    const fwdX = Math.sin(this.truckHeading);
    const fwdZ = Math.cos(this.truckHeading);
    const rightX = Math.cos(this.truckHeading);
    const rightZ = -Math.sin(this.truckHeading);

    const fwdSpeed = this.truckVx * fwdX + this.truckVz * fwdZ;
    const latSpeed = this.truckVx * rightX + this.truckVz * rightZ;
    const speedMag = Math.hypot(this.truckVx, this.truckVz);

    if (this.boostTimer > 0) {
      this.boostTimer -= dt;
      // Exhaust sparks during turbo boost
      if (Math.random() < 0.7) {
        this.spawnSprayParticle(
          this.truckX - fwdX * 1.9 + (Math.random() - 0.5) * 1.1,
          0.9,
          this.truckZ - fwdZ * 1.9 + (Math.random() - 0.5) * 1.1,
          -fwdX * 5 + (Math.random() - 0.5) * 2,
          1.4 + Math.random() * 1.5,
          -fwdZ * 5 + (Math.random() - 0.5) * 2,
          0.65,
          true
        );
      }
    }

    // Enter / sustain / exit drift
    const canDrift = wantDrift && speedMag > 5.0 && (Math.abs(steerInput) > 0.1 || Math.abs(latSpeed) > 2.2);
    if (canDrift) {
      if (!this.isDrifting) {
        this.isDrifting = true;
        this.driftDuration = 0;
        this.comboMultiplier = 1;
        this.pendingComboScore = 0;
      }
      this.driftDuration += dt * (1 + (driftLvl - 1) * 0.14);
      this.turboCharge = Math.min(1, this.driftDuration / 1.45);

      let nextMult = 1;
      if (this.driftDuration >= 3.4) nextMult = 5;
      else if (this.driftDuration >= 2.3) nextMult = 4;
      else if (this.driftDuration >= 1.35) nextMult = 3;
      else if (this.driftDuration >= 0.55) nextMult = 2;

      if (nextMult > this.comboMultiplier) {
        this.comboMultiplier = nextMult;
        this.bestComboReached = Math.max(this.bestComboReached, nextMult);
        this.sound.playComboTier(nextMult);
        this.triggerPopup(`x${nextMult} DRIFT COMBO!`);
      }
    } else if (this.isDrifting) {
      // Bank combo & trigger boost!
      const earnedCoins = Math.round(this.pendingComboScore * 0.12) + (this.comboMultiplier > 1 ? this.comboMultiplier * 4 : 0);
      const gotBoost = this.turboCharge >= 0.35;
      if (this.pendingComboScore > 0 || gotBoost) {
        this.score += this.pendingComboScore;
        this.shiftCoins += earnedCoins;
        if (gotBoost) {
          const boostDur = 1.05 + (driftLvl - 1) * 0.35;
          this.boostTimer = boostDur;
          this.truckVx += fwdX * (5.5 + driftLvl * 0.8);
          this.truckVz += fwdZ * (5.5 + driftLvl * 0.8);
          this.triggerPopup(`TURBO +${this.pendingComboScore} · $${earnedCoins}`);
        } else if (earnedCoins > 0) {
          this.triggerPopup(`DRIFT +${this.pendingComboScore} · $${earnedCoins}`);
        }
        this.sound.playDriftBank(this.comboMultiplier, gotBoost);
      }
      this.isDrifting = false;
      this.driftDuration = 0;
      this.comboMultiplier = 1;
      this.pendingComboScore = 0;
      this.turboCharge = 0;
    }

    // Steering response
    const turnScale = Math.min(1, speedMag / 3.5) * (fwdSpeed >= -0.5 ? 1 : -1);
    const turnRate = (this.isDrifting ? 3.55 : 2.65) * steerInput * turnScale;
    this.truckHeading += turnRate * dt;

    // Apply throttle & reverse
    let nextFwd = fwdSpeed;
    if (throttle > 0) {
      nextFwd += throttle * accel * dt;
    } else if (throttle < 0) {
      nextFwd += throttle * accel * 0.72 * dt;
    } else {
      nextFwd *= Math.exp(-3.4 * dt);
    }

    // Auto-boost push
    if (this.boostTimer > 0) {
      nextFwd = Math.max(nextFwd, maxSpeed * 0.92);
    }
    nextFwd = Math.max(-9.5, Math.min(maxSpeed, nextFwd));

    // Lateral grip (slippery when drifting, planted otherwise)
    const latGrip = this.isDrifting ? 2.4 : 9.8;
    const nextLat = latSpeed * Math.exp(-latGrip * dt);

    const nFwdX = Math.sin(this.truckHeading);
    const nFwdZ = Math.cos(this.truckHeading);
    const nRightX = Math.cos(this.truckHeading);
    const nRightZ = -Math.sin(this.truckHeading);

    this.truckVx = nFwdX * nextFwd + nRightX * nextLat;
    this.truckVz = nFwdZ * nextFwd + nRightZ * nextLat;

    this.truckX += this.truckVx * dt;
    this.truckZ += this.truckVz * dt;

    // World bounds clamp (soft alpine snowbank boundary)
    const maxBound = WORLD_HALF - 3.5;
    if (this.truckX < -maxBound) {
      this.truckX = -maxBound;
      this.truckVx = Math.max(0, this.truckVx);
    } else if (this.truckX > maxBound) {
      this.truckX = maxBound;
      this.truckVx = Math.min(0, this.truckVx);
    }
    if (this.truckZ < -maxBound) {
      this.truckZ = -maxBound;
      this.truckVz = Math.max(0, this.truckVz);
    } else if (this.truckZ > maxBound) {
      this.truckZ = maxBound;
      this.truckVz = Math.min(0, this.truckVz);
    }

    // Static collider resolution (cabins, gazebo, streetlamps, trees)
    const truckRadius = 1.65;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      const dx = this.truckX - c.x;
      const dz = this.truckZ - c.z;
      const minD = truckRadius + c.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        this.truckX = c.x + nx * minD;
        this.truckZ = c.z + nz * minD;

        const vn = this.truckVx * nx + this.truckVz * nz;
        if (vn < 0) {
          this.truckVx -= 1.25 * vn * nx;
          this.truckVz -= 1.25 * vn * nz;
          if (Math.abs(vn) > 3.5 && this.bumpCooldown <= 0) {
            this.sound.playBump();
            this.shakeIntensity = Math.min(0.45, Math.abs(vn) * 0.03);
            this.bumpCooldown = 0.25;
          }
        }
      }
    }

    // 3. Plow Snow Clearing Along Wide Blade Front
    const plowWidth = this.getPlowWidthMeters();
    const bladeCenterX = this.truckX + nFwdX * 2.25;
    const bladeCenterZ = this.truckZ + nFwdZ * 2.25;
    const samples = 5;
    let totalClearedThisFrame = 0;

    for (let s = 0; s < samples; s++) {
      const t = (s / (samples - 1)) * 2 - 1; // -1 .. +1
      const sx = bladeCenterX + nRightX * (t * (plowWidth * 0.45));
      const sz = bladeCenterZ + nRightZ * (t * (plowWidth * 0.45));
      totalClearedThisFrame += this.clearSnowCircle(sx, sz, 0.92, true);
    }

    // Deposit slight snow berm along left/right blade wing tips
    if (totalClearedThisFrame > 0.2) {
      const bermStrength = Math.min(0.3, totalClearedThisFrame * 0.04);
      this.depositBerm(
        bladeCenterX + nRightX * (plowWidth * 0.56),
        bladeCenterZ + nRightZ * (plowWidth * 0.56),
        bermStrength
      );
      this.depositBerm(
        bladeCenterX - nRightX * (plowWidth * 0.56),
        bladeCenterZ - nRightZ * (plowWidth * 0.56),
        bermStrength
      );
    }

    // Check 3D Snowdrift Mounds smash
    for (let i = 0; i < this.driftMounds.length; i++) {
      const m = this.driftMounds[i];
      if (m.cleared) {
        if (m.popScale > 0.01) {
          m.popScale = Math.max(0, m.popScale - dt * 5.5);
          m.mesh.scale.setScalar(m.popScale);
          if (m.popScale <= 0.01) m.mesh.visible = false;
        }
        continue;
      }
      const dx = bladeCenterX - m.x;
      const dz = bladeCenterZ - m.z;
      const hitR = m.radius + plowWidth * 0.35;
      if (dx * dx + dz * dz < hitR * hitR) {
        m.cleared = true;
        this.moundsCleared++;
        const bonusPts = 140 * this.comboMultiplier;
        const bonusCoin = 14 + (this.comboMultiplier > 1 ? this.comboMultiplier * 2 : 0);
        this.score += bonusPts;
        this.shiftCoins += bonusCoin;
        if (this.isDrifting) {
          this.pendingComboScore += 90 * this.comboMultiplier;
        }
        this.hitstopTimer = 0.035;
        this.shakeIntensity = 0.52;
        this.sound.playSnowbankSmash();
        this.triggerPopup(`DRIFT CLEARED +$${bonusCoin}`);

        // Chunky radial snow burst
        for (let k = 0; k < 20; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 3.5 + Math.random() * 6.5;
          this.spawnSprayParticle(
            m.x,
            0.55,
            m.z,
            Math.cos(ang) * spd + this.truckVx * 0.35,
            3.2 + Math.random() * 4.5,
            Math.sin(ang) * spd + this.truckVz * 0.35,
            0.95 + Math.random() * 0.65,
            false
          );
        }
      }
    }

    // Sync snow grid texture if any snow changed (or periodically)
    if (totalClearedThisFrame > 0 || this.snowAccumTimer === 0) {
      this.syncSnowTexture();
    }

    // Check target % threshold
    const clearedPct = this.getClearedPercent();
    if (!this.targetReached && clearedPct >= this.stormConfig.targetPercent) {
      this.targetReached = true;
      this.sound.playTargetReached();
      this.triggerPopup(`TARGET CLEARED! KEEP PLOWING FOR BONUS!`);
    }

    // Emit blade snow spray particles proportional to snow cleared
    if (totalClearedThisFrame > 0.08 && speedMag > 1.8) {
      const spawnCount = Math.min(5, Math.ceil(totalClearedThisFrame * 0.9));
      for (let i = 0; i < spawnCount; i++) {
        const side = Math.random() > 0.5 ? 1 : -1;
        this.spawnSprayParticle(
          bladeCenterX + nRightX * side * (plowWidth * 0.38),
          0.38,
          bladeCenterZ + nRightZ * side * (plowWidth * 0.38),
          nRightX * side * (2.6 + Math.random() * 3.0) + nFwdX * 1.5,
          2.0 + Math.random() * 2.6,
          nRightZ * side * (2.6 + Math.random() * 3.0) + nFwdZ * 1.5,
          0.65 + Math.random() * 0.45,
          false
        );
      }
    }

    // Drift rear-tire snow rooster-tails
    if (this.isDrifting && Math.random() < 0.85) {
      const side = Math.random() > 0.5 ? 1 : -1;
      this.spawnSprayParticle(
        this.truckX - nFwdX * 1.3 + nRightX * side * 0.95,
        0.25,
        this.truckZ - nFwdZ * 1.3 + nRightZ * side * 0.95,
        -this.truckVx * 0.25 + (Math.random() - 0.5) * 2.2,
        1.4 + Math.random() * 1.8,
        -this.truckVz * 0.25 + (Math.random() - 0.5) * 2.2,
        0.55,
        false
      );
    }

    // 4. Update 3D Truck Visual Pose & Suspension
    this.truckRig.root.position.set(this.truckX, 0, this.truckZ);
    this.truckRig.root.rotation.y = this.truckHeading;

    const targetSteer = steerInput * 0.42;
    this.steerAngle += (targetSteer - this.steerAngle) * (1 - Math.exp(-14 * dt));
    for (const p of this.truckRig.frontSteerPivots) {
      p.rotation.y = this.steerAngle;
    }

    this.wheelSpin += nextFwd * dt * 2.2;
    for (const w of this.truckRig.wheels) {
      w.rotation.x = this.wheelSpin;
    }

    const targetRoll = THREE.MathUtils.clamp(-latSpeed * 0.022 - steerInput * 0.04, -0.14, 0.14);
    const targetPitch = THREE.MathUtils.clamp(-throttle * 0.035 + (this.boostTimer > 0 ? -0.04 : 0), -0.09, 0.09);
    this.rollAngle += (targetRoll - this.rollAngle) * (1 - Math.exp(-10 * dt));
    this.pitchAngle += (targetPitch - this.pitchAngle) * (1 - Math.exp(-10 * dt));
    this.truckRig.chassisGroup.rotation.z = this.rollAngle;
    this.truckRig.chassisGroup.rotation.x = this.pitchAngle;
    this.truckRig.brakeMat.emissiveIntensity = throttle < -0.1 ? 2.6 : 0.8;

    // 5. Update Camera (Exponential Damping + Velocity Lead + Boost Zoom + Shake)
    const targetFrustum = this.boostTimer > 0 ? 29.5 : this.isDrifting ? 28.0 : 26.8;
    if (Math.abs(targetFrustum - this.frustumSize) > 0.02) {
      this.frustumSize += (targetFrustum - this.frustumSize) * (1 - Math.exp(-5 * dt));
      this.updateFrustum(this.container.clientWidth, Math.max(1, this.container.clientHeight));
    }

    const leadX = this.truckX + this.truckVx * 0.22;
    const leadZ = this.truckZ + this.truckVz * 0.22;
    const camDamp = 1 - Math.exp(-7.2 * dt);
    this.camFocusX += (leadX - this.camFocusX) * camDamp;
    this.camFocusZ += (leadZ - this.camFocusZ) * camDamp;

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.1);
    this.updateCameraTransform(this.camFocusX, this.camFocusZ, dt, 0.785);

    // Move shadow-casting key light centered around truck for razor-sharp shadows
    this.keyLight.position.set(this.camFocusX + 28, 36, this.camFocusZ + 18);
    this.keyLight.target.position.set(this.camFocusX, 0, this.camFocusZ);

    // 6. Update Procedural Audio
    const speedNorm = Math.min(1, speedMag / 20);
    this.sound.updateLoop(true, speedNorm, totalClearedThisFrame, this.isDrifting, this.boostTimer > 0);

    // 7. Throttled HUD updates (~15Hz so React never stalls)
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.065) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updateCameraTransform(focusX: number, focusZ: number, _dt: number, azimuth: number): void {
    const dist = 48;
    const elev = 31;
    const sx = (Math.random() - 0.5) * this.shakeIntensity;
    const sy = (Math.random() - 0.5) * this.shakeIntensity;
    this.camera.position.set(
      focusX + Math.sin(azimuth) * dist + sx,
      elev + sy,
      focusZ + Math.cos(azimuth) * dist
    );
    this.camera.lookAt(focusX, 0.8, focusZ);
  }

  private updateSprayParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.MAX_SPRAY; i++) {
      const p = this.sprayParticles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life += dt;
      if (p.life >= p.maxLife || p.y < 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.sprayInstanced.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 14.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += dt * 6;
      p.ry += dt * 5;

      const t = 1 - p.life / p.maxLife;
      const s = p.size * t;
      _vec3A.set(p.x, p.y, p.z);
      _euler.set(p.rx, p.ry, 0);
      _quat.setFromEuler(_euler);
      _scaleVec.setScalar(s);
      _mat4.compose(_vec3A, _quat, _scaleVec);
      this.sprayInstanced.setMatrixAt(i, _mat4);
    }
    if (anyChanged) {
      this.sprayInstanced.instanceMatrix.needsUpdate = true;
    }
  }

  private updateChimneySmoke(dt: number): void {
    this.smokeSpawnTimer += dt;
    if (this.smokeSpawnTimer >= 0.34) {
      this.smokeSpawnTimer = 0;
      // Pick 2 cabins per tick to emit gentle chimney puffs
      for (let i = 0; i < 2; i++) {
        const c = CABIN_PLACEMENTS[Math.floor(Math.random() * CABIN_PLACEMENTS.length)];
        const cos = Math.cos(c.rotationY);
        const sin = Math.sin(c.rotationY);
        const lx = 1.55 * c.scale;
        const lz = -0.85 * c.scale;
        const wx = c.x + lx * cos + lz * sin;
        const wz = c.z - lx * sin + lz * cos;
        this.spawnSmokePuff(wx, 5.8 * c.scale, wz);
      }
    }

    let changed = false;
    for (let i = 0; i < this.MAX_SMOKE; i++) {
      const p = this.smokeParticles[i];
      if (!p.active) continue;
      changed = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.smokeInstanced.setMatrixAt(i, _mat4);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const prog = p.life / p.maxLife;
      const s = p.size * (0.55 + prog * 1.1) * (1 - prog * 0.6);
      _vec3A.set(p.x, p.y, p.z);
      _euler.set(p.rx + prog, p.ry + prog, 0);
      _quat.setFromEuler(_euler);
      _scaleVec.setScalar(s);
      _mat4.compose(_vec3A, _quat, _scaleVec);
      this.smokeInstanced.setMatrixAt(i, _mat4);
    }
    if (changed) {
      this.smokeInstanced.instanceMatrix.needsUpdate = true;
    }
  }

  private updateAmbientSnow(dt: number, elapsed: number): void {
    const fallSpeed = 3.2 + this.stormConfig.day * 0.4;
    const wind = 1.1 + this.stormConfig.day * 0.25;
    for (let i = 0; i < this.AMBIENT_FLAKES; i++) {
      const o = i * 3;
      this.ambientSnowPositions[o] += (wind + Math.sin(elapsed + i) * 0.45) * dt;
      this.ambientSnowPositions[o + 1] -= fallSpeed * dt;
      this.ambientSnowPositions[o + 2] += Math.cos(elapsed * 0.8 + i) * 0.35 * dt;

      if (this.ambientSnowPositions[o + 1] < 0) {
        this.ambientSnowPositions[o + 1] = 32;
        this.ambientSnowPositions[o] = this.camFocusX + (Math.random() - 0.5) * 95;
        this.ambientSnowPositions[o + 2] = this.camFocusZ + (Math.random() - 0.5) * 95;
      }
    }
    this.ambientSnowPoints.geometry.attributes.position.needsUpdate = true;
  }

  private getClearedPercent(): number {
    if (this.totalRoadCells === 0) return 0;
    return Math.min(100, Math.round((this.clearedRoadCells / this.totalRoadCells) * 100));
  }

  private triggerPopup(text: string): void {
    this.popupText = text;
    this.popupTimer = 1.65;
    this.popupId++;
  }

  private finishShift(): void {
    this.phase = 'shiftEnd';
    this.heldKeys.clear();
    this.sound.updateLoop(false, 0, 0, false, false);

    // Bank any remaining drift points
    if (this.isDrifting && this.pendingComboScore > 0) {
      this.score += this.pendingComboScore;
      this.shiftCoins += Math.round(this.pendingComboScore * 0.12);
    }

    const clearedPercent = this.getClearedPercent();
    const passed = clearedPercent >= this.stormConfig.targetPercent;
    const perfectClear = clearedPercent >= 96;
    const baseCoins = this.shiftCoins;
    const bonusCoins = (passed ? this.stormConfig.completionBonus : 0) + (perfectClear ? 100 : 0);

    this.sound.playShiftEnd(passed);

    this.callbacks.onShiftComplete({
      day: this.stormConfig.day,
      stormName: this.stormConfig.stormName,
      clearedPercent,
      targetPercent: this.stormConfig.targetPercent,
      passed,
      perfectClear,
      score: this.score,
      bestCombo: this.bestComboReached,
      moundsCleared: this.moundsCleared,
      totalMounds: this.driftMounds.length,
      baseCoins,
      bonusCoins,
      totalCoinsEarned: baseCoins + bonusCoins,
    });
  }

  private emitHud(): void {
    const speedKmh = Math.round(Math.hypot(this.truckVx, this.truckVz) * 3.6);
    this.callbacks.onHudUpdate({
      clearedPercent: this.getClearedPercent(),
      targetPercent: this.stormConfig.targetPercent,
      timeRemaining: Math.ceil(this.timeRemaining),
      score: this.score,
      shiftCoins: this.shiftCoins,
      speedKmh,
      isDrifting: this.isDrifting,
      comboMultiplier: this.comboMultiplier,
      pendingComboScore: this.pendingComboScore,
      turboCharge: this.turboCharge,
      isBoosting: this.boostTimer > 0,
      moundsCleared: this.moundsCleared,
      totalMounds: this.driftMounds.length,
      targetReached: this.targetReached,
      popupText: this.popupText,
      popupId: this.popupId,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.resizeObserver?.disconnect();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });

    this.snowDataTexture.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
