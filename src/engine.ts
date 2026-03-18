import * as THREE from 'three';

export interface OreData {
  id: string;
  name: string;
  color: string;
  glowColor: string;
  rarity: number;
  minY: number;
  maxY: number;
  veinSize: number;
  count: number;
  visible: boolean;
  icon: string;
}

export interface WorldStats {
  totalBlocks: number;
  totalOres: number;
  chunks: number;
  fps: number;
  drawCalls: number;
}

const ORE_DEFS: Omit<OreData, 'count' | 'visible'>[] = [
  { id: 'diamond', name: 'Diamond', color: '#00e5ff', glowColor: '#00e5ff', rarity: 0.004, minY: 0, maxY: 16, veinSize: 4, icon: '💎' },
  { id: 'emerald', name: 'Emerald', color: '#00e676', glowColor: '#00e676', rarity: 0.002, minY: 0, maxY: 32, veinSize: 1, icon: '💚' },
  { id: 'ancient_debris', name: 'Ancient Debris', color: '#8d4e27', glowColor: '#ff6d00', rarity: 0.001, minY: 8, maxY: 22, veinSize: 2, icon: '🟫' },
  { id: 'gold', name: 'Gold', color: '#ffd740', glowColor: '#ffd740', rarity: 0.008, minY: 0, maxY: 32, veinSize: 5, icon: '🥇' },
  { id: 'redstone', name: 'Redstone', color: '#ff1744', glowColor: '#ff1744', rarity: 0.012, minY: 0, maxY: 16, veinSize: 6, icon: '🔴' },
  { id: 'lapis', name: 'Lapis Lazuli', color: '#2979ff', glowColor: '#448aff', rarity: 0.007, minY: 0, maxY: 30, veinSize: 5, icon: '🔵' },
  { id: 'iron', name: 'Iron', color: '#d7a986', glowColor: '#ffab91', rarity: 0.02, minY: 0, maxY: 64, veinSize: 6, icon: '⛏️' },
  { id: 'copper', name: 'Copper', color: '#e07940', glowColor: '#ff8a65', rarity: 0.015, minY: 0, maxY: 48, veinSize: 7, icon: '🟤' },
  { id: 'coal', name: 'Coal', color: '#424242', glowColor: '#757575', rarity: 0.025, minY: 0, maxY: 80, veinSize: 8, icon: '⬛' },
  { id: 'lava', name: 'Lava', color: '#ff3d00', glowColor: '#ff6e40', rarity: 0.006, minY: 0, maxY: 12, veinSize: 10, icon: '🌋' },
  { id: 'obsidian', name: 'Obsidian', color: '#1a0033', glowColor: '#7c4dff', rarity: 0.005, minY: 0, maxY: 14, veinSize: 4, icon: '🟣' },
  { id: 'amethyst', name: 'Amethyst', color: '#aa00ff', glowColor: '#e040fb', rarity: 0.003, minY: 0, maxY: 40, veinSize: 6, icon: '🔮' },
];

interface Block {
  x: number;
  y: number;
  z: number;
  type: string;
}

function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function noise3D(x: number, y: number, z: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 45.164) * 43758.5453;
  return n - Math.floor(n);
}

export class XRayEngine {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private container: HTMLElement;
  private blocks: Block[] = [];
  private stoneMeshes: THREE.InstancedMesh[] = [];
  private oreMeshes: Map<string, THREE.InstancedMesh> = new Map();
  private oreGlows: Map<string, THREE.InstancedMesh> = new Map();
  private xrayActive = false;
  private targetRotationX = 0;
  private targetRotationY = 0;
  private currentRotationX = 0;
  private currentRotationY = 0;
  private targetZoom = 60;
  private currentZoom = 60;
  private isDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private animationId = 0;
  private clock = new THREE.Clock();
  private oreData: OreData[] = [];
  private worldSize = 32;
  private worldHeight = 48;
  private seed = Date.now();
  private pivot: THREE.Group;
  private ambientLight: THREE.AmbientLight;
  private frameCount = 0;
  private lastFpsTime = 0;
  private currentFps = 60;
  private onStatsUpdate: ((stats: WorldStats) => void) | null = null;
  private onOreUpdate: ((ores: OreData[]) => void) | null = null;
  private transitionProgress = 0;
  private transitionTarget = 0;
  private gridHelper: THREE.GridHelper | null = null;
  private borderBox: THREE.LineSegments | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0a12);
    this.scene.fog = new THREE.FogExp2(0x0a0a12, 0.008);

    this.camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.1, 500);
    this.camera.position.set(0, 30, 80);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    container.appendChild(this.renderer.domElement);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);

    this.ambientLight = new THREE.AmbientLight(0x1a1a2e, 0.4);
    this.scene.add(this.ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(50, 80, 50);
    dirLight.castShadow = true;
    this.scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0x4466ff, 0.3);
    fillLight.position.set(-30, 40, -30);
    this.scene.add(fillLight);

    this.oreData = ORE_DEFS.map(d => ({ ...d, count: 0, visible: true }));

    this.setupEvents();
    this.generateWorld();
    this.animate();
  }

  private setupEvents() {
    const el = this.renderer.domElement;

    el.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    });

    el.addEventListener('mousemove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.targetRotationY += dx * 0.005;
      this.targetRotationX += dy * 0.005;
      this.targetRotationX = Math.max(-Math.PI / 2.5, Math.min(Math.PI / 2.5, this.targetRotationX));
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    });

    el.addEventListener('mouseup', () => { this.isDragging = false; });
    el.addEventListener('mouseleave', () => { this.isDragging = false; });

    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.targetZoom += e.deltaY * 0.05;
      this.targetZoom = Math.max(25, Math.min(120, this.targetZoom));
    }, { passive: false });

    el.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        this.isDragging = true;
        this.lastMouseX = e.touches[0].clientX;
        this.lastMouseY = e.touches[0].clientY;
      }
    });

    el.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (!this.isDragging || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - this.lastMouseX;
      const dy = e.touches[0].clientY - this.lastMouseY;
      this.targetRotationY += dx * 0.005;
      this.targetRotationX += dy * 0.005;
      this.targetRotationX = Math.max(-Math.PI / 2.5, Math.min(Math.PI / 2.5, this.targetRotationX));
      this.lastMouseX = e.touches[0].clientX;
      this.lastMouseY = e.touches[0].clientY;
    }, { passive: false });

    el.addEventListener('touchend', () => { this.isDragging = false; });

    window.addEventListener('resize', () => {
      this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    });
  }

  generateWorld(newSeed?: number) {
    if (newSeed !== undefined) this.seed = newSeed;
    else this.seed = Date.now();

    while (this.pivot.children.length > 0) {
      const child = this.pivot.children[0];
      this.pivot.remove(child);
      if ((child as any).geometry) (child as any).geometry.dispose();
      if ((child as any).material) {
        const mat = (child as any).material;
        if (Array.isArray(mat)) mat.forEach((m: any) => m.dispose());
        else mat.dispose();
      }
    }

    this.stoneMeshes = [];
    this.oreMeshes.clear();
    this.oreGlows.clear();
    this.blocks = [];
    this.oreData.forEach(o => o.count = 0);

    const rand = seededRandom(this.seed);
    const sz = this.worldSize;
    const ht = this.worldHeight;
    const halfSz = sz / 2;
    const halfHt = ht / 2;

    const grid: string[][][] = [];
    for (let x = 0; x < sz; x++) {
      grid[x] = [];
      for (let y = 0; y < ht; y++) {
        grid[x][y] = [];
        for (let z = 0; z < sz; z++) {
          grid[x][y][z] = 'air';
        }
      }
    }

    for (let x = 0; x < sz; x++) {
      for (let y = 0; y < ht; y++) {
        for (let z = 0; z < sz; z++) {
          const surfaceHeight = ht - 4 + Math.floor(noise3D(x * 0.1, 0, z * 0.1) * 6);
          if (y <= surfaceHeight) {
            grid[x][y][z] = 'stone';
          }
        }
      }
    }

    for (let c = 0; c < 15; c++) {
      let cx = Math.floor(rand() * sz);
      let cy = Math.floor(rand() * (ht * 0.6));
      let cz = Math.floor(rand() * sz);
      const caveLen = 20 + Math.floor(rand() * 40);
      for (let i = 0; i < caveLen; i++) {
        const radius = 1 + Math.floor(rand() * 3);
        for (let dx = -radius; dx <= radius; dx++) {
          for (let dy = -radius; dy <= radius; dy++) {
            for (let dz = -radius; dz <= radius; dz++) {
              if (dx * dx + dy * dy + dz * dz <= radius * radius) {
                const nx = cx + dx;
                const ny = cy + dy;
                const nz = cz + dz;
                if (nx >= 0 && nx < sz && ny >= 0 && ny < ht && nz >= 0 && nz < sz) {
                  grid[nx][ny][nz] = 'air';
                }
              }
            }
          }
        }
        cx += Math.floor(rand() * 3) - 1;
        cy += Math.floor(rand() * 3) - 1;
        cz += Math.floor(rand() * 3) - 1;
        cx = Math.max(1, Math.min(sz - 2, cx));
        cy = Math.max(1, Math.min(ht - 2, cy));
        cz = Math.max(1, Math.min(sz - 2, cz));
      }
    }

    for (const oreDef of this.oreData) {
      const numVeins = Math.floor(sz * sz * oreDef.rarity * 8);
      for (let v = 0; v < numVeins; v++) {
        const vx = Math.floor(rand() * sz);
        const vy = oreDef.minY + Math.floor(rand() * (Math.min(oreDef.maxY, ht) - oreDef.minY));
        const vz = Math.floor(rand() * sz);
        const veinBlocks = oreDef.veinSize;
        let bx = vx, by = vy, bz = vz;
        for (let b = 0; b < veinBlocks; b++) {
          if (bx >= 0 && bx < sz && by >= 0 && by < ht && bz >= 0 && bz < sz) {
            if (grid[bx][by][bz] === 'stone') {
              grid[bx][by][bz] = oreDef.id;
              oreDef.count++;
            }
          }
          bx += Math.floor(rand() * 3) - 1;
          by += Math.floor(rand() * 3) - 1;
          bz += Math.floor(rand() * 3) - 1;
        }
      }
    }

    const stonePositions: THREE.Matrix4[] = [];
    const orePositions: Map<string, THREE.Matrix4[]> = new Map();
    this.oreData.forEach(o => orePositions.set(o.id, []));

    const dummy = new THREE.Object3D();

    for (let x = 0; x < sz; x++) {
      for (let y = 0; y < ht; y++) {
        for (let z = 0; z < sz; z++) {
          const type = grid[x][y][z];
          if (type === 'air') continue;

          let exposed = false;
          const dirs = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
          for (const [ddx, ddy, ddz] of dirs) {
            const nx = x + ddx, ny = y + ddy, nz = z + ddz;
            if (nx < 0 || nx >= sz || ny < 0 || ny >= ht || nz < 0 || nz >= sz || grid[nx][ny][nz] === 'air') {
              exposed = true;
              break;
            }
          }

          if (!exposed && type === 'stone') continue;

          dummy.position.set(x - halfSz, y - halfHt, z - halfSz);
          dummy.updateMatrix();
          const mat = dummy.matrix.clone();

          if (type === 'stone') {
            stonePositions.push(mat);
          } else {
            const arr = orePositions.get(type);
            if (arr) arr.push(mat);
          }

          this.blocks.push({ x, y, z, type });
        }
      }
    }

    const blockGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95);

    if (stonePositions.length > 0) {
      const stoneMat = new THREE.MeshStandardMaterial({
        color: 0x6b6b6b,
        roughness: 0.85,
        metalness: 0.05,
        flatShading: true,
      });
      const stoneMesh = new THREE.InstancedMesh(blockGeo, stoneMat, stonePositions.length);
      stonePositions.forEach((m, i) => stoneMesh.setMatrixAt(i, m));
      stoneMesh.instanceMatrix.needsUpdate = true;
      stoneMesh.castShadow = true;
      stoneMesh.receiveShadow = true;
      this.pivot.add(stoneMesh);
      this.stoneMeshes.push(stoneMesh);
    }

    for (const oreDef of this.oreData) {
      const positions = orePositions.get(oreDef.id) || [];
      if (positions.length === 0) continue;

      const isLava = oreDef.id === 'lava';

      const oreMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(oreDef.color),
        roughness: isLava ? 0.3 : 0.4,
        metalness: isLava ? 0.0 : 0.6,
        emissive: new THREE.Color(oreDef.glowColor),
        emissiveIntensity: isLava ? 2.0 : 0.3,
        flatShading: true,
      });

      const oreMesh = new THREE.InstancedMesh(blockGeo, oreMat, positions.length);
      positions.forEach((m, i) => oreMesh.setMatrixAt(i, m));
      oreMesh.instanceMatrix.needsUpdate = true;
      this.pivot.add(oreMesh);
      this.oreMeshes.set(oreDef.id, oreMesh);

      const glowGeo = new THREE.BoxGeometry(1.3, 1.3, 1.3);
      const glowMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(oreDef.glowColor),
        transparent: true,
        opacity: 0,
        side: THREE.BackSide,
      });
      const glowMesh = new THREE.InstancedMesh(glowGeo, glowMat, positions.length);
      positions.forEach((m, i) => glowMesh.setMatrixAt(i, m));
      glowMesh.instanceMatrix.needsUpdate = true;
      this.pivot.add(glowMesh);
      this.oreGlows.set(oreDef.id, glowMesh);
    }

    const gridHelp = new THREE.GridHelper(sz, sz, 0x00ff88, 0x00ff88);
    (gridHelp.material as THREE.Material).opacity = 0;
    (gridHelp.material as THREE.Material).transparent = true;
    gridHelp.position.y = -halfHt - 0.5;
    this.pivot.add(gridHelp);
    this.gridHelper = gridHelp;

    const borderGeo = new THREE.BoxGeometry(sz, ht, sz);
    const edges = new THREE.EdgesGeometry(borderGeo);
    const borderMat = new THREE.LineBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0 });
    const border = new THREE.LineSegments(edges, borderMat);
    this.pivot.add(border);
    this.borderBox = border;

    if (this.onOreUpdate) this.onOreUpdate([...this.oreData]);
  }

  setXRay(active: boolean) {
    this.xrayActive = active;
    this.transitionTarget = active ? 1 : 0;
  }

  toggleOreVisibility(oreId: string) {
    const ore = this.oreData.find(o => o.id === oreId);
    if (!ore) return;
    ore.visible = !ore.visible;
    const mesh = this.oreMeshes.get(oreId);
    const glow = this.oreGlows.get(oreId);
    if (mesh) mesh.visible = ore.visible;
    if (glow) glow.visible = ore.visible;
    if (this.onOreUpdate) this.onOreUpdate([...this.oreData]);
  }

  setOnStatsUpdate(cb: (stats: WorldStats) => void) {
    this.onStatsUpdate = cb;
  }

  setOnOreUpdate(cb: (ores: OreData[]) => void) {
    this.onOreUpdate = cb;
  }

  getOreData(): OreData[] {
    return [...this.oreData];
  }

  isXRayActive(): boolean {
    return this.xrayActive;
  }

  private animate() {
    this.animationId = requestAnimationFrame(() => this.animate());

    this.clock.getDelta();
    const time = this.clock.getElapsedTime();

    this.frameCount++;
    if (time - this.lastFpsTime >= 1) {
      this.currentFps = Math.round(this.frameCount / (time - this.lastFpsTime));
      this.frameCount = 0;
      this.lastFpsTime = time;
    }

    const lerpSpeed = 0.08;
    this.currentRotationX += (this.targetRotationX - this.currentRotationX) * lerpSpeed;
    this.currentRotationY += (this.targetRotationY - this.currentRotationY) * lerpSpeed;
    this.currentZoom += (this.targetZoom - this.currentZoom) * lerpSpeed;

    this.camera.position.set(
      Math.sin(this.currentRotationY) * this.currentZoom,
      Math.sin(this.currentRotationX) * this.currentZoom * 0.5 + 15,
      Math.cos(this.currentRotationY) * this.currentZoom
    );
    this.camera.lookAt(0, 0, 0);

    this.transitionProgress += (this.transitionTarget - this.transitionProgress) * 0.06;

    for (const mesh of this.stoneMeshes) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.opacity = 1 - this.transitionProgress * 0.92;
      mat.transparent = this.transitionProgress > 0.01;
      mat.wireframe = this.transitionProgress > 0.5;
      mat.color.setHex(this.transitionProgress > 0.5 ? 0x1a1a2e : 0x6b6b6b);
    }

    for (const oreDef of this.oreData) {
      const mesh = this.oreMeshes.get(oreDef.id);
      const glow = this.oreGlows.get(oreDef.id);
      if (!mesh || !glow) continue;

      const mat = mesh.material as THREE.MeshStandardMaterial;
      const glowMat = glow.material as THREE.MeshBasicMaterial;

      if (oreDef.id === 'lava') {
        mat.emissiveIntensity = 1.5 + Math.sin(time * 3) * 0.8;
        const r = 0.9 + Math.sin(time * 2) * 0.1;
        const g = 0.2 + Math.sin(time * 3) * 0.1;
        mat.emissive.setRGB(r, g, 0);
      }

      if (this.transitionProgress > 0.1) {
        mat.emissiveIntensity = 0.3 + this.transitionProgress * 2.5 + Math.sin(time * 2 + oreDef.rarity * 100) * 0.3;
        glowMat.opacity = this.transitionProgress * 0.25 * (0.8 + Math.sin(time * 2.5) * 0.2);
      } else {
        if (oreDef.id !== 'lava') mat.emissiveIntensity = 0.3;
        glowMat.opacity = 0;
      }
    }

    if (this.gridHelper) {
      (this.gridHelper.material as THREE.Material).opacity = this.transitionProgress * 0.15;
    }
    if (this.borderBox) {
      (this.borderBox.material as THREE.LineBasicMaterial).opacity = this.transitionProgress * 0.3;
    }

    this.ambientLight.intensity = 0.4 + this.transitionProgress * 0.3;

    if (this.scene.fog) {
      (this.scene.fog as THREE.FogExp2).density = 0.008 - this.transitionProgress * 0.006;
    }

    if (this.transitionProgress > 0.5) {
      this.scene.background = new THREE.Color().lerpColors(
        new THREE.Color(0x0a0a12),
        new THREE.Color(0x050510),
        (this.transitionProgress - 0.5) * 2
      );
    } else {
      this.scene.background = new THREE.Color(0x0a0a12);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.onStatsUpdate) {
      this.onStatsUpdate({
        totalBlocks: this.blocks.length,
        totalOres: this.oreData.reduce((s, o) => s + o.count, 0),
        chunks: Math.ceil((this.worldSize * this.worldSize) / 256),
        fps: this.currentFps,
        drawCalls: this.renderer.info.render.calls,
      });
    }
  }

  dispose() {
    cancelAnimationFrame(this.animationId);
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
