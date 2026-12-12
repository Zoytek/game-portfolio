// Pure mathematical terrain & sky-island definitions for Sky Racer.
// Zero external imports so Node.js tests and browser modules share one source of truth.

export const WATER_LEVEL = 0;
export const ISLAND_RADIUS = 95;

export const SKY_ISLANDS = [
  {
    id: 'sky-zephyr',
    name: 'Zephyr Isle',
    x: 44,
    y: 26,
    z: -32,
    radius: 13,
    thickness: 6.5,
  },
  {
    id: 'sky-solstice',
    name: 'Solstice Spire',
    x: -48,
    y: 33,
    z: -28,
    radius: 12,
    thickness: 7.0,
  },
  {
    id: 'sky-aether',
    name: 'Aether Perch',
    x: 38,
    y: 39,
    z: 46,
    radius: 11,
    thickness: 6.0,
  },
  {
    id: 'sky-celestia',
    name: 'Celestia Crown',
    x: -36,
    y: 45,
    z: 42,
    radius: 12.5,
    thickness: 7.5,
  },
];

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic, smooth terrain height function for the main island and surrounding ocean.
 * - Central peak reaches ~23.5 near (0, 0).
 * - Rolling hills across the island interior.
 * - Sandy shore slopes smoothly below WATER_LEVEL (0) past ISLAND_RADIUS (95) down to ~-8.
 */
export function getTerrainHeight(x, z) {
  const r = Math.hypot(x, z);

  // Broad central peak (~15.5 at origin) + secondary mountain dome
  const centralPeak = 15.5 * Math.exp(-(r * r) / (32 * 32));

  // Main island plateau that gently tapers toward ISLAND_RADIUS
  const islandMask = 1 - smoothstep(ISLAND_RADIUS * 0.55, ISLAND_RADIUS * 1.08, r);
  const basePlateau = 5.8 * islandMask;

  // Deterministic rolling hills & ridges (dampened near outer ocean)
  const hillEnvelope = 1 - smoothstep(ISLAND_RADIUS * 0.65, ISLAND_RADIUS * 1.12, r);
  const hills =
    (2.4 * Math.sin(x * 0.055 + 0.4) * Math.cos(z * 0.055 - 0.3) +
      1.6 * Math.sin((x * 0.7 - z * 0.7) * 0.085 + 1.1) +
      1.0 * Math.cos((x * 0.6 + z * 0.8) * 0.11 - 0.5) +
      0.5 * Math.sin(x * 0.17 + z * 0.14)) *
    hillEnvelope;

  // Gentle depression around spawn corridor (0, 22) so launch area is smooth and open
  const spawnDist = Math.hypot(x - 0, z - 22);
  const spawnFlatten = 1 - 0.35 * Math.exp(-(spawnDist * spawnDist) / (14 * 14));

  // Ocean seabed dropoff outside ISLAND_RADIUS down to ~-8
  const oceanDrop = -8.0 * smoothstep(ISLAND_RADIUS * 0.84, ISLAND_RADIUS * 1.42, r);

  // Subtle underwater undulation
  const seabedRipple =
    0.3 *
    Math.sin(x * 0.04) *
    Math.cos(z * 0.04) *
    smoothstep(ISLAND_RADIUS * 0.9, ISLAND_RADIUS * 1.35, r);

  return centralPeak + basePlateau + hills * spawnFlatten + oceanDrop + seabedRipple;
}

/**
 * Resolves the highest valid supporting surface at (x, z) for an object at currentY.
 * Checks both main island terrain/water and all 4 floating SKY_ISLANDS.
 */
export function getSurfaceInfo(x, z, currentY = Infinity) {
  const terrainHeight = getTerrainHeight(x, z);

  // Check floating sky islands first; choose highest valid one above terrain
  let bestIsland = null;
  for (const island of SKY_ISLANDS) {
    const dist = Math.hypot(x - island.x, z - island.z);
    if (dist <= island.radius && currentY >= island.y - 1.5) {
      if (!bestIsland || island.y > bestIsland.y) {
        bestIsland = island;
      }
    }
  }

  if (bestIsland && bestIsland.y >= terrainHeight) {
    return {
      height: bestIsland.y,
      surfaceType: 'sky_island',
      island: bestIsland,
    };
  }

  if (terrainHeight <= WATER_LEVEL) {
    return {
      height: WATER_LEVEL,
      surfaceType: 'water',
      island: null,
    };
  }

  return {
    height: terrainHeight,
    surfaceType: 'terrain',
    island: null,
  };
}

/**
 * Convenience wrapper returning only the resolved surface height.
 */
export function getGroundHeight(x, z, currentY = Infinity) {
  return getSurfaceInfo(x, z, currentY).height;
}

/**
 * Computes the unit-length upward-facing terrain normal at (x, z) via central finite differences.
 */
export function getTerrainNormal(x, z) {
  const eps = 0.25;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);

  const nx = (hL - hR) / (2 * eps);
  const ny = 1;
  const nz = (hD - hU) / (2 * eps);
  const len = Math.hypot(nx, ny, nz) || 1;

  return {
    x: nx / len,
    y: ny / len,
    z: nz / len,
  };
}

const MAIN_ISLAND_EMERALD_SPOTS = [
  { id: 'emerald-summit', x: 0, z: -2, location: 'Main Island - Summit Peak' },
  { id: 'emerald-east-ridge', x: 46, z: 8, location: 'Main Island - Sunlit Ridge' },
  { id: 'emerald-west-meadow', x: -50, z: 14, location: 'Main Island - Emerald Meadow' },
  { id: 'emerald-north-bluff', x: 8, z: -56, location: 'Main Island - Northern Bluff' },
];

/**
 * Returns 8 distinct emerald positions:
 * - 4 on scenic spots of the main island (each at getTerrainHeight(x, z) + 2.2)
 * - 4 on the 4 sky islands (one per sky island at island.y + 2.2)
 */
export function getEmeraldPositions() {
  const mainEmeralds = MAIN_ISLAND_EMERALD_SPOTS.map((spot) => ({
    id: spot.id,
    x: spot.x,
    y: getTerrainHeight(spot.x, spot.z) + 2.2,
    z: spot.z,
    location: spot.location,
  }));

  const skyEmeralds = SKY_ISLANDS.map((island) => ({
    id: `emerald-${island.id}`,
    x: island.x,
    y: island.y + 2.2,
    z: island.z,
    location: `Sky Island - ${island.name}`,
  }));

  return [...mainEmeralds, ...skyEmeralds];
}
