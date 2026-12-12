import * as THREE from 'three';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createGameplay } from './gameplay.js';

const container = document.getElementById('canvas-container');

// Renderer setup
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// Scene & Camera
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  62,
  window.innerWidth / window.innerHeight,
  0.2,
  1200
);

// Wire core subsystems
const world = createWorld(scene);
const player = createPlayer(scene, camera, renderer.domElement);
const gameplay = createGameplay(scene);

// Expose for live inspection and testing
window.__SKY_RACER__ = { world, player, gameplay, scene, camera, renderer };

// HUD Elements
const emeraldCounterEl = document.getElementById('emerald-counter');
const emeraldPips = Array.from(document.querySelectorAll('#emerald-pips .emerald-pip'));
const speedEl = document.getElementById('hud-speed');
const altitudeEl = document.getElementById('hud-altitude');
const boostPctEl = document.getElementById('hud-boost-pct');
const boostFillEl = document.getElementById('hud-boost-fill');
const flightStatusEl = document.getElementById('flight-status');

const skyPresetBtn = document.getElementById('sky-preset-btn');
const skyPresetLabelEl = document.getElementById('sky-preset-label');
const skyPresetDotEl = document.getElementById('sky-preset-dot');

const cameraModeBtn = document.getElementById('camera-mode-btn');
const cameraModeLabelEl = document.getElementById('camera-mode-label');

const toastEl = document.getElementById('emerald-toast');
const victoryOverlayEl = document.getElementById('victory-overlay');
const victoryTimeEl = document.getElementById('victory-time');
const playAgainBtn = document.getElementById('play-again-btn');

// HUD state caches to avoid redundant DOM writes
let lastSkyName = '';
let lastCameraMode = '';
let lastEmeraldText = '';
let lastSpeedText = '';
let lastAltText = '';
let lastBoostPctText = '';
let lastStatusText = '';
let lastStatusClass = '';
let toastTimer = 0;

let runElapsed = 0;
let victoryShown = false;

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function updateSkyHud(presetName) {
  if (!presetName || presetName === lastSkyName) return;
  lastSkyName = presetName;
  skyPresetLabelEl.textContent = presetName;

  skyPresetDotEl.classList.remove('daylight', 'sunset', 'starlight');
  const lower = presetName.toLowerCase();
  if (lower.includes('sunset')) {
    skyPresetDotEl.classList.add('sunset');
  } else if (lower.includes('star')) {
    skyPresetDotEl.classList.add('starlight');
  } else {
    skyPresetDotEl.classList.add('daylight');
  }
}

function updateCameraHud(mode) {
  if (!mode || mode === lastCameraMode) return;
  lastCameraMode = mode;
  cameraModeLabelEl.textContent = mode;
}

function updateEmeraldHud(collected, total) {
  const text = `${collected} / ${total}`;
  if (text !== lastEmeraldText) {
    lastEmeraldText = text;
    emeraldCounterEl.textContent = text;
    emeraldPips.forEach((pip, index) => {
      pip.classList.toggle('collected', index < collected);
    });
  }
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('visible');
  toastTimer = 2.6;
}

function showVictory() {
  victoryShown = true;
  victoryTimeEl.textContent = formatTime(runElapsed);
  victoryOverlayEl.classList.add('visible');
  victoryOverlayEl.setAttribute('aria-hidden', 'false');
}

function hideVictory() {
  victoryShown = false;
  victoryOverlayEl.classList.remove('visible');
  victoryOverlayEl.setAttribute('aria-hidden', 'true');
}

// Interactive bindings
function handleCycleSky() {
  const nextName = world.cycleSkyPreset();
  updateSkyHud(nextName);
}

function handleToggleCamera() {
  const nextMode = player.toggleCameraMode();
  updateCameraHud(nextMode);
}

skyPresetBtn.addEventListener('click', () => {
  handleCycleSky();
  skyPresetBtn.blur();
});

cameraModeBtn.addEventListener('click', () => {
  handleToggleCamera();
  cameraModeBtn.blur();
});

playAgainBtn.addEventListener('click', () => {
  gameplay.reset();
  runElapsed = 0;
  hideVictory();
  updateEmeraldHud(0, gameplay.getProgress().total);
  playAgainBtn.blur();
});

window.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  const tag = event.target && event.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  if (event.key === 't' || event.key === 'T') {
    handleCycleSky();
  }
});

// Resize handling
window.addEventListener('resize', () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
});

// Initialize HUD values immediately
updateSkyHud(world.getSkyPresetName());
updateCameraHud(player.getState().cameraMode);
const initialProgress = gameplay.getProgress();
updateEmeraldHud(initialProgress.collected, initialProgress.total);

// Main animation loop
let lastFrameTime = performance.now();
let elapsed = 0;

function animate(now) {
  requestAnimationFrame(animate);

  const rawDt = (now - lastFrameTime) / 1000;
  lastFrameTime = now;
  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
  elapsed += dt;

  if (!victoryShown) {
    runElapsed += dt;
  }

  world.update(dt, elapsed);
  player.update(dt, elapsed);

  const playerPos = player.getPosition();
  const state = player.getState();
  const gp = gameplay.update(dt, elapsed, playerPos);

  // Sync HUD
  updateSkyHud(world.getSkyPresetName());
  updateCameraHud(state.cameraMode);
  updateEmeraldHud(gp.collected, gp.total);

  const speedText = String(Math.round(state.speed || 0));
  if (speedText !== lastSpeedText) {
    lastSpeedText = speedText;
    speedEl.textContent = speedText;
  }

  const altText = String(Math.max(0, Math.round(state.altitude || 0)));
  if (altText !== lastAltText) {
    lastAltText = altText;
    altitudeEl.textContent = altText;
  }

  const boostVal = Math.max(0, Math.min(100, state.boostEnergy ?? 100));
  const boostPctText = `${Math.round(boostVal)}%`;
  if (boostPctText !== lastBoostPctText) {
    lastBoostPctText = boostPctText;
    boostPctEl.textContent = boostPctText;
  }
  boostFillEl.style.width = `${boostVal.toFixed(1)}%`;
  boostFillEl.classList.toggle('active', Boolean(state.isBoosting));

  let statusText = 'Grounded';
  let statusClass = 'flight-badge';
  if (state.isBoosting) {
    statusText = 'Boosting';
    statusClass = 'flight-badge boosting';
  } else if (state.onSkyIsland) {
    statusText = 'Sky Island';
    statusClass = 'flight-badge sky-island';
  } else if (state.isGliding) {
    statusText = 'Gliding';
    statusClass = 'flight-badge gliding';
  } else if (!state.isGrounded) {
    statusText = 'Airborne';
    statusClass = 'flight-badge gliding';
  }

  if (statusText !== lastStatusText || statusClass !== lastStatusClass) {
    lastStatusText = statusText;
    lastStatusClass = statusClass;
    flightStatusEl.textContent = statusText;
    flightStatusEl.className = statusClass;
  }

  if (gp.justCollected) {
    const loc = gp.justCollectedLocation ? ` · ${gp.justCollectedLocation}` : '';
    showToast(`Emerald ${gp.collected}/${gp.total}${loc}`);
  }

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) {
      toastEl.classList.remove('visible');
    }
  }

  if (gp.allCollected && !victoryShown) {
    showVictory();
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
