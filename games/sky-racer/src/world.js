import * as THREE from 'three';
import {
  WATER_LEVEL,
  ISLAND_RADIUS,
  SKY_ISLANDS,
  getTerrainHeight,
  getTerrainNormal,
  getEmeraldPositions,
} from './terrain_math.js';

export const SKY_PRESETS = ['Daylight', 'Golden Sunset', 'Starlight'];

const PRESET_CONFIGS = {
  Daylight: {
    zenith: 0x1d6ed8,
    midSky: 0x6ac3ff,
    horizon: 0xd8f3ff,
    fogColor: 0xcbeeff,
    fogDensity: 0.0021,
    sunColor: 0xfff8e7,
    sunIntensity: 2.25,
    sunPos: new THREE.Vector3(85, 115, 55),
    sunDiscColor: 0xfffce8,
    sunDiscSize: 0.9965,
    hemiSky: 0x99dcff,
    hemiGround: 0x3b6e42,
    hemiIntensity: 0.95,
    waterColor: 0x1b9ec8,
    waterEmissive: 0x052838,
    cloudColor: 0xffffff,
    cloudEmissive: 0x223344,
    starOpacity: 0.0,
    crystalIntensity: 0.65,
  },
  'Golden Sunset': {
    zenith: 0x231a46,
    midSky: 0xd45b58,
    horizon: 0xffb668,
    fogColor: 0xf49d68,
    fogDensity: 0.0026,
    sunColor: 0xff9b4a,
    sunIntensity: 2.35,
    sunPos: new THREE.Vector3(-125, 34, -85),
    sunDiscColor: 0xffdf99,
    sunDiscSize: 0.9945,
    hemiSky: 0xffa06b,
    hemiGround: 0x3a2538,
    hemiIntensity: 0.85,
    waterColor: 0x274f6b,
    waterEmissive: 0x2a140e,
    cloudColor: 0xffd2b3,
    cloudEmissive: 0x4a2018,
    starOpacity: 0.24,
    crystalIntensity: 0.95,
  },
  Starlight: {
    zenith: 0x040714,
    midSky: 0x101c3d,
    horizon: 0x223966,
    fogColor: 0x162647,
    fogDensity: 0.0028,
    sunColor: 0xaecbff,
    sunIntensity: 1.2,
    sunPos: new THREE.Vector3(75, 95, -90),
    sunDiscColor: 0xdceaff,
    sunDiscSize: 0.9972,
    hemiSky: 0x4768a8,
    hemiGround: 0x111a2c,
    hemiIntensity: 0.65,
    waterColor: 0x0c2140,
    waterEmissive: 0x051026,
    cloudColor: 0x5c739e,
    cloudEmissive: 0x0c1528,
    starOpacity: 0.96,
    crystalIntensity: 1.55,
  },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildSkyDome() {
  const skyGeo = new THREE.SphereGeometry(480, 32, 20);
  const uniforms = {
    uZenithColor: { value: new THREE.Color(PRESET_CONFIGS.Daylight.zenith) },
    uMidColor: { value: new THREE.Color(PRESET_CONFIGS.Daylight.midSky) },
    uHorizonColor: { value: new THREE.Color(PRESET_CONFIGS.Daylight.horizon) },
    uSunDir: { value: PRESET_CONFIGS.Daylight.sunPos.clone().normalize() },
    uSunColor: { value: new THREE.Color(PRESET_CONFIGS.Daylight.sunDiscColor) },
    uSunSize: { value: PRESET_CONFIGS.Daylight.sunDiscSize },
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunSize;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        vec3 lowerBlend = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        vec3 col = mix(lowerBlend, uZenithColor, smoothstep(0.22, 0.85, h));

        float sunDot = dot(dir, normalize(uSunDir));
        float halo = pow(max(sunDot, 0.0), 14.0) * 0.35;
        float disc = smoothstep(uSunSize - 0.002, uSunSize + 0.001, sunDot);
        col += uSunColor * (halo + disc * 0.95);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.name = 'SkyDome';
  return { mesh, uniforms };
}

function buildStarfield() {
  const rand = mulberry32(40491);
  const starCount = 1000;
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);

  const palette = [
    new THREE.Color(0xffffff),
    new THREE.Color(0xcce4ff),
    new THREE.Color(0xffe7ba),
    new THREE.Color(0xd9c8ff),
  ];

  for (let i = 0; i < starCount; i++) {
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    // Concentrate on upper hemisphere above horizon
    const phi = Math.acos(0.08 + v * 0.92);
    const radius = 430;

    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi);
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

    const tint = palette[Math.floor(rand() * palette.length)];
    const brightness = 0.65 + rand() * 0.35;
    colors[i * 3] = tint.r * brightness;
    colors[i * 3 + 1] = tint.g * brightness;
    colors[i * 3 + 2] = tint.b * brightness;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 2.6,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    fog: false,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'Starfield';
  points.visible = false;
  return { points, material: mat };
}

function buildMainTerrain() {
  const size = 340;
  const segments = 144;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, getTerrainHeight(x, z));
  }
  geo.computeVertexNormals();

  const normals = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);

  const deepSand = new THREE.Color(0x3a6470);
  const beachSand = new THREE.Color(0xe6d096);
  const lushGrass = new THREE.Color(0x52b848);
  const highlandGrass = new THREE.Color(0x368c40);
  const rockColor = new THREE.Color(0x7d7b77);
  const darkRock = new THREE.Color(0x5d6169);
  const snowColor = new THREE.Color(0xf2f7ff);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = normals.getY(i);

    // Deterministic subtle color variation
    const nVar = 0.5 + 0.5 * Math.sin(x * 0.13 + z * 0.11);

    if (y < -1.8) {
      const t = THREE.MathUtils.clamp((y + 6.5) / 4.7, 0, 1);
      c.copy(deepSand).lerp(beachSand, t * 0.45);
    } else if (y < 2.2) {
      const t = THREE.MathUtils.clamp((y + 1.8) / 4.0, 0, 1);
      c.copy(deepSand).lerp(beachSand, 0.45 + t * 0.55);
      if (y > 1.3) {
        c.lerp(lushGrass, (y - 1.3) / 0.9);
      }
    } else if (y < 12.2) {
      const t = THREE.MathUtils.clamp((y - 2.2) / 10.0, 0, 1);
      c.copy(lushGrass).lerp(highlandGrass, t * 0.75 + nVar * 0.18);
      if (ny < 0.85) {
        const slopeRock = THREE.MathUtils.clamp((0.85 - ny) / 0.22, 0, 1);
        c.lerp(rockColor, slopeRock * 0.85);
      }
    } else if (y < 18.6) {
      const t = THREE.MathUtils.clamp((y - 12.2) / 6.4, 0, 1);
      c.copy(highlandGrass).lerp(rockColor, THREE.MathUtils.smoothstep(t, 0.0, 0.55));
      c.lerp(darkRock, nVar * 0.35);
      if (y > 16.8) {
        c.lerp(snowColor, THREE.MathUtils.smoothstep((y - 16.8) / 1.8, 0, 1) * 0.45);
      }
    } else {
      const t = THREE.MathUtils.clamp((y - 18.6) / 3.2, 0, 1);
      c.copy(rockColor).lerp(snowColor, 0.45 + t * 0.55);
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.03,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'MainIslandTerrain';
  return mesh;
}

function buildOcean() {
  const geo = new THREE.PlaneGeometry(920, 920, 68, 68);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const baseXZ = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    baseXZ[i * 2] = pos.getX(i);
    baseXZ[i * 2 + 1] = pos.getZ(i);
  }

  const mat = new THREE.MeshStandardMaterial({
    color: PRESET_CONFIGS.Daylight.waterColor,
    emissive: PRESET_CONFIGS.Daylight.waterEmissive,
    roughness: 0.16,
    metalness: 0.3,
    transparent: true,
    opacity: 0.87,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WATER_LEVEL;
  mesh.receiveShadow = true;
  mesh.name = 'Ocean';

  function updateWaves(elapsed) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = baseXZ[i * 2];
      const z = baseXZ[i * 2 + 1];
      const wave =
        Math.sin(x * 0.055 + elapsed * 1.45) * 0.11 +
        Math.cos(z * 0.048 - elapsed * 1.15) * 0.09 +
        Math.sin((x + z) * 0.032 + elapsed * 0.9) * 0.06;
      p.setY(i, wave);
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
  }

  return { mesh, material: mat, updateWaves };
}

function buildSkyIslands() {
  const group = new THREE.Group();
  group.name = 'SkyIslands';
  const crystalMaterials = [];

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x4ec452,
    roughness: 0.82,
    metalness: 0.02,
    flatShading: true,
  });

  const rimDirtMat = new THREE.MeshStandardMaterial({
    color: 0x7e644b,
    roughness: 0.92,
    flatShading: true,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x6f7480,
    roughness: 0.9,
    metalness: 0.06,
    flatShading: true,
  });

  const vineMat = new THREE.MeshStandardMaterial({
    color: 0x2f8a47,
    roughness: 0.85,
  });

  const crystalColors = [0x3ef5d4, 0x56d4ff, 0x7ef7a5, 0xa58bff];

  SKY_ISLANDS.forEach((island, idx) => {
    const islandGroup = new THREE.Group();
    islandGroup.position.set(island.x, island.y, island.z);
    islandGroup.name = island.name;

    const rand = mulberry32(9100 + idx * 137);

    // Flat walkable grass cap with top surface at exact y = 0 (world y = island.y)
    const capHeight = 1.0;
    const capGeo = new THREE.CylinderGeometry(island.radius, island.radius * 0.96, capHeight, 22);
    const capMesh = new THREE.Mesh(capGeo, grassMat);
    capMesh.position.y = -capHeight / 2;
    capMesh.receiveShadow = true;
    capMesh.castShadow = true;
    islandGroup.add(capMesh);

    // Subtle earthy rim collar just under grass
    const collarHeight = 0.7;
    const collarGeo = new THREE.CylinderGeometry(
      island.radius * 0.95,
      island.radius * 0.86,
      collarHeight,
      16
    );
    const collarMesh = new THREE.Mesh(collarGeo, rimDirtMat);
    collarMesh.position.y = -capHeight - collarHeight / 2 + 0.05;
    collarMesh.castShadow = true;
    islandGroup.add(collarMesh);

    // Tapered rocky underside cone
    const rockHeight = Math.max(3.5, island.thickness - capHeight);
    const rockGeo = new THREE.ConeGeometry(island.radius * 0.86, rockHeight, 12, 3);
    const rPos = rockGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const vy = rPos.getY(i);
      // Keep top rim clean, add craggy organic facets along the body
      if (vy > -rockHeight * 0.45 && vy < rockHeight * 0.45) {
        const jitter = 0.88 + rand() * 0.24;
        rPos.setX(i, rPos.getX(i) * jitter);
        rPos.setZ(i, rPos.getZ(i) * jitter);
      }
    }
    rockGeo.computeVertexNormals();
    const rockMesh = new THREE.Mesh(rockGeo, rockMat);
    rockMesh.rotation.x = Math.PI;
    rockMesh.position.y = -capHeight - collarHeight * 0.5 - rockHeight / 2 + 0.1;
    rockMesh.castShadow = true;
    rockMesh.receiveShadow = true;
    islandGroup.add(rockMesh);

    // Glowing crystal accents along the rim & underside
    const crystalMat = new THREE.MeshStandardMaterial({
      color: crystalColors[idx % crystalColors.length],
      emissive: crystalColors[idx % crystalColors.length],
      emissiveIntensity: PRESET_CONFIGS.Daylight.crystalIntensity,
      roughness: 0.2,
      metalness: 0.2,
      flatShading: true,
    });
    crystalMaterials.push(crystalMat);

    const crystalGeo = new THREE.OctahedronGeometry(0.75, 0);
    for (let c = 0; c < 5; c++) {
      const angle = (c / 5) * Math.PI * 2 + rand() * 0.4;
      const dist = island.radius * (0.76 + rand() * 0.14);
      const crystal = new THREE.Mesh(crystalGeo, crystalMat);
      crystal.position.set(
        Math.cos(angle) * dist,
        -1.1 - rand() * (rockHeight * 0.45),
        Math.sin(angle) * dist
      );
      crystal.scale.set(0.65, 1.5 + rand() * 0.9, 0.65);
      crystal.rotation.set((rand() - 0.5) * 0.6, rand() * Math.PI, (rand() - 0.5) * 0.6);
      islandGroup.add(crystal);
    }

    // Hanging vine strands draping from the grass edge
    for (let v = 0; v < 7; v++) {
      const angle = (v / 7) * Math.PI * 2 + rand() * 0.35;
      const vineLen = 2.4 + rand() * 3.2;
      const vineGeo = new THREE.CylinderGeometry(0.08, 0.04, vineLen, 5);
      const vine = new THREE.Mesh(vineGeo, vineMat);
      const r = island.radius * 0.95;
      vine.position.set(Math.cos(angle) * r, -0.8 - vineLen / 2, Math.sin(angle) * r);
      islandGroup.add(vine);
    }

    group.add(islandGroup);
  });

  return { group, crystalMaterials };
}

function buildPineTrees(emeraldSpots) {
  const rand = mulberry32(12345);
  const placements = [];

  const isClear = (x, z, minEmeraldDist = 7.5) => {
    // Keep spawn corridor clear
    if (Math.hypot(x - 0, z - 22) < 10.5) return false;
    for (const e of emeraldSpots) {
      if (Math.hypot(x - e.x, z - e.z) < minEmeraldDist) return false;
    }
    return true;
  };

  // Main island pine trees on lush grassy slopes
  let attempts = 0;
  while (placements.length < 95 && attempts < 1400) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const dist = 10 + Math.sqrt(rand()) * (ISLAND_RADIUS * 0.84);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    if (!isClear(x, z)) continue;

    const y = getTerrainHeight(x, z);
    if (y < 2.6 || y > 13.8) continue;

    const normal = getTerrainNormal(x, z);
    if (normal.y < 0.86) continue;

    // Avoid overlapping existing trees too tightly
    let tooClose = false;
    for (const p of placements) {
      if (Math.hypot(x - p.x, z - p.z) < 4.2) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    placements.push({
      x,
      y: y - 0.15,
      z,
      scale: 0.78 + rand() * 0.62,
      rotY: rand() * Math.PI * 2,
      shade: 0.85 + rand() * 0.3,
    });
  }

  // Add 2 small scenic pine trees near the outer rim of each sky island (center stays open)
  SKY_ISLANDS.forEach((island, idx) => {
    for (let t = 0; t < 2; t++) {
      const angle = idx * 1.4 + t * 2.5 + 0.6;
      const dist = island.radius * 0.68;
      placements.push({
        x: island.x + Math.cos(angle) * dist,
        y: island.y - 0.05,
        z: island.z + Math.sin(angle) * dist,
        scale: 0.65 + rand() * 0.25,
        rotY: rand() * Math.PI * 2,
        shade: 0.9 + rand() * 0.2,
      });
    }
  });

  const count = placements.length;
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 1.8, 6);
  const tier1Geo = new THREE.ConeGeometry(1.75, 2.7, 7);
  const tier2Geo = new THREE.ConeGeometry(1.35, 2.4, 7);
  const tier3Geo = new THREE.ConeGeometry(0.9, 1.9, 7);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4428, roughness: 0.95 });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    flatShading: true,
  });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const tier1 = new THREE.InstancedMesh(tier1Geo, foliageMat, count);
  const tier2 = new THREE.InstancedMesh(tier2Geo, foliageMat, count);
  const tier3 = new THREE.InstancedMesh(tier3Geo, foliageMat, count);

  [trunks, tier1, tier2, tier3].forEach((m) => {
    m.castShadow = true;
    m.receiveShadow = true;
  });

  const dummy = new THREE.Object3D();
  const baseGreen = new THREE.Color(0x2d7f3e);
  const midGreen = new THREE.Color(0x369447);
  const topGreen = new THREE.Color(0x44ab52);
  const color = new THREE.Color();

  placements.forEach((p, i) => {
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.setScalar(p.scale);

    dummy.position.set(p.x, p.y + 0.9 * p.scale, p.z);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, p.y + 2.55 * p.scale, p.z);
    dummy.updateMatrix();
    tier1.setMatrixAt(i, dummy.matrix);
    color.copy(baseGreen).multiplyScalar(p.shade);
    tier1.setColorAt(i, color);

    dummy.position.set(p.x, p.y + 4.0 * p.scale, p.z);
    dummy.updateMatrix();
    tier2.setMatrixAt(i, dummy.matrix);
    color.copy(midGreen).multiplyScalar(p.shade);
    tier2.setColorAt(i, color);

    dummy.position.set(p.x, p.y + 5.25 * p.scale, p.z);
    dummy.updateMatrix();
    tier3.setMatrixAt(i, dummy.matrix);
    color.copy(topGreen).multiplyScalar(p.shade);
    tier3.setColorAt(i, color);
  });

  const group = new THREE.Group();
  group.name = 'PineTrees';
  group.add(trunks, tier1, tier2, tier3);
  return group;
}

function buildRocks(emeraldSpots) {
  const rand = mulberry32(67890);
  const rocks = [];

  let attempts = 0;
  while (rocks.length < 75 && attempts < 1200) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const dist = 6 + Math.sqrt(rand()) * (ISLAND_RADIUS * 0.96);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    if (Math.hypot(x - 0, z - 22) < 9.5) continue;
    let nearEmerald = false;
    for (const e of emeraldSpots) {
      if (Math.hypot(x - e.x, z - e.z) < 6.5) {
        nearEmerald = true;
        break;
      }
    }
    if (nearEmerald) continue;

    const y = getTerrainHeight(x, z);
    const isShore = y >= 0.15 && y <= 3.0;
    const isRidge = y >= 11.2 && y <= 19.5;
    if (!isShore && !isRidge) continue;

    rocks.push({
      x,
      y: y - 0.15,
      z,
      sx: 0.7 + rand() * 1.4,
      sy: 0.5 + rand() * 0.95,
      sz: 0.7 + rand() * 1.35,
      rx: rand() * Math.PI,
      ry: rand() * Math.PI,
      rz: rand() * Math.PI,
      shade: isShore ? 0x9c9689 : 0x767a82,
    });
  }

  const geo = new THREE.DodecahedronGeometry(1.0, 0);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.05,
    flatShading: true,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, rocks.length);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'Rocks';

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  rocks.forEach((r, i) => {
    dummy.position.set(r.x, r.y, r.z);
    dummy.rotation.set(r.rx, r.ry, r.rz);
    dummy.scale.set(r.sx, r.sy, r.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    color.setHex(r.shade).multiplyScalar(0.88 + rand() * 0.24);
    mesh.setColorAt(i, color);
  });

  return mesh;
}

function buildClouds() {
  const rand = mulberry32(55123);
  const group = new THREE.Group();
  group.name = 'Clouds';

  const cloudMat = new THREE.MeshStandardMaterial({
    color: PRESET_CONFIGS.Daylight.cloudColor,
    emissive: PRESET_CONFIGS.Daylight.cloudEmissive,
    emissiveIntensity: 0.28,
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
  });

  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  const clouds = [];

  for (let i = 0; i < 22; i++) {
    const cluster = new THREE.Group();
    const puffCount = 4 + Math.floor(rand() * 3);
    for (let p = 0; p < puffCount; p++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const s = 3.2 + rand() * 3.8;
      puff.scale.set(s * 1.35, s * 0.72, s * 1.1);
      puff.position.set(
        (p - puffCount / 2) * 3.4 + (rand() - 0.5) * 2.0,
        (rand() - 0.4) * 1.6,
        (rand() - 0.5) * 3.4
      );
      cluster.add(puff);
    }

    const x = (rand() - 0.5) * 460;
    const y = 55 + rand() * 28;
    const z = (rand() - 0.5) * 460;
    cluster.position.set(x, y, z);
    group.add(cluster);

    clouds.push({
      mesh: cluster,
      baseY: y,
      speed: 1.4 + rand() * 2.2,
      bobPhase: rand() * Math.PI * 2,
    });
  }

  function updateClouds(dt, elapsed) {
    for (const c of clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 250) {
        c.mesh.position.x = -250;
      }
      c.mesh.position.y = c.baseY + Math.sin(elapsed * 0.35 + c.bobPhase) * 0.65;
    }
  }

  return { group, material: cloudMat, updateClouds };
}

/**
 * Creates the full 3D Sky Racer world and adds all meshes, lights, sky, and fog to `scene`.
 */
export function createWorld(scene) {
  const emeraldSpots = getEmeraldPositions();

  // Sky dome & starfield
  const skyDome = buildSkyDome();
  scene.add(skyDome.mesh);

  const starfield = buildStarfield();
  scene.add(starfield.points);

  // Lighting
  const hemiLight = new THREE.HemisphereLight(
    PRESET_CONFIGS.Daylight.hemiSky,
    PRESET_CONFIGS.Daylight.hemiGround,
    PRESET_CONFIGS.Daylight.hemiIntensity
  );
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(
    PRESET_CONFIGS.Daylight.sunColor,
    PRESET_CONFIGS.Daylight.sunIntensity
  );
  sunLight.position.copy(PRESET_CONFIGS.Daylight.sunPos);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 360;
  sunLight.shadow.camera.left = -130;
  sunLight.shadow.camera.right = 130;
  sunLight.shadow.camera.top = 130;
  sunLight.shadow.camera.bottom = -130;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  // World geometry
  const terrain = buildMainTerrain();
  scene.add(terrain);

  const ocean = buildOcean();
  scene.add(ocean.mesh);

  const skyIslands = buildSkyIslands();
  scene.add(skyIslands.group);

  const trees = buildPineTrees(emeraldSpots);
  scene.add(trees);

  const rocks = buildRocks(emeraldSpots);
  scene.add(rocks);

  const clouds = buildClouds();
  scene.add(clouds.group);

  // Sky preset management
  let activePresetIndex = 0;
  let baseStarOpacity = 0;

  function applyPreset(index) {
    activePresetIndex = ((index % SKY_PRESETS.length) + SKY_PRESETS.length) % SKY_PRESETS.length;
    const name = SKY_PRESETS[activePresetIndex];
    const cfg = PRESET_CONFIGS[name];

    scene.background = new THREE.Color(cfg.horizon);
    scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);

    skyDome.uniforms.uZenithColor.value.setHex(cfg.zenith);
    skyDome.uniforms.uMidColor.value.setHex(cfg.midSky);
    skyDome.uniforms.uHorizonColor.value.setHex(cfg.horizon);
    skyDome.uniforms.uSunDir.value.copy(cfg.sunPos).normalize();
    skyDome.uniforms.uSunColor.value.setHex(cfg.sunDiscColor);
    skyDome.uniforms.uSunSize.value = cfg.sunDiscSize;

    hemiLight.color.setHex(cfg.hemiSky);
    hemiLight.groundColor.setHex(cfg.hemiGround);
    hemiLight.intensity = cfg.hemiIntensity;

    sunLight.color.setHex(cfg.sunColor);
    sunLight.intensity = cfg.sunIntensity;
    sunLight.position.copy(cfg.sunPos);

    ocean.material.color.setHex(cfg.waterColor);
    ocean.material.emissive.setHex(cfg.waterEmissive);

    clouds.material.color.setHex(cfg.cloudColor);
    clouds.material.emissive.setHex(cfg.cloudEmissive);

    baseStarOpacity = cfg.starOpacity;
    starfield.material.opacity = baseStarOpacity;
    starfield.points.visible = baseStarOpacity > 0.01;

    for (const cMat of skyIslands.crystalMaterials) {
      cMat.emissiveIntensity = cfg.crystalIntensity;
    }

    return name;
  }

  function setSkyPreset(indexOrName) {
    if (typeof indexOrName === 'string') {
      const idx = SKY_PRESETS.findIndex(
        (preset) => preset.toLowerCase() === indexOrName.trim().toLowerCase()
      );
      if (idx !== -1) {
        return applyPreset(idx);
      }
      return SKY_PRESETS[activePresetIndex];
    }
    if (typeof indexOrName === 'number' && Number.isFinite(indexOrName)) {
      return applyPreset(Math.floor(indexOrName));
    }
    return SKY_PRESETS[activePresetIndex];
  }

  function cycleSkyPreset() {
    return applyPreset(activePresetIndex + 1);
  }

  function getSkyPresetName() {
    return SKY_PRESETS[activePresetIndex];
  }

  function update(dt, elapsed = 0) {
    ocean.updateWaves(elapsed);
    clouds.updateClouds(dt, elapsed);

    if (starfield.points.visible) {
      starfield.points.rotation.y = elapsed * 0.004;
      starfield.material.opacity =
        baseStarOpacity * (0.9 + 0.1 * Math.sin(elapsed * 2.1));
    }
  }

  // Initialize default preset
  applyPreset(0);

  return {
    update,
    setSkyPreset,
    cycleSkyPreset,
    getSkyPresetName,
  };
}
