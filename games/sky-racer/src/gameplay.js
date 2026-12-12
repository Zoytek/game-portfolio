import * as THREE from 'three';
import { getEmeraldPositions } from './terrain_math.js';

const COLLECTION_RADIUS = 3.25;
const CHIME_FREQUENCIES = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  783.99, // G5
  880.0,  // A5
  987.77, // B5
  1046.5, // C6
];

const VICTORY_CHORD = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];

/**
 * Procedural Web Audio synthesizer for emerald chimes and victory fanfare.
 * Lazily creates/resumes AudioContext only after a user gesture to avoid browser autoplay warnings.
 */
function createSoundEngine() {
  let ctx = null;
  let unlocked = false;

  function unlock() {
    unlocked = true;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!ctx) {
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore audio errors on restricted environments
    }
  }

  const gestureEvents = ['pointerdown', 'keydown', 'touchstart'];
  for (const evt of gestureEvents) {
    window.addEventListener(evt, unlock, { passive: true });
  }

  function ensureContext() {
    if (!unlocked) return null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!ctx) {
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx.state === 'running' ? ctx : null;
    } catch {
      return null;
    }
  }

  function playNote(audioCtx, freq, startTime, duration, volume, type = 'triangle') {
    const osc = audioCtx.createOscillator();
    const harmonic = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const harmonicGain = audioCtx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(freq * 2, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    harmonicGain.gain.setValueAtTime(0.0001, startTime);
    harmonicGain.gain.exponentialRampToValueAtTime(volume * 0.35, startTime + 0.01);
    harmonicGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.7);

    osc.connect(gain);
    harmonic.connect(harmonicGain);
    harmonicGain.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(startTime);
    harmonic.start(startTime);
    osc.stop(startTime + duration + 0.03);
    harmonic.stop(startTime + duration + 0.03);
  }

  function playEmeraldChime(collectedCount) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const idx = Math.max(0, Math.min(CHIME_FREQUENCIES.length - 1, collectedCount - 1));
    const baseFreq = CHIME_FREQUENCIES[idx];

    playNote(audioCtx, baseFreq, now, 0.45, 0.16, 'triangle');
    playNote(audioCtx, baseFreq * 1.5, now + 0.055, 0.42, 0.1, 'sine');
  }

  function playVictoryFanfare() {
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    VICTORY_CHORD.forEach((freq, i) => {
      const t = now + i * 0.075;
      playNote(audioCtx, freq, t, 1.15, 0.13, 'triangle');
    });
  }

  function dispose() {
    for (const evt of gestureEvents) {
      window.removeEventListener(evt, unlock);
    }
    if (ctx && typeof ctx.close === 'function') {
      ctx.close().catch(() => {});
    }
  }

  return { playEmeraldChime, playVictoryFanfare, dispose };
}

/**
 * Creates the emerald collectibles, beacon halos, burst particles, and procedural chime audio.
 */
export function createGameplay(scene) {
  const root = new THREE.Group();
  root.name = 'GameplayRoot';
  scene.add(root);

  const sound = createSoundEngine();
  const positions = getEmeraldPositions();

  // Shared geometries & materials for crisp rendering and low draw overhead
  const crystalGeo = new THREE.OctahedronGeometry(0.95, 0);
  crystalGeo.scale(0.76, 1.48, 0.76);

  const coreGeo = new THREE.OctahedronGeometry(0.55, 0);
  coreGeo.scale(0.75, 1.45, 0.75);

  const haloGeo = new THREE.TorusGeometry(1.6, 0.065, 10, 36);
  const outerHaloGeo = new THREE.TorusGeometry(2.05, 0.035, 8, 36);

  const beaconHeight = 28;
  const beaconGeo = new THREE.CylinderGeometry(0.16, 0.62, beaconHeight, 12, 1, true);
  beaconGeo.translate(0, beaconHeight * 0.5, 0);

  const glowSphereGeo = new THREE.SphereGeometry(1.35, 16, 16);

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x18ff92,
    emissive: 0x00c86a,
    emissiveIntensity: 0.95,
    roughness: 0.12,
    metalness: 0.18,
    flatShading: true,
  });

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xc8ffea,
    transparent: true,
    opacity: 0.85,
  });

  const haloMat = new THREE.MeshBasicMaterial({
    color: 0x42ffb0,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const outerHaloMat = new THREE.MeshBasicMaterial({
    color: 0x9effd4,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const glowSphereMat = new THREE.MeshBasicMaterial({
    color: 0x1eff9a,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const emeralds = positions.map((pos, index) => {
    const group = new THREE.Group();
    group.name = `Emerald_${pos.id}`;
    group.position.set(pos.x, pos.y, pos.z);

    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.castShadow = true;
    group.add(crystal);

    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);

    const glowSphere = new THREE.Mesh(glowSphereGeo, glowSphereMat);
    group.add(glowSphere);

    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = Math.PI * 0.38;
    group.add(halo);

    const outerHalo = new THREE.Mesh(outerHaloGeo, outerHaloMat);
    outerHalo.rotation.x = -Math.PI * 0.34;
    outerHalo.rotation.y = Math.PI * 0.25;
    group.add(outerHalo);

    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x2effa4,
      transparent: true,
      opacity: 0.17,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.y = -1.2;
    group.add(beacon);

    root.add(group);

    return {
      id: pos.id,
      location: pos.location,
      basePosition: new THREE.Vector3(pos.x, pos.y, pos.z),
      phase: index * 0.9,
      collected: false,
      group,
      crystal,
      core,
      halo,
      outerHalo,
      beacon,
      beaconMat,
    };
  });

  // Collection burst particles
  const particleGeo = new THREE.OctahedronGeometry(0.24, 0);
  const bursts = [];

  function spawnBurst(origin) {
    const count = 26;
    const burstGroup = new THREE.Group();
    burstGroup.position.copy(origin);
    root.add(burstGroup);

    const particles = [];
    for (let i = 0; i < count; i++) {
      const isGold = i % 4 === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isGold ? 0xffe875 : 0x2effa4,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(particleGeo, mat);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 5 + Math.random() * 11;

      const velocity = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed * 0.85 + 4.2,
        Math.sin(phi) * Math.sin(theta) * speed
      );

      const spin = new THREE.Vector3(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10
      );

      const scale = 0.65 + Math.random() * 0.9;
      mesh.scale.setScalar(scale);
      burstGroup.add(mesh);

      particles.push({ mesh, mat, velocity, spin, initialScale: scale });
    }

    bursts.push({
      group: burstGroup,
      particles,
      age: 0,
      duration: 0.95,
    });
  }

  function clearBursts() {
    for (const burst of bursts) {
      root.remove(burst.group);
      for (const p of burst.particles) {
        p.mat.dispose();
      }
    }
    bursts.length = 0;
  }

  let collectedCount = 0;
  const totalCount = emeralds.length;

  function update(dt, elapsed, playerPos) {
    let justCollected = false;
    let justCollectedLocation = null;

    for (const item of emeralds) {
      if (item.collected) continue;

      const bob = Math.sin(elapsed * 2.2 + item.phase) * 0.45;
      item.group.position.set(
        item.basePosition.x,
        item.basePosition.y + bob,
        item.basePosition.z
      );

      item.crystal.rotation.y = elapsed * 1.65 + item.phase;
      item.core.rotation.y = -elapsed * 2.1 + item.phase;
      item.halo.rotation.z = elapsed * 1.4 + item.phase;
      item.outerHalo.rotation.z = -elapsed * 1.05 + item.phase;
      item.beaconMat.opacity = 0.13 + 0.06 * Math.sin(elapsed * 2.8 + item.phase);

      if (playerPos) {
        const dx = playerPos.x - item.group.position.x;
        const dy = playerPos.y - item.group.position.y;
        const dz = playerPos.z - item.group.position.z;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (distSq <= COLLECTION_RADIUS * COLLECTION_RADIUS) {
          item.collected = true;
          item.group.visible = false;
          collectedCount += 1;
          justCollected = true;
          justCollectedLocation = item.location;

          spawnBurst(item.group.position);

          if (collectedCount >= totalCount) {
            sound.playVictoryFanfare();
          } else {
            sound.playEmeraldChime(collectedCount);
          }
        }
      }
    }

    // Animate active burst particles
    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i];
      burst.age += dt;
      const t = Math.min(1, burst.age / burst.duration);

      if (t >= 1) {
        root.remove(burst.group);
        for (const p of burst.particles) {
          p.mat.dispose();
        }
        bursts.splice(i, 1);
        continue;
      }

      const fade = 1 - t * t;
      for (const p of burst.particles) {
        p.velocity.y -= 13.5 * dt;
        p.velocity.multiplyScalar(Math.max(0, 1 - 1.6 * dt));
        p.mesh.position.addScaledVector(p.velocity, dt);
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;
        p.mesh.rotation.z += p.spin.z * dt;
        p.mesh.scale.setScalar(Math.max(0.01, p.initialScale * fade));
        p.mat.opacity = fade;
      }
    }

    return {
      collected: collectedCount,
      total: totalCount,
      justCollected,
      allCollected: collectedCount >= totalCount,
      justCollectedLocation,
    };
  }

  function reset() {
    collectedCount = 0;
    clearBursts();
    for (const item of emeralds) {
      item.collected = false;
      item.group.visible = true;
      item.group.position.copy(item.basePosition);
    }
  }

  function getProgress() {
    return {
      collected: collectedCount,
      total: totalCount,
      allCollected: collectedCount >= totalCount,
    };
  }

  function dispose() {
    clearBursts();
    sound.dispose();
    crystalGeo.dispose();
    coreGeo.dispose();
    haloGeo.dispose();
    outerHaloGeo.dispose();
    beaconGeo.dispose();
    glowSphereGeo.dispose();
    particleGeo.dispose();
    crystalMat.dispose();
    coreMat.dispose();
    haloMat.dispose();
    outerHaloMat.dispose();
    glowSphereMat.dispose();
    for (const item of emeralds) {
      item.beaconMat.dispose();
    }
    scene.remove(root);
  }

  return {
    update,
    reset,
    getProgress,
    dispose,
  };
}
