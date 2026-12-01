import * as THREE from 'three';
import { BuildingType, CharacterDef, TileData } from '../types/game';

/**
 * Menciptakan tekstur kanvas tajam (SRGBColorSpace) untuk permukaan setiap petak papan.
 */
export function createTileSurfaceTexture(
  tile: TileData,
  maxAnisotropy: number,
  isDark: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Background
  ctx.fillStyle = isDark ? '#1B2433' : '#FAF8F5';
  ctx.fillRect(0, 0, 256, 256);

  // Outer border
  ctx.strokeStyle = isDark ? '#334155' : '#CBD5E1';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 248);

  // Top district color band
  ctx.fillStyle = tile.color;
  ctx.fillRect(8, 8, 240, 56);

  // Subtle stripe pattern on special tiles
  if (tile.category === 'special') {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let x = -40; x < 280; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 8);
      ctx.lineTo(x + 14, 8);
      ctx.lineTo(x - 6, 64);
      ctx.lineTo(x - 20, 64);
      ctx.closePath();
      ctx.fill();
    }
  }

  // District / index text
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tile.district.toUpperCase().slice(0, 14), 128, 36);

  // Short tile title
  ctx.fillStyle = isDark ? '#F8FAFC' : '#0F172A';
  ctx.font = '800 26px "Bricolage Grotesque", sans-serif';
  const words = tile.shortName.split(' ');
  if (words.length > 1 && tile.shortName.length > 9) {
    ctx.fillText(words[0], 128, 178);
    ctx.fillText(words.slice(1).join(' '), 128, 206);
  } else {
    ctx.fillText(tile.shortName, 128, 192);
  }

  // Base price tag if property
  if (tile.basePrice > 0) {
    ctx.fillStyle = isDark ? '#94A3B8' : '#475569';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText(`Rp${Math.round(tile.basePrice / 1000)}rb`, 128, 232);
  } else {
    ctx.fillStyle = tile.color;
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(tile.allowsShortcut ? 'JALUR KHUSUS' : 'PETAK KHUSUS', 128, 232);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Menciptakan 6 tekstur sisi dadu 3D tajam (pip 1..6).
 */
export function createDiceMaterials(maxAnisotropy: number): THREE.MeshStandardMaterial[] {
  const pipsMap: Record<number, [number, number][]> = {
    1: [[0.5, 0.5]],
    2: [[0.27, 0.27], [0.73, 0.73]],
    3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
    4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
    5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
    6: [[0.27, 0.22], [0.73, 0.22], [0.27, 0.5], [0.73, 0.5], [0.27, 0.78], [0.73, 0.78]],
  };
  // Urutan material BoxGeometry: +X(1), -X(6), +Y(2), -Y(5), +Z(3), -Z(4)
  const faceOrder = [1, 6, 2, 5, 3, 4];

  return faceOrder.map((num) => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFDF9';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 120, 120);

    for (const [px, py] of pipsMap[num]) {
      ctx.beginPath();
      ctx.arc(px * 128, py * 128, num === 1 ? 16 : 11.5, 0, Math.PI * 2);
      ctx.fillStyle = num === 1 ? '#D93829' : '#1E293B';
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.28,
      metalness: 0.05,
    });
  });
}

function makeMat(
  color: string | number,
  roughness = 0.65,
  metalness = 0.05,
  emissive?: string | number,
  emissiveIntensity = 0
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: emissive !== undefined ? new THREE.Color(emissive) : new THREE.Color(0x000000),
    emissiveIntensity,
  });
}

/**
 * Membangun model miniatur bangunan 3D kartun khas kota Indonesia (komposit 4-10 bagian per bangunan,
 * pivot tepat di bawah-tengah y = 0 agar menapak kokoh di atas petak).
 */
export function createIndonesianBuilding(
  type: BuildingType,
  accentColor: string,
  windowMaterialsOut: THREE.MeshStandardMaterial[]
): THREE.Group {
  const group = new THREE.Group();
  const winMat = makeMat('#38BDF8', 0.15, 0.35, '#FDE047', 0.08);
  windowMaterialsOut.push(winMat);

  const addBox = (
    w: number,
    h: number,
    d: number,
    y: number,
    mat: THREE.Material,
    x = 0,
    z = 0,
    rx = 0,
    ry = 0
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const addCyl = (
    rt: number,
    rb: number,
    h: number,
    y: number,
    mat: THREE.Material,
    x = 0,
    z = 0,
    seg = 10
  ) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  switch (type) {
    case 'warung':
    case 'umkm': {
      // Warung Tenda / UMKM: lantai kayu, meja etalase, tiang bambu, tenda miring cerah, bangku
      addBox(1.15, 0.08, 0.85, 0.04, makeMat('#92400E', 0.85));
      addBox(0.95, 0.36, 0.38, 0.26, makeMat('#FEF3C7', 0.7), 0, -0.15);
      // 4 tiang bambu
      const poleMat = makeMat('#A16207', 0.8);
      addCyl(0.03, 0.03, 0.72, 0.4, poleMat, -0.48, -0.34, 6);
      addCyl(0.03, 0.03, 0.72, 0.4, poleMat, 0.48, -0.34, 6);
      addCyl(0.03, 0.03, 0.62, 0.35, poleMat, -0.48, 0.32, 6);
      addCyl(0.03, 0.03, 0.62, 0.35, poleMat, 0.48, 0.32, 6);
      // Tenda miring oranye/biru
      addBox(1.24, 0.07, 0.92, 0.74, makeMat(accentColor, 0.45), 0, 0, 0.14, 0);
      addBox(1.24, 0.12, 0.06, 0.64, makeMat('#FACC15', 0.5), 0, 0.44);
      // Bangku makan
      addBox(0.7, 0.12, 0.16, 0.14, makeMat('#3B82F6', 0.5), 0, 0.24);
      break;
    }

    case 'pasar': {
      // Pasar Tradisional: atap limasan terakota bertingkat + kios
      addBox(1.3, 0.1, 1.0, 0.05, makeMat('#CBD5E1', 0.85));
      addBox(1.1, 0.48, 0.78, 0.34, makeMat('#FEF08A', 0.72));
      addBox(0.32, 0.34, 0.05, 0.27, makeMat('#78350F', 0.8), 0, 0.39);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(0.92, 0.42, 4),
        makeMat('#C2410C', 0.6)
      );
      roof.position.set(0, 0.79, 0);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      group.add(roof);
      // Kios samping kecil
      addBox(1.26, 0.06, 0.22, 0.42, makeMat('#16A34A', 0.5), 0, 0.45, 0.25);
      break;
    }

    case 'spbu':
    case 'bbm_naik': {
      // SPBU Rakyat: kanopi merah putih, 2 pilar, 2 dispenser bensin, papan harga tinggi
      addBox(1.32, 0.08, 0.96, 0.04, makeMat('#64748B', 0.85));
      const pillarMat = makeMat('#E2E8F0', 0.35, 0.25);
      addBox(0.12, 0.68, 0.12, 0.42, pillarMat, -0.45, 0);
      addBox(0.12, 0.68, 0.12, 0.42, pillarMat, 0.45, 0);
      addBox(1.3, 0.16, 0.82, 0.82, makeMat('#DC2626', 0.3, 0.2));
      addBox(1.32, 0.06, 0.84, 0.92, makeMat('#FFFFFF', 0.35));
      // 2 Dispenser BBM
      addBox(0.18, 0.36, 0.18, 0.26, makeMat('#1D4ED8', 0.35, 0.2), -0.18, 0.08);
      addBox(0.18, 0.36, 0.18, 0.26, makeMat('#DC2626', 0.35, 0.2), 0.18, 0.08);
      // Totem harga
      addBox(0.18, 0.76, 0.08, 0.46, makeMat('#0F172A', 0.4, 0.2), 0.58, 0.36);
      addBox(0.14, 0.16, 0.09, 0.66, makeMat('#FACC15', 0.3, 0.1, '#FACC15', 0.3), 0.58, 0.36);
      break;
    }

    case 'rumah_sakit': {
      // Rumah Sakit: gedung putih bertingkat, jendela biru, kanopi IGD, palang merah 3D
      addBox(1.24, 0.08, 0.95, 0.04, makeMat('#CBD5E1', 0.8));
      addBox(1.06, 0.92, 0.72, 0.54, makeMat('#F8FAFC', 0.55));
      addBox(0.94, 0.16, 0.74, 0.46, winMat);
      addBox(0.94, 0.16, 0.74, 0.74, winMat);
      addBox(0.42, 0.06, 0.28, 0.26, makeMat('#EF4444', 0.4), 0, 0.46);
      // Palang Merah di atap
      const crossMat = makeMat('#DC2626', 0.3, 0.1, '#DC2626', 0.25);
      addBox(0.38, 0.1, 0.12, 1.06, crossMat);
      addBox(0.12, 0.1, 0.38, 1.06, crossMat);
      break;
    }

    case 'sekolah': {
      // Sekolah Negeri: bangunan krem beratap genteng + tiang bendera merah putih
      addBox(1.25, 0.08, 0.95, 0.04, makeMat('#E2E8F0', 0.85));
      addBox(1.08, 0.52, 0.58, 0.34, makeMat('#FEF9C3', 0.72), 0, -0.1);
      addBox(0.9, 0.16, 0.6, 0.38, winMat, 0, -0.1);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(0.84, 0.36, 4),
        makeMat('#B45309', 0.65)
      );
      roof.position.set(0, 0.78, -0.1);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.15, 1, 0.82);
      roof.castShadow = true;
      group.add(roof);
      // Tiang bendera di halaman depan
      addCyl(0.02, 0.025, 0.85, 0.46, makeMat('#94A3B8', 0.3, 0.7), -0.42, 0.32, 6);
      addBox(0.24, 0.08, 0.02, 0.82, makeMat('#DC2626', 0.5), -0.3, 0.32);
      addBox(0.24, 0.08, 0.02, 0.74, makeMat('#FFFFFF', 0.5), -0.3, 0.32);
      break;
    }

    case 'kantor_pemerintah':
    case 'pengadilan':
    case 'bank':
    case 'kantor_pajak':
    case 'zona_pajak': {
      // Bangunan pilar klasik pemerintahan / bank / pengadilan
      addBox(1.3, 0.14, 1.0, 0.07, makeMat('#CBD5E1', 0.8));
      addBox(1.1, 0.72, 0.74, 0.5, makeMat('#F1F5F9', 0.6), 0, -0.06);
      addBox(0.96, 0.2, 0.76, 0.52, winMat, 0, -0.06);
      // 4 Pilar depan
      const colMat = makeMat('#FFFFFF', 0.45);
      [-0.4, -0.14, 0.14, 0.4].forEach((cx) => {
        addCyl(0.045, 0.055, 0.66, 0.47, colMat, cx, 0.38, 8);
      });
      // Pedimen atap
      addBox(1.22, 0.12, 0.96, 0.86, makeMat(accentColor, 0.4, 0.15));
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        makeMat('#EAB308', 0.25, 0.75)
      );
      dome.position.set(0, 0.92, -0.04);
      dome.castShadow = true;
      group.add(dome);
      break;
    }

    case 'mall':
    case 'perkantoran':
    case 'apartemen': {
      // Menara kaca bertingkat modern
      addBox(1.22, 0.1, 0.96, 0.05, makeMat('#475569', 0.75));
      addBox(0.96, 1.18, 0.76, 0.69, makeMat('#334155', 0.4, 0.35));
      // Sabuk jendela kaca
      [0.36, 0.64, 0.92, 1.16].forEach((wy) => {
        addBox(0.99, 0.13, 0.79, wy, winMat);
      });
      // Mahkota atas & papan aksen
      addBox(0.68, 0.26, 0.52, 1.4, makeMat(accentColor, 0.3, 0.45));
      addCyl(0.025, 0.025, 0.32, 1.66, makeMat('#E2E8F0', 0.2, 0.8), 0, 0, 6);
      break;
    }

    case 'pabrik':
    case 'industri':
    case 'proyek': {
      // Pabrik / Proyek dengan 2 cerobong asap belang merah-putih & gudang
      addBox(1.28, 0.08, 0.96, 0.04, makeMat('#64748B', 0.85));
      addBox(0.98, 0.54, 0.72, 0.35, makeMat('#94A3B8', 0.7, 0.25), -0.1, 0);
      addBox(0.96, 0.14, 0.74, 0.68, makeMat(accentColor, 0.5, 0.3), -0.1, 0);
      // 2 Cerobong asap
      addCyl(0.07, 0.1, 0.95, 0.55, makeMat('#475569', 0.65, 0.3), 0.42, -0.2, 10);
      addCyl(0.075, 0.08, 0.16, 0.9, makeMat('#EF4444', 0.5), 0.42, -0.2, 10);
      addCyl(0.06, 0.085, 0.76, 0.46, makeMat('#475569', 0.65, 0.3), 0.42, 0.16, 10);
      break;
    }

    case 'terminal':
    case 'stasiun':
    case 'pelabuhan': {
      // Halte / Stasiun / Pelabuhan beratap melengkung + tiang jam
      addBox(1.3, 0.1, 0.9, 0.05, makeMat('#64748B', 0.85));
      addCyl(0.04, 0.04, 0.6, 0.38, makeMat('#334155', 0.4, 0.6), -0.45, -0.22, 8);
      addCyl(0.04, 0.04, 0.6, 0.38, makeMat('#334155', 0.4, 0.6), 0.45, -0.22, 8);
      addBox(1.22, 0.09, 0.7, 0.7, makeMat(accentColor, 0.35, 0.35), 0, -0.04, -0.12);
      // Bus / Kereta mini di peron
      addBox(0.76, 0.28, 0.28, 0.24, makeMat('#FACC15', 0.35, 0.2), 0, 0.22);
      addBox(0.68, 0.11, 0.29, 0.28, winMat, 0, 0.22);
      break;
    }

    case 'kontrakan':
    case 'perumahan_elite': {
      const isElite = type === 'perumahan_elite';
      addBox(1.22, 0.08, 0.94, 0.04, makeMat(isElite ? '#86EFAC' : '#CBD5E1', 0.85));
      addBox(isElite ? 0.98 : 0.9, isElite ? 0.68 : 0.46, 0.68, isElite ? 0.42 : 0.31, makeMat(isElite ? '#F8FAFC' : '#FED7AA', 0.68));
      addBox(0.74, 0.16, 0.7, isElite ? 0.5 : 0.34, winMat);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(isElite ? 0.82 : 0.76, 0.38, 4),
        makeMat(isElite ? '#1E293B' : '#C2410C', 0.55)
      );
      roof.position.set(0, isElite ? 0.94 : 0.72, 0);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      group.add(roof);
      break;
    }

    case 'inflasi': {
      // Patung grafik merah menjulang tajam!
      addBox(1.1, 0.1, 0.9, 0.05, makeMat('#1E293B', 0.7));
      addBox(0.22, 0.32, 0.22, 0.24, makeMat('#F59E0B', 0.4), -0.32, 0);
      addBox(0.22, 0.58, 0.22, 0.37, makeMat('#EA580C', 0.4), 0, 0);
      addBox(0.22, 0.95, 0.22, 0.55, makeMat('#DC2626', 0.3, 0.2, '#DC2626', 0.25), 0.32, 0);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 4), makeMat('#EF4444', 0.3));
      tip.position.set(0.32, 1.15, 0);
      group.add(tip);
      break;
    }

    case 'bansos':
    case 'subsidi': {
      // Tumpukan kardus sembako bantuan
      addBox(1.1, 0.08, 0.9, 0.04, makeMat('#DCFCE7', 0.8));
      const boxMat = makeMat('#D97706', 0.8);
      addBox(0.42, 0.32, 0.38, 0.24, boxMat, -0.24, 0.06);
      addBox(0.42, 0.32, 0.38, 0.24, boxMat, 0.24, -0.04);
      addBox(0.4, 0.3, 0.36, 0.55, makeMat('#16A34A', 0.55), 0, 0.02);
      break;
    }

    case 'pemeriksaan': {
      // Gerbang portal pemeriksaan + lampu sirine oranye
      addBox(1.2, 0.1, 0.95, 0.05, makeMat('#334155', 0.8));
      addBox(0.18, 0.72, 0.18, 0.44, makeMat('#991B1B', 0.4), -0.42, 0);
      addBox(0.18, 0.72, 0.18, 0.44, makeMat('#991B1B', 0.4), 0.42, 0);
      addBox(1.06, 0.14, 0.14, 0.78, makeMat('#FACC15', 0.4), 0, 0);
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 10, 8),
        makeMat('#F97316', 0.2, 0.2, '#F97316', 0.6)
      );
      beacon.position.set(0, 0.95, 0);
      group.add(beacon);
      break;
    }

    case 'libur': {
      // Pohon palem mini + payung pantai ceria
      addBox(1.15, 0.08, 0.95, 0.04, makeMat('#FDE68A', 0.9));
      addCyl(0.05, 0.08, 0.72, 0.4, makeMat('#92400E', 0.85), -0.28, -0.1, 7);
      const leafMat = makeMat('#16A34A', 0.65);
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.14), leafMat);
        leaf.position.set(-0.28 + Math.cos(angle) * 0.22, 0.76, -0.1 + Math.sin(angle) * 0.22);
        leaf.rotation.y = -angle;
        leaf.rotation.z = -0.3;
        group.add(leaf);
      }
      addCyl(0.025, 0.025, 0.56, 0.34, makeMat('#E2E8F0', 0.4), 0.28, 0.15, 6);
      const umb = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.18, 8), makeMat('#0EA5E9', 0.45));
      umb.position.set(0.28, 0.66, 0.15);
      group.add(umb);
      break;
    }

    case 'demo': {
      // Panggung aspirasi & spanduk
      addBox(1.1, 0.14, 0.82, 0.07, makeMat('#475569', 0.8));
      addCyl(0.03, 0.03, 0.72, 0.46, makeMat('#94A3B8', 0.4), -0.4, -0.2, 6);
      addCyl(0.03, 0.03, 0.72, 0.46, makeMat('#94A3B8', 0.4), 0.4, -0.2, 6);
      addBox(0.92, 0.34, 0.05, 0.62, makeMat('#EA580C', 0.55), 0, -0.2);
      addBox(0.76, 0.1, 0.06, 0.62, makeMat('#FFFFFF', 0.5), 0, -0.2);
      break;
    }

    case 'start':
    default: {
      // Gapura Lapangan Kerja (Mulai)
      addBox(1.3, 0.08, 1.0, 0.04, makeMat('#16A34A', 0.7));
      addBox(0.16, 0.82, 0.16, 0.45, makeMat('#FFFFFF', 0.5), -0.48, 0);
      addBox(0.16, 0.82, 0.16, 0.45, makeMat('#FFFFFF', 0.5), 0.48, 0);
      addBox(1.24, 0.22, 0.22, 0.9, makeMat('#D93829', 0.35, 0.2));
      addBox(0.7, 0.08, 0.24, 0.9, makeMat('#FACC15', 0.3, 0.35));
      break;
    }
  }

  return group;
}

/**
 * Membangun 8 bidak karakter kartun 3D komposit yang ekspresif sesuai profesi.
 */
export function createCharacterToken(charDef: CharacterDef): THREE.Group {
  const group = new THREE.Group();

  // Pedestal dasar warna karakter
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.36, 0.12, 16),
    makeMat(charDef.color, 0.35, 0.25)
  );
  base.position.y = 0.06;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // Badan (torso)
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 0.44, 14),
    makeMat(charDef.color, 0.55, 0.1)
  );
  body.position.y = 0.34;
  body.castShadow = true;
  group.add(body);

  // Kepala kartun
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 16, 14),
    makeMat('#FDBA74', 0.65, 0.02)
  );
  head.position.y = 0.72;
  head.castShadow = true;
  group.add(head);

  // Mata ekspresif
  const eyeMat = makeMat('#0F172A', 0.2);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
  eyeL.position.set(-0.07, 0.75, 0.17);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.07;
  group.add(eyeL, eyeR);

  // Aksesori profesi khas
  switch (charDef.tokenStyle) {
    case 'helmet_green': {
      // Helm Ojek Online hijau + visor hitam
      const helm = new THREE.Mesh(
        new THREE.SphereGeometry(0.225, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
        makeMat('#16A34A', 0.25, 0.25)
      );
      helm.position.y = 0.74;
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.08, 0.12),
        makeMat('#0F172A', 0.15, 0.5)
      );
      visor.position.set(0, 0.78, 0.16);
      group.add(helm, visor);
      break;
    }
    case 'helmet_yellow': {
      // Helm proyek Buruh
      const helm = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        makeMat('#FACC15', 0.3, 0.2)
      );
      helm.position.y = 0.76;
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.25, 0.03, 14),
        makeMat('#EAB308', 0.35)
      );
      brim.position.y = 0.78;
      group.add(helm, brim);
      break;
    }
    case 'caping': {
      // Caping kerucut Petani
      const caping = new THREE.Mesh(
        new THREE.ConeGeometry(0.36, 0.22, 14),
        makeMat('#D97706', 0.85)
      );
      caping.position.y = 0.94;
      caping.castShadow = true;
      group.add(caping);
      break;
    }
    case 'tie': {
      // Dasi merah & topi pengusaha
      const tie = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.24, 0.05),
        makeMat('#DC2626', 0.4)
      );
      tie.position.set(0, 0.36, 0.19);
      const hat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.16, 0.16, 12),
        makeMat('#1E293B', 0.4)
      );
      hat.position.y = 0.94;
      group.add(tie, hat);
      break;
    }
    case 'glasses': {
      // Kacamata tebal Guru
      const glassMat = makeMat('#1E293B', 0.2, 0.5);
      const gL = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 8, 12), glassMat);
      gL.position.set(-0.07, 0.75, 0.19);
      const gR = gL.clone();
      gR.position.x = 0.07;
      group.add(gL, gR);
      break;
    }
    case 'headphones': {
      // Headphone Freelancer
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.025, 8, 16, Math.PI),
        makeMat('#EA580C', 0.3, 0.4)
      );
      band.position.y = 0.74;
      const cupL = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10),
        makeMat('#0F172A', 0.4)
      );
      cupL.rotation.z = Math.PI / 2;
      cupL.position.set(-0.22, 0.73, 0);
      const cupR = cupL.clone();
      cupR.position.x = 0.22;
      group.add(band, cupL, cupR);
      break;
    }
    case 'lanyard': {
      // ID Card Karyawan Kantor
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.15, 0.03),
        makeMat('#FFFFFF', 0.3)
      );
      card.position.set(0, 0.38, 0.2);
      group.add(card);
      break;
    }
    case 'apron':
    default: {
      // Celemek Pedagang Kecil
      const apron = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.3, 0.06),
        makeMat('#FFFFFF', 0.75)
      );
      apron.position.set(0, 0.32, 0.19);
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.03, 8, 14),
        makeMat('#DB2777', 0.6)
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.84;
      group.add(apron, band);
      break;
    }
  }

  return group;
}

/**
 * Membangun Monumen Satire Tengah Papan ("TUGU NEGERI SERBA NAIK").
 */
export function createCenterMonument(): { group: THREE.Group; spinRing: THREE.Object3D } {
  const group = new THREE.Group();

  // Plaza taman tengah
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.7, 0.22, 24),
    makeMat('#E2E8F0', 0.75)
  );
  plaza.position.y = 0.11;
  plaza.receiveShadow = true;
  group.add(plaza);

  const grass = new THREE.Mesh(
    new THREE.CylinderGeometry(3.0, 3.05, 0.08, 24),
    makeMat('#22C55E', 0.85)
  );
  grass.position.y = 0.26;
  grass.receiveShadow = true;
  group.add(grass);

  // Pedestal Tugu
  const ped1 = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.42, 2.1),
    makeMat('#1E293B', 0.55, 0.2)
  );
  ped1.position.y = 0.51;
  ped1.castShadow = true;
  group.add(ped1);

  const ped2 = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.36, 1.5),
    makeMat('#D93829', 0.4, 0.15)
  );
  ped2.position.y = 0.9;
  ped2.castShadow = true;
  group.add(ped2);

  // Tugu pilar vertikal
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.44, 2.8, 8),
    makeMat('#F8FAFC', 0.35, 0.2)
  );
  spire.position.y = 2.45;
  spire.castShadow = true;
  group.add(spire);

  // Puncak panah kenaikan harga emas
  const goldMat = makeMat('#FACC15', 0.2, 0.85, '#CA8A04', 0.18);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.95, 6), goldMat);
  crown.position.y = 4.25;
  crown.castShadow = true;
  group.add(crown);

  // Cincin orbit berputar
  const spinRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.05, 0.08, 10, 28),
    makeMat('#EF4444', 0.25, 0.65, '#EF4444', 0.2)
  );
  spinRing.position.y = 3.2;
  spinRing.rotation.x = Math.PI / 3;
  group.add(spinRing);

  return { group, spinRing };
}
