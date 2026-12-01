import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getCharacterById } from '../data/characters';
import { BOARD_TILES, getTileBoardPosition } from '../data/tiles';
import { GameState } from '../types/game';
import {
  createCenterMonument,
  createCharacterToken,
  createDiceMaterials,
  createIndonesianBuilding,
  createTileSurfaceTexture,
} from './proceduralModels';

export type CameraPresetMode = 'cinematic' | 'overview';

interface BoardScene3DProps {
  gameState: GameState;
  isDark: boolean;
  cameraMode: CameraPresetMode;
  onSelectTile: (tileId: number) => void;
  onManualOrbitStart?: () => void;
}

// Pre-allocated vectors to ensure ZERO GC inside the render loop
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getDiceRotationForFace(val: number): THREE.Euler {
  // BoxGeometry material order: +X(1), -X(6), +Y(2), -Y(5), +Z(3), -Z(4)
  // Rotate so desired face points straight UP (+Y)
  switch (val) {
    case 1:
      return new THREE.Euler(0, 0, Math.PI / 2);
    case 6:
      return new THREE.Euler(0, 0, -Math.PI / 2);
    case 2:
      return new THREE.Euler(0, 0, 0);
    case 5:
      return new THREE.Euler(Math.PI, 0, 0);
    case 3:
      return new THREE.Euler(-Math.PI / 2, 0, 0);
    case 4:
    default:
      return new THREE.Euler(Math.PI / 2, 0, 0);
  }
}

export const BoardScene3D: React.FC<BoardScene3DProps> = ({
  gameState,
  isDark,
  cameraMode,
  onSelectTile,
  onManualOrbitStart,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  // Refs holding live React state so WebGL mounts ONCE and never resets
  const stateRef = useRef<GameState>(gameState);
  const isDarkRef = useRef<boolean>(isDark);
  const cameraModeRef = useRef<CameraPresetMode>(cameraMode);
  const userOverrideCameraRef = useRef<boolean>(false);
  const onSelectTileRef = useRef(onSelectTile);
  const onManualOrbitRef = useRef(onManualOrbitStart);

  useEffect(() => {
    stateRef.current = gameState;
    // Saat giliran baru / lempar dadu / pindah petak, aktifkan kembali kamera sinematik jika mode cinematic
    if (
      cameraModeRef.current === 'cinematic' &&
      (gameState.phase === 'rolling' ||
        gameState.phase === 'moving' ||
        gameState.phase === 'tile_action' ||
        gameState.phase === 'event_modal')
    ) {
      userOverrideCameraRef.current = false;
    }
  }, [gameState]);

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    cameraModeRef.current = cameraMode;
    userOverrideCameraRef.current = false;
  }, [cameraMode]);

  useEffect(() => {
    onSelectTileRef.current = onSelectTile;
    onManualOrbitRef.current = onManualOrbitStart;
  }, [onSelectTile, onManualOrbitStart]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const handleContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Scene & Environment
    const scene = new THREE.Scene();
    const daySky = new THREE.Color('#D8ECFA');
    const nightSky = new THREE.Color('#0C1322');
    scene.background = (isDarkRef.current ? nightSky : daySky).clone();
    scene.fog = new THREE.FogExp2(scene.background.getHex(), 0.0115);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Camera & OrbitControls
    const camera = new THREE.PerspectiveCamera(
      44,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      180
    );
    camera.position.set(17, 19, 21);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.25;
    controls.minPolarAngle = 0.25;
    controls.minDistance = 7;
    controls.maxDistance = 42;
    controls.target.set(0, 0.5, 0);

    controls.addEventListener('start', () => {
      userOverrideCameraRef.current = true;
      onManualOrbitRef.current?.();
    });

    // 3-Point Warm/Cool Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#B8E1FF', '#4D6B4A', 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF1D6', 1.65);
    keyLight.position.set(16, 28, 14);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -20;
    keyLight.shadow.camera.right = 20;
    keyLight.shadow.camera.top = 20;
    keyLight.shadow.camera.bottom = -20;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#60A5FA', 0.55);
    rimLight.position.set(-18, 12, -16);
    scene.add(rimLight);

    // --- OUTDOOR NATURAL PERIMETER (Tropical Parkland & Urban Ground) ---
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(68, 68, 0.6, 36),
      new THREE.MeshStandardMaterial({ color: '#74A968', roughness: 0.92, metalness: 0 })
    );
    ground.position.y = -0.45;
    ground.receiveShadow = true;
    scene.add(ground);

    // Board Platform Base
    const boardBase = new THREE.Mesh(
      new THREE.BoxGeometry(23.2, 0.45, 23.2),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.72, metalness: 0.12 })
    );
    boardBase.position.y = -0.18;
    boardBase.receiveShadow = true;
    scene.add(boardBase);

    // Inner Courtyard Pavement
    const innerCourt = new THREE.Mesh(
      new THREE.BoxGeometry(17.5, 0.14, 17.5),
      new THREE.MeshStandardMaterial({ color: '#E6EAEF', roughness: 0.82 })
    );
    innerCourt.position.y = 0.02;
    innerCourt.receiveShadow = true;
    scene.add(innerCourt);

    // Center Satire Monument
    const { group: monument, spinRing } = createCenterMonument();
    monument.position.set(0, 0.08, 0);
    scene.add(monument);

    // --- INSTANCED TROPICAL TREES AROUND PERIMETER (> 40 trees, single draw call!) ---
    const treeCount = 48;
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.14, 0.2, 1.3, 6),
      new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.9 }),
      treeCount
    );
    const canopyInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.75, 0),
      new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.78 }),
      treeCount
    );
    const dummy = new THREE.Object3D();
    const tintColor = new THREE.Color();
    for (let i = 0; i < treeCount; i++) {
      const angle = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.06;
      const radius = 15.8 + (i % 5) * 2.2;
      const tx = Math.cos(angle) * radius;
      const tz = Math.sin(angle) * radius;
      const s = 0.85 + (i % 4) * 0.14;
      dummy.position.set(tx, 0.45 * s, tz);
      dummy.scale.set(s, s, s);
      dummy.rotation.y = angle;
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 1.35 * s, tz);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(i, dummy.matrix);
      tintColor.setHSL(0.32 + ((i % 5) - 2) * 0.015, 0.58, 0.38 + (i % 3) * 0.05);
      canopyInst.setColorAt(i, tintColor);
    }
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    scene.add(trunkInst, canopyInst);

    // --- 36 BOARD TILES + COMPOSITE BUILDINGS + OWNERSHIP FLAGS + RAYCAST PROXIES ---
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const windowMaterials: THREE.MeshStandardMaterial[] = [];
    const tileMaterialsTop: THREE.MeshStandardMaterial[] = [];
    const tileProxyMeshes: THREE.Mesh[] = [];
    const ownerFlagGroups = new Map<
      number,
      { group: THREE.Group; flagMesh: THREE.Mesh; levelBars: THREE.Mesh[]; building: THREE.Group }
    >();

    const tileSideMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.75 });
    const tileGeo = new THREE.BoxGeometry(2.1, 0.24, 2.1);
    const proxyGeo = new THREE.BoxGeometry(2.1, 0.9, 2.1);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

    BOARD_TILES.forEach((tile) => {
      const pos = getTileBoardPosition(tile.id);
      const topTex = createTileSurfaceTexture(tile, maxAniso, isDarkRef.current);
      const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.62, metalness: 0.04 });
      tileMaterialsTop.push(topMat);

      const tileMesh = new THREE.Mesh(tileGeo, [
        tileSideMat,
        tileSideMat,
        topMat,
        tileSideMat,
        tileSideMat,
        tileSideMat,
      ]);
      tileMesh.position.set(pos.x, 0.12, pos.z);
      tileMesh.rotation.y = pos.rotationY;
      tileMesh.receiveShadow = true;
      scene.add(tileMesh);

      // Composite 3D Cartoon Building positioned neatly at outer half of the tile
      const building = createIndonesianBuilding(tile.buildingType, tile.color, windowMaterials);
      building.scale.setScalar(0.76);
      building.position.set(pos.x, 0.24, pos.z);
      building.rotation.y = pos.rotationY;
      // Geser sedikit ke sisi luar petak agar ruang tengah petak lega untuk bidak pemain
      const offsetOut = 0.22;
      if (pos.side === 'bottom') building.position.z += offsetOut;
      else if (pos.side === 'top') building.position.z -= offsetOut;
      else if (pos.side === 'left') building.position.x -= offsetOut;
      else if (pos.side === 'right') building.position.x += offsetOut;
      scene.add(building);

      // Owner Flag & Level Indicators
      const flagGroup = new THREE.Group();
      flagGroup.position.set(pos.x, 0.25, pos.z);
      flagGroup.rotation.y = pos.rotationY;
      flagGroup.visible = false;

      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 1.35, 6),
        new THREE.MeshStandardMaterial({ color: '#F8FAFC', metalness: 0.6, roughness: 0.3 })
      );
      pole.position.set(-0.78, 0.68, -0.68);
      flagGroup.add(pole);

      const flagMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.26, 0.04),
        new THREE.MeshStandardMaterial({ color: '#D93829', roughness: 0.4 })
      );
      flagMesh.position.set(-0.55, 1.2, -0.68);
      flagGroup.add(flagMesh);

      const levelBars: THREE.Mesh[] = [];
      for (let lv = 0; lv < 3; lv++) {
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.11, 0),
          new THREE.MeshStandardMaterial({
            color: '#FACC15',
            roughness: 0.2,
            metalness: 0.75,
            emissive: '#CA8A04',
            emissiveIntensity: 0.25,
          })
        );
        star.position.set(-0.35 + lv * 0.35, 1.48, 0);
        star.visible = false;
        flagGroup.add(star);
        levelBars.push(star);
      }
      scene.add(flagGroup);
      ownerFlagGroups.set(tile.id, { group: flagGroup, flagMesh, levelBars, building });

      // Invisible Raycast Proxy on Layer 1
      const proxy = new THREE.Mesh(proxyGeo, proxyMat);
      proxy.position.set(pos.x, 0.5, pos.z);
      proxy.layers.set(1);
      proxy.userData = { tileId: tile.id };
      scene.add(proxy);
      tileProxyMeshes.push(proxy);
    });

    // --- 2 ANIMATED 3D DICE IN CENTER ARENA ---
    const diceMats = createDiceMaterials(maxAniso);
    const diceGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
    const dice1 = new THREE.Mesh(diceGeo, diceMats);
    const dice2 = new THREE.Mesh(diceGeo, diceMats);
    dice1.castShadow = true;
    dice2.castShadow = true;
    dice1.position.set(-1.3, 0.62, 4.6);
    dice2.position.set(1.3, 0.62, 4.6);
    scene.add(dice1, dice2);

    // --- 4 PLAYER 3D CARTOON TOKENS ---
    const tokenMap = new Map<
      string,
      {
        group: THREE.Group;
        currentTile: number;
        visualPos: THREE.Vector3;
        hopQueue: number[];
        hopProgress: number;
        hopStart: THREE.Vector3;
        hopEnd: THREE.Vector3;
        whiteFlag: THREE.Mesh;
      }
    >();

    const rebuildTokensIfNeeded = () => {
      const players = stateRef.current.players;
      const wantedKey = players.map((p) => `${p.id}_${p.characterId}`).join('|');
      if ((scene.userData.tokensKey as string) === wantedKey) return;
      scene.userData.tokensKey = wantedKey;

      // Clear old tokens
      tokenMap.forEach((t) => scene.remove(t.group));
      tokenMap.clear();

      players.forEach((p, idx) => {
        const charDef = getCharacterById(p.characterId);
        const tokenGroup = createCharacterToken(charDef);
        const whiteFlag = new THREE.Mesh(
          new THREE.BoxGeometry(0.4, 0.25, 0.04),
          new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.5 })
        );
        whiteFlag.position.set(0.28, 1.05, 0);
        whiteFlag.visible = p.isBankrupt;
        tokenGroup.add(whiteFlag);

        const tp = getTileBoardPosition(p.position);
        const ox = (idx % 2 === 0 ? -0.34 : 0.34);
        const oz = (idx < 2 ? -0.34 : 0.34);
        tokenGroup.position.set(tp.x + ox, 0.25, tp.z + oz);
        scene.add(tokenGroup);

        tokenMap.set(p.id, {
          group: tokenGroup,
          currentTile: p.position,
          visualPos: tokenGroup.position.clone(),
          hopQueue: [],
          hopProgress: 1,
          hopStart: tokenGroup.position.clone(),
          hopEnd: tokenGroup.position.clone(),
          whiteFlag,
        });
      });
    };

    rebuildTokensIfNeeded();

    // --- FLOATING PULSE EFFECT (PRICE HIKE / OTT BEACON) ---
    const alertGroup = new THREE.Group();
    const alertArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.7, 1.5, 6),
      new THREE.MeshStandardMaterial({
        color: '#EF4444',
        emissive: '#DC2626',
        emissiveIntensity: 0.65,
        roughness: 0.3,
      })
    );
    alertGroup.add(alertArrow);
    alertGroup.visible = false;
    scene.add(alertGroup);
    let lastPulseId = 0;
    let pulseTimer = 0;
    let shakeIntensity = 0;

    // --- RAYCAST CLICK TO INSPECT TILES ---
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerDownPos = { x: 0, y: 0 };
    const pointerNdc = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos.x = e.clientX;
      pointerDownPos.y = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 8) return; // Abaikan jika drag orbit
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(tileProxyMeshes, false);
      if (hits.length > 0) {
        const tileId = hits[0].object.userData.tileId as number;
        if (typeof tileId === 'number') {
          onSelectTileRef.current(tileId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // --- RESIZE OBSERVER ---
    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // --- ANIMATION LOOP (Zero GC + Software WebGL Fence Pacing) ---
    let disposed = false;
    let frameId = 0;
    const clock = new THREE.Clock();
    let prevDark = isDarkRef.current;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 75);
          }
        };
        frameId = window.setTimeout(poll, 6);
      } else {
        frameId = window.setTimeout(cb, 85);
      }
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();
      const gs = stateRef.current;

      rebuildTokensIfNeeded();

      // 1. Day/Night Theme Lighting Transition
      const darkNow = isDarkRef.current;
      const targetSky = darkNow ? nightSky : daySky;
      (scene.background as THREE.Color).lerp(targetSky, 1 - Math.exp(-4 * delta));
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(scene.background as THREE.Color);
      }
      keyLight.intensity = THREE.MathUtils.damp(keyLight.intensity, darkNow ? 0.72 : 1.65, 4, delta);
      hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, darkNow ? 0.48 : 0.88, 4, delta);
      const targetEmissive = darkNow ? 0.85 : 0.06;
      for (let i = 0; i < windowMaterials.length; i++) {
        windowMaterials[i].emissiveIntensity = THREE.MathUtils.damp(
          windowMaterials[i].emissiveIntensity,
          targetEmissive,
          4,
          delta
        );
      }
      if (darkNow !== prevDark) {
        prevDark = darkNow;
        BOARD_TILES.forEach((tile, idx) => {
          const oldMap = tileMaterialsTop[idx].map;
          tileMaterialsTop[idx].map = createTileSurfaceTexture(tile, maxAniso, darkNow);
          tileMaterialsTop[idx].needsUpdate = true;
          oldMap?.dispose();
        });
      }

      // 2. Monument rotation
      spinRing.rotation.z = elapsed * 0.75;
      spinRing.rotation.y = elapsed * 0.45;

      // 3. Ownership Flags & Building Scale Bounce
      gs.tilesOwnership.forEach((own) => {
        const entry = ownerFlagGroups.get(own.tileId);
        if (!entry) return;
        const owner = own.ownerId ? gs.players.find((pl) => pl.id === own.ownerId) : null;
        if (owner) {
          entry.group.visible = true;
          (entry.flagMesh.material as THREE.MeshStandardMaterial).color.set(owner.color);
          entry.levelBars.forEach((bar, i) => {
            bar.visible = i < own.level;
            bar.rotation.y = elapsed * 1.8 + i;
          });
          const targetScale = 0.76 + own.level * 0.085;
          entry.building.scale.y = THREE.MathUtils.damp(entry.building.scale.y, targetScale, 7, delta);
        } else {
          entry.group.visible = false;
          entry.building.scale.y = THREE.MathUtils.damp(entry.building.scale.y, 0.76, 7, delta);
        }
      });

      // 4. Visual Pulse (Price Hike / OTT / Buy / Bankrupt)
      if (gs.visualPulse && gs.visualPulse.id !== lastPulseId) {
        lastPulseId = gs.visualPulse.id;
        pulseTimer = 2.1;
        if (gs.visualPulse.type === 'price_hike' || gs.visualPulse.type === 'ott') {
          shakeIntensity = 0.25;
          alertGroup.visible = true;
          const pos =
            gs.visualPulse.tileId !== undefined
              ? getTileBoardPosition(gs.visualPulse.tileId)
              : { x: 0, z: 0 };
          alertGroup.position.set(pos.x, 3.2, pos.z);
        }
      }
      if (pulseTimer > 0) {
        pulseTimer = Math.max(0, pulseTimer - delta);
        alertGroup.position.y = 3.2 + Math.sin(elapsed * 10) * 0.35;
        alertGroup.rotation.y = elapsed * 3;
        if (pulseTimer <= 0) alertGroup.visible = false;
      }
      shakeIntensity = THREE.MathUtils.damp(shakeIntensity, 0, 7, delta);

      // 5. 3D Dice Animation
      if (gs.phase === 'rolling') {
        dice1.rotation.x += delta * 14;
        dice1.rotation.y += delta * 11;
        dice2.rotation.x -= delta * 13;
        dice2.rotation.z += delta * 12;
        const bounce = Math.abs(Math.sin(elapsed * 11)) * 1.65;
        dice1.position.y = 0.62 + bounce;
        dice2.position.y = 0.62 + Math.abs(Math.cos(elapsed * 10.5)) * 1.5;
      } else {
        const r1 = getDiceRotationForFace(gs.dice[0]);
        const r2 = getDiceRotationForFace(gs.dice[1]);
        dice1.rotation.x = THREE.MathUtils.damp(dice1.rotation.x, r1.x, 9, delta);
        dice1.rotation.y = THREE.MathUtils.damp(dice1.rotation.y, r1.y, 9, delta);
        dice1.rotation.z = THREE.MathUtils.damp(dice1.rotation.z, r1.z, 9, delta);
        dice2.rotation.x = THREE.MathUtils.damp(dice2.rotation.x, r2.x, 9, delta);
        dice2.rotation.y = THREE.MathUtils.damp(dice2.rotation.y, r2.y, 9, delta);
        dice2.rotation.z = THREE.MathUtils.damp(dice2.rotation.z, r2.z, 9, delta);
        dice1.position.y = THREE.MathUtils.damp(dice1.position.y, 0.62, 10, delta);
        dice2.position.y = THREE.MathUtils.damp(dice2.position.y, 0.62, 10, delta);
      }

      // 6. Player Token Step-by-Step Parabolic Hop Animation
      gs.players.forEach((p, idx) => {
        const tk = tokenMap.get(p.id);
        if (!tk) return;
        tk.whiteFlag.visible = p.isBankrupt;
        tk.group.rotation.z = THREE.MathUtils.damp(tk.group.rotation.z, p.isBankrupt ? 0.55 : 0, 6, delta);

        if (tk.currentTile !== p.position && tk.hopQueue.length === 0) {
          // Bangun jalur langkah per petak
          const steps = (p.position - tk.currentTile + 36) % 36;
          if (steps > 0 && steps <= 14) {
            for (let s = 1; s <= steps; s++) {
              tk.hopQueue.push((tk.currentTile + s) % 36);
            }
          } else {
            // Teleport langsung (misal tertangkap OTT masuk Pemeriksaan)
            tk.hopQueue.push(p.position);
          }
          tk.currentTile = p.position;
        }

        const ox = idx % 2 === 0 ? -0.34 : 0.34;
        const oz = idx < 2 ? -0.34 : 0.34;

        if (tk.hopProgress < 1) {
          tk.hopProgress = Math.min(1, tk.hopProgress + delta * 5.8);
          tk.visualPos.lerpVectors(tk.hopStart, tk.hopEnd, tk.hopProgress);
          const arcY = Math.sin(tk.hopProgress * Math.PI) * 0.95;
          tk.group.position.set(tk.visualPos.x, 0.25 + arcY, tk.visualPos.z);
        } else if (tk.hopQueue.length > 0) {
          const nextTileId = tk.hopQueue.shift()!;
          const targetTilePos = getTileBoardPosition(nextTileId);
          tk.hopStart.copy(tk.group.position);
          tk.hopStart.y = 0.25;
          tk.hopEnd.set(targetTilePos.x + ox, 0.25, targetTilePos.z + oz);
          tk.hopProgress = 0;
        } else {
          // Idle subtle bobbing untuk pemain aktif
          const isActive = idx === gs.activePlayerIndex && !p.isBankrupt && gs.phase !== 'setup';
          const idleY = isActive ? 0.25 + Math.abs(Math.sin(elapsed * 4)) * 0.14 : 0.25;
          tk.group.position.y = THREE.MathUtils.damp(tk.group.position.y, idleY, 8, delta);
        }
      });

      // 7. CINEMATIC AUTO-CAMERA CHOREOGRAPHY
      if (!userOverrideCameraRef.current) {
        const activePlayer = gs.players[gs.activePlayerIndex];
        const activeTk = activePlayer ? tokenMap.get(activePlayer.id) : null;
        const isPortrait = (container?.clientHeight ?? 1) > (container?.clientWidth ?? 1);
        const zoomMult = isPortrait ? 1.28 : 1.0;

        if (gs.phase === 'setup') {
          // Slow scenic lobby orbit
          const angle = elapsed * 0.16;
          _targetCamPos.set(Math.cos(angle) * 23 * zoomMult, 18 * zoomMult, Math.sin(angle) * 23 * zoomMult);
          _targetLookAt.set(0, 1.2, 0);
        } else if (cameraModeRef.current === 'overview') {
          _targetCamPos.set(0, 27 * zoomMult, 21 * zoomMult);
          _targetLookAt.set(0, 0, 1.2);
        } else if (gs.phase === 'rolling') {
          // Zoom sinematik ke arena dadu 3D!
          _targetCamPos.set(0, 7.2 * zoomMult, 12.2 * zoomMult);
          _targetLookAt.set(0, 0.8, 4.6);
        } else if (
          activeTk &&
          (gs.phase === 'moving' ||
            gs.phase === 'tile_action' ||
            gs.phase === 'jalur_khusus' ||
            gs.phase === 'event_modal')
        ) {
          // Zoom sinematik mengikuti bidak & petak pendaratan
          _tmpVec.copy(activeTk.group.position);
          const radialX = _tmpVec.x === 0 ? 0.4 : _tmpVec.x;
          const radialZ = _tmpVec.z === 0 ? 0.4 : _tmpVec.z;
          const len = Math.hypot(radialX, radialZ) || 1;
          const nx = radialX / len;
          const nz = radialZ / len;
          const camDist = gs.phase === 'moving' ? 10.5 * zoomMult : 8.8 * zoomMult;
          const camHeight = gs.phase === 'moving' ? 8.6 * zoomMult : 6.8 * zoomMult;
          _targetCamPos.set(_tmpVec.x + nx * camDist, camHeight, _tmpVec.z + nz * camDist);
          _targetLookAt.set(_tmpVec.x * 0.88, 0.7, _tmpVec.z * 0.88);
        } else if (activeTk) {
          // Ready roll: sudut pandang strategis ke arah pemain aktif
          _tmpVec.copy(activeTk.group.position);
          const len = Math.hypot(_tmpVec.x, _tmpVec.z) || 1;
          const nx = _tmpVec.x / len;
          const nz = _tmpVec.z / len;
          _targetCamPos.set(_tmpVec.x * 0.55 + nx * 15 * zoomMult, 16.5 * zoomMult, _tmpVec.z * 0.55 + nz * 15 * zoomMult);
          _targetLookAt.set(_tmpVec.x * 0.45, 0.5, _tmpVec.z * 0.45);
        }

        const dampRate = gs.phase === 'rolling' ? 5.5 : 3.6;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, dampRate, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, dampRate, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, dampRate, delta);

        if (shakeIntensity > 0.01) {
          camera.position.x += (Math.random() - 0.5) * shakeIntensity;
          camera.position.y += (Math.random() - 0.5) * shakeIntensity;
        }

        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookAt.x, dampRate, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookAt.y, dampRate, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookAt.z, dampRate, delta);
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      envTex.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
    };
  }, []);

  if (webglError) {
    // Graceful 2D Fallback jika WebGL tidak tersedia di perangkat
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-slate-100 dark:bg-slate-900">
        <div className="max-w-xl w-full bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5">
          <h2 className="font-display text-lg font-bold mb-2">Mode Papan 2D (Fallback WebGL)</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">
            Perangkat Anda menonaktifkan akselerasi WebGL 3D. Anda tetap dapat memainkan seluruh fitur MONOPOLI RAKYAT melalui grid petak interaktif berikut.
          </p>
          <div className="grid grid-cols-6 gap-1.5 max-h-72 overflow-y-auto">
            {BOARD_TILES.map((t) => {
              const occupants = gameState.players.filter((p) => !p.isBankrupt && p.position === t.id);
              return (
                <button
                  key={t.id}
                  onClick={() => onSelectTile(t.id)}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-left text-[11px] hover:border-[#D93829] transition-colors"
                >
                  <div className="h-1.5 rounded-full mb-1" style={{ backgroundColor: t.color }} />
                  <div className="font-semibold truncate">{t.shortName}</div>
                  {occupants.length > 0 && (
                    <div className="flex gap-1 mt-1">
                      {occupants.map((o) => (
                        <span
                          key={o.id}
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: o.color }}
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full touch-none select-none cursor-grab active:cursor-grabbing"
      aria-label="Papan 3D MONOPOLI RAKYAT: NEGERI SERBA NAIK"
    />
  );
};
