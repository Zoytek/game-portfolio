import * as THREE from 'three';
import {
  WATER_LEVEL,
  ISLAND_RADIUS,
  getTerrainHeight,
  getSurfaceInfo,
  getTerrainNormal,
} from './terrain_math.js';

const RIDE_HEIGHT = 0.9;
const GRAVITY = 30.0;
const GLIDE_GRAVITY = 7.5;
const JUMP_VELOCITY = 15.5;
const GROUND_MAX_SPEED = 22.0;
const GROUND_BOOST_SPEED = 35.0;
const GLIDE_MIN_SPEED = 14.0;
const GLIDE_CRUISE_SPEED = 24.0;
const GLIDE_BOOST_SPEED = 39.0;
const GLIDE_MAX_SINK = -2.6;
const GLIDE_BOOST_CLIMB = 13.5;
const TURN_SPEED_GROUND = 2.55;
const TURN_SPEED_AIR = 1.95;
const BOOST_DRAIN_RATE = 26.0;
const BOOST_RECHARGE_AIR = 18.0;
const BOOST_RECHARGE_GROUND = 34.0;
const BASE_FOV = 62;
const BOOST_FOV = 74;
const MAX_WORLD_RADIUS = ISLAND_RADIUS + 125;

/**
 * Builds the 3D sleek Sky Racer glider mesh.
 * Local forward is -Z, up is +Y, right is +X.
 */
function buildGliderMesh() {
  const visualGroup = new THREE.Group();

  // Materials
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.28,
    metalness: 0.35,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xff5a36,
    roughness: 0.32,
    metalness: 0.25,
  });

  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xffc43d,
    roughness: 0.25,
    metalness: 0.65,
  });

  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0b4f6c,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.75,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.7,
  });

  const thrusterCoreMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.2,
  });

  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Main fuselage (cylinder tapered front to back)
  const fuselageGeo = new THREE.CylinderGeometry(0.18, 0.38, 2.7, 10);
  fuselageGeo.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, bodyMat);
  fuselage.scale.set(1.15, 0.72, 1.0);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  visualGroup.add(fuselage);

  // Nose cone pointing toward -Z
  const noseGeo = new THREE.ConeGeometry(0.2, 1.15, 10);
  noseGeo.rotateX(-Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, accentMat);
  nose.scale.set(1.12, 0.7, 1.0);
  nose.position.set(0, 0, -1.9);
  nose.castShadow = true;
  visualGroup.add(nose);

  // Cockpit canopy
  const canopyGeo = new THREE.SphereGeometry(0.32, 12, 10);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.scale.set(0.88, 0.62, 1.95);
  canopy.position.set(0, 0.2, -0.45);
  canopy.castShadow = true;
  visualGroup.add(canopy);

  // Swept main wings (left & right)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.55);
  wingShape.lineTo(2.45, -0.42);
  wingShape.lineTo(2.45, -0.78);
  wingShape.lineTo(0, -0.45);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  wingGeo.rotateX(-Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeo, accentMat);
  rightWing.position.set(0.22, -0.02, 0.15);
  rightWing.rotation.z = 0.05;
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  visualGroup.add(rightWing);

  const leftWing = new THREE.Mesh(wingGeo, accentMat);
  leftWing.scale.x = -1;
  leftWing.position.set(-0.22, -0.02, 0.15);
  leftWing.rotation.z = -0.05;
  leftWing.castShadow = true;
  leftWing.receiveShadow = true;
  visualGroup.add(leftWing);

  // Gold wing stripes & upturned winglets
  const stripeGeo = new THREE.BoxGeometry(1.55, 0.095, 0.16);
  const rightStripe = new THREE.Mesh(stripeGeo, goldTrimMat);
  rightStripe.position.set(1.22, 0.03, 0.44);
  rightStripe.rotation.y = -0.37;
  rightStripe.rotation.z = 0.05;
  visualGroup.add(rightStripe);

  const leftStripe = new THREE.Mesh(stripeGeo, goldTrimMat);
  leftStripe.position.set(-1.22, 0.03, 0.44);
  leftStripe.rotation.y = 0.37;
  leftStripe.rotation.z = -0.05;
  visualGroup.add(leftStripe);

  const wingletGeo = new THREE.BoxGeometry(0.07, 0.44, 0.46);
  const rightWinglet = new THREE.Mesh(wingletGeo, bodyMat);
  rightWinglet.position.set(2.65, 0.24, 0.72);
  rightWinglet.rotation.z = -0.22;
  rightWinglet.castShadow = true;
  visualGroup.add(rightWinglet);

  const leftWinglet = new THREE.Mesh(wingletGeo, bodyMat);
  leftWinglet.position.set(-2.65, 0.24, 0.72);
  leftWinglet.rotation.z = 0.22;
  leftWinglet.castShadow = true;
  visualGroup.add(leftWinglet);

  // Twin V-tail fins
  const tailFinGeo = new THREE.BoxGeometry(0.06, 0.68, 0.62);
  const rightTail = new THREE.Mesh(tailFinGeo, goldTrimMat);
  rightTail.position.set(0.38, 0.32, 1.05);
  rightTail.rotation.z = -0.52;
  rightTail.rotation.y = -0.1;
  rightTail.castShadow = true;
  visualGroup.add(rightTail);

  const leftTail = new THREE.Mesh(tailFinGeo, goldTrimMat);
  leftTail.position.set(-0.38, 0.32, 1.05);
  leftTail.rotation.z = 0.52;
  leftTail.rotation.y = 0.1;
  leftTail.castShadow = true;
  visualGroup.add(leftTail);

  // Twin rear boost thrusters
  const nozzleGeo = new THREE.CylinderGeometry(0.14, 0.19, 0.42, 10);
  nozzleGeo.rotateX(Math.PI / 2);

  const coreGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.1, 10);
  coreGeo.rotateX(Math.PI / 2);

  const flameGeo = new THREE.ConeGeometry(0.13, 1.15, 8);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.575);

  const flames = [];
  for (const side of [-1, 1]) {
    const xOff = side * 0.24;

    const nozzle = new THREE.Mesh(nozzleGeo, darkMetalMat);
    nozzle.position.set(xOff, -0.02, 1.32);
    nozzle.castShadow = true;
    visualGroup.add(nozzle);

    const core = new THREE.Mesh(coreGeo, thrusterCoreMat);
    core.position.set(xOff, -0.02, 1.5);
    visualGroup.add(core);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(xOff, -0.02, 1.52);
    visualGroup.add(flame);
    flames.push(flame);
  }

  // Subtle thruster point light
  const thrusterLight = new THREE.PointLight(0x38bdf8, 1.2, 9);
  thrusterLight.position.set(0, 0.05, 1.85);
  visualGroup.add(thrusterLight);

  return {
    visualGroup,
    thrusterCoreMat,
    flameMat,
    flames,
    thrusterLight,
  };
}

/**
 * Clamp camera Y safely above both ocean water level and local terrain height.
 */
function clampCameraHeight(cameraPos) {
  const terrainY = getTerrainHeight(cameraPos.x, cameraPos.z);
  const minY = Math.max(WATER_LEVEL + 1.5, terrainY + 1.8);
  if (cameraPos.y < minY) {
    cameraPos.y = minY;
  }
}

export function createPlayer(scene, camera, domElement) {
  const playerGroup = new THREE.Group();
  const {
    visualGroup,
    thrusterCoreMat,
    flameMat,
    flames,
    thrusterLight,
  } = buildGliderMesh();

  playerGroup.add(visualGroup);
  scene.add(playerGroup);

  // Spawn on main island facing the center peak (0, y, 0)
  const spawnX = 0;
  const spawnZ = 22;
  const spawnGroundY = Math.max(WATER_LEVEL + 1.0, getTerrainHeight(spawnX, spawnZ));
  playerGroup.position.set(spawnX, spawnGroundY + RIDE_HEIGHT + 0.1, spawnZ);

  // Physics & movement state
  let yaw = 0; // 0 faces -Z (toward central peak at 0, 0)
  const velocity = new THREE.Vector3(0, 0, 0);
  let isGrounded = true;
  let isGliding = false;
  let isBoosting = false;
  let onSkyIsland = false;
  let boostEnergy = 100;
  let boostLockout = false;
  let spaceHeldSinceJump = false;

  // Visual orientation smoothing
  let visualPitch = 0;
  let visualRoll = 0;

  // Camera state
  let cameraMode = 'Follow'; // 'Follow' | 'Orbit'
  const camLookTarget = new THREE.Vector3();
  const desiredCamPos = new THREE.Vector3();
  let orbitYaw = 0;
  let orbitPitch = 0.34;
  let orbitDistance = 13.0;
  let isPointerDragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;

  // Initialize camera immediately behind spawn facing the center peak
  camera.fov = BASE_FOV;
  camera.updateProjectionMatrix();
  camera.position.set(spawnX, spawnGroundY + 5.2, spawnZ + 12.5);
  clampCameraHeight(camera.position);
  camLookTarget.set(spawnX, spawnGroundY + 2.2, spawnZ - 6);
  camera.lookAt(camLookTarget);

  // Input tracking
  const keys = Object.create(null);

  function toggleCameraMode() {
    if (cameraMode === 'Follow') {
      cameraMode = 'Orbit';
      // Initialize orbit angles from current camera offset so switching is seamless
      const dx = camera.position.x - playerGroup.position.x;
      const dy = camera.position.y - playerGroup.position.y;
      const dz = camera.position.z - playerGroup.position.z;
      const dist = Math.max(6, Math.min(32, Math.hypot(dx, dy, dz)));
      orbitDistance = dist;
      orbitYaw = Math.atan2(dx, dz);
      orbitPitch = Math.max(0.08, Math.min(1.25, Math.asin(Math.max(-0.95, Math.min(0.95, dy / dist)))));
    } else {
      cameraMode = 'Follow';
    }
    return cameraMode;
  }

  function isTextInputFocused() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
  }

  function onKeyDown(e) {
    if (isTextInputFocused()) return;

    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    const wasDown = !!keys[code];
    keys[code] = true;

    if (!wasDown && !e.repeat) {
      if (code === 'KeyC') {
        toggleCameraMode();
      } else if (code === 'Space') {
        if (isGrounded) {
          // Jump!
          velocity.y = JUMP_VELOCITY;
          isGrounded = false;
          onSkyIsland = false;
          isGliding = false;
          spaceHeldSinceJump = true;
        } else {
          // Tap Space in mid-air toggles glide cleanly
          isGliding = !isGliding;
          spaceHeldSinceJump = false;
          if (isGliding && velocity.y < -4) {
            velocity.y = Math.max(velocity.y, -2.0);
          }
        }
      }
    }
  }

  function onKeyUp(e) {
    const code = e.code;
    keys[code] = false;
    if (code === 'Space') {
      spaceHeldSinceJump = false;
    }
  }

  function onBlur() {
    for (const k in keys) {
      keys[k] = false;
    }
    isPointerDragging = false;
    spaceHeldSinceJump = false;
  }

  function onPointerDown(e) {
    if (cameraMode !== 'Orbit') return;
    if (e.button !== 0 && e.button !== 2) return;
    isPointerDragging = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  }

  function onPointerMove(e) {
    if (!isPointerDragging || cameraMode !== 'Orbit') return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;

    orbitYaw -= dx * 0.0065;
    orbitPitch = Math.max(0.06, Math.min(1.32, orbitPitch + dy * 0.0055));
  }

  function onPointerUp() {
    isPointerDragging = false;
  }

  function onWheel(e) {
    if (cameraMode !== 'Orbit') return;
    e.preventDefault();
    orbitDistance = Math.max(6.0, Math.min(34.0, orbitDistance + e.deltaY * 0.012));
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  if (domElement) {
    domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    domElement.addEventListener('wheel', onWheel, { passive: false });
  }

  // Scratch vectors to avoid per-frame GC churn
  const forwardVec = new THREE.Vector3();

  function update(dt, elapsed = 0) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.05);
    if (safeDt <= 0) return;

    const moveForward = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const turnInput = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
    const wantBoost = !!(keys.ShiftLeft || keys.ShiftRight);
    const spaceHeld = !!keys.Space;

    // If player held Space from a jump, automatically open wings as they near apex
    if (!isGrounded && spaceHeld && spaceHeldSinceJump && !isGliding && velocity.y <= 3.5) {
      isGliding = true;
    }

    // Boost energy management
    if (wantBoost && !boostLockout && boostEnergy > 0.5) {
      isBoosting = true;
      boostEnergy = Math.max(0, boostEnergy - BOOST_DRAIN_RATE * safeDt);
      if (boostEnergy <= 0.1) {
        boostLockout = true;
        isBoosting = false;
      }
    } else {
      isBoosting = false;
      const recharge = isGrounded ? BOOST_RECHARGE_GROUND : BOOST_RECHARGE_AIR;
      boostEnergy = Math.min(100, boostEnergy + recharge * safeDt);
      if (boostLockout && boostEnergy >= 18) {
        boostLockout = false;
      }
    }

    // Steering
    const turnRate = isGrounded ? TURN_SPEED_GROUND : TURN_SPEED_AIR;
    yaw += turnInput * turnRate * safeDt;

    // Forward direction vector in XZ plane (-Z when yaw = 0)
    forwardVec.set(-Math.sin(yaw), 0, -Math.cos(yaw));

    // Current signed forward speed
    let horizSpeed = Math.hypot(velocity.x, velocity.z);

    if (isGrounded) {
      const targetMaxSpeed = isBoosting ? GROUND_BOOST_SPEED : GROUND_MAX_SPEED;
      const accel = isBoosting ? 54.0 : 34.0;

      if (moveForward !== 0) {
        velocity.x += forwardVec.x * moveForward * accel * safeDt;
        velocity.z += forwardVec.z * moveForward * accel * safeDt;
      } else if (isBoosting) {
        // Boosting without W still surges forward
        velocity.x += forwardVec.x * accel * 0.9 * safeDt;
        velocity.z += forwardVec.z * accel * 0.9 * safeDt;
      }

      // Ground friction & alignment toward heading
      const drag = Math.exp(-3.4 * safeDt);
      velocity.x *= drag;
      velocity.z *= drag;

      // Steer existing momentum smoothly toward facing direction
      const curForwardDot = velocity.x * forwardVec.x + velocity.z * forwardVec.z;
      const alignBlend = 1 - Math.exp(-7.5 * safeDt);
      velocity.x = THREE.MathUtils.lerp(velocity.x, forwardVec.x * curForwardDot, alignBlend);
      velocity.z = THREE.MathUtils.lerp(velocity.z, forwardVec.z * curForwardDot, alignBlend);

      horizSpeed = Math.hypot(velocity.x, velocity.z);
      if (horizSpeed > targetMaxSpeed) {
        const scale = targetMaxSpeed / horizSpeed;
        velocity.x *= scale;
        velocity.z *= scale;
      }
    } else if (isGliding) {
      // Smooth soaring physics with forward lift and boost thermal climb
      let targetAirSpeed = GLIDE_CRUISE_SPEED;
      if (isBoosting) {
        targetAirSpeed = GLIDE_BOOST_SPEED;
      } else if (moveForward > 0) {
        targetAirSpeed = GLIDE_CRUISE_SPEED + 5.5;
      } else if (moveForward < 0) {
        targetAirSpeed = GLIDE_MIN_SPEED;
      }

      const currentSpeed = Math.max(GLIDE_MIN_SPEED * 0.75, Math.hypot(velocity.x, velocity.z));
      const newSpeed = THREE.MathUtils.lerp(currentSpeed, targetAirSpeed, 1 - Math.exp(-3.2 * safeDt));

      // Redirect horizontal velocity cleanly along the glider nose
      const steerBlend = 1 - Math.exp(-5.5 * safeDt);
      const targetVx = forwardVec.x * newSpeed;
      const targetVz = forwardVec.z * newSpeed;
      velocity.x = THREE.MathUtils.lerp(velocity.x, targetVx, steerBlend);
      velocity.z = THREE.MathUtils.lerp(velocity.z, targetVz, steerBlend);

      // Vertical glide lift + boost climb so all 4 sky islands are reachable
      if (isBoosting) {
        // Strong, smooth upward boost climb
        const targetClimb = moveForward < 0 ? GLIDE_BOOST_CLIMB * 1.15 : GLIDE_BOOST_CLIMB;
        velocity.y = THREE.MathUtils.lerp(velocity.y, targetClimb, 1 - Math.exp(-4.8 * safeDt));
      } else {
        // Gentle glide descent; pitching back (S) flares for slower sink, holding Space gives gentle lift
        const desiredSink = moveForward < 0 ? -1.4 : moveForward > 0 ? -3.4 : GLIDE_MAX_SINK;
        if (velocity.y > desiredSink) {
          velocity.y -= GLIDE_GRAVITY * safeDt;
          if (velocity.y < desiredSink) velocity.y = desiredSink;
        } else {
          velocity.y = THREE.MathUtils.lerp(velocity.y, desiredSink, 1 - Math.exp(-4.5 * safeDt));
        }
      }
    } else {
      // Regular mid-air (post-jump before opening wings)
      const airAccel = isBoosting ? 32.0 : 18.0;
      if (moveForward !== 0) {
        velocity.x += forwardVec.x * moveForward * airAccel * safeDt;
        velocity.z += forwardVec.z * moveForward * airAccel * safeDt;
      } else if (isBoosting) {
        velocity.x += forwardVec.x * airAccel * 0.85 * safeDt;
        velocity.z += forwardVec.z * airAccel * 0.85 * safeDt;
      }

      const airMax = isBoosting ? GLIDE_BOOST_SPEED : GROUND_MAX_SPEED + 4;
      horizSpeed = Math.hypot(velocity.x, velocity.z);
      if (horizSpeed > airMax) {
        const scale = airMax / horizSpeed;
        velocity.x *= scale;
        velocity.z *= scale;
      }

      velocity.y -= GRAVITY * safeDt;
      if (isBoosting) {
        velocity.y += 12.0 * safeDt; // gentle boost lift even before gliding
      }
    }

    // Integrate position
    const prevY = playerGroup.position.y;
    playerGroup.position.x += velocity.x * safeDt;
    playerGroup.position.y += velocity.y * safeDt;
    playerGroup.position.z += velocity.z * safeDt;

    // Soft world boundary far out over the ocean so player never gets lost
    const radialDist = Math.hypot(playerGroup.position.x, playerGroup.position.z);
    if (radialDist > MAX_WORLD_RADIUS) {
      const pull = MAX_WORLD_RADIUS / radialDist;
      playerGroup.position.x *= pull;
      playerGroup.position.z *= pull;
      // Gently steer velocity inward
      const nx = playerGroup.position.x / MAX_WORLD_RADIUS;
      const nz = playerGroup.position.z / MAX_WORLD_RADIUS;
      const outwardDot = velocity.x * nx + velocity.z * nz;
      if (outwardDot > 0) {
        velocity.x -= nx * outwardDot * 1.3;
        velocity.z -= nz * outwardDot * 1.3;
      }
    }

    // Surface collision detection (main island terrain, 4 sky islands, and water)
    // Pass max(prevY, currentY) so fast descent doesn't tunnel through thin sky island lips
    const queryY = Math.max(prevY, playerGroup.position.y);
    const surface = getSurfaceInfo(playerGroup.position.x, playerGroup.position.z, queryY);
    const targetFloorY = surface.height + RIDE_HEIGHT;

    if (surface.surfaceType === 'water') {
      // Skim / bounce gently on water so player never sinks
      const waterFloor = WATER_LEVEL + RIDE_HEIGHT;
      if (playerGroup.position.y <= waterFloor) {
        playerGroup.position.y = waterFloor;
        if (velocity.y < -4.0) {
          velocity.y = Math.min(7.5, Math.abs(velocity.y) * 0.42 + 2.2);
          isGrounded = false;
        } else {
          velocity.y = 0;
          isGrounded = true;
        }
        isGliding = false;
        onSkyIsland = false;
        // Slight water skim drag
        velocity.x *= Math.exp(-1.1 * safeDt);
        velocity.z *= Math.exp(-1.1 * safeDt);
      } else {
        isGrounded = false;
        onSkyIsland = false;
      }
    } else if (playerGroup.position.y <= targetFloorY + (isGrounded ? 0.35 : 0.05) && velocity.y <= 0.5) {
      // Clean landing on terrain or sky island
      playerGroup.position.y = targetFloorY;
      velocity.y = 0;
      isGrounded = true;
      isGliding = false;
      onSkyIsland = surface.surfaceType === 'sky_island';
    } else {
      isGrounded = false;
      onSkyIsland = false;
    }

    // Update glider visual orientation (banking, pitch, hover bob)
    playerGroup.rotation.y = yaw;

    let targetRoll = 0;
    let targetPitch = 0;

    if (isGliding) {
      targetRoll = turnInput * 0.52;
      targetPitch = isBoosting ? 0.24 : moveForward > 0 ? -0.16 : moveForward < 0 ? 0.14 : -0.04;
    } else if (isGrounded) {
      targetRoll = turnInput * 0.14;
      if (!onSkyIsland && surface.surfaceType === 'terrain') {
        const normal = getTerrainNormal(playerGroup.position.x, playerGroup.position.z);
        // Project terrain slope along forward direction
        const slopePitch = -(normal.x * forwardVec.x + normal.z * forwardVec.z);
        targetPitch = THREE.MathUtils.clamp(slopePitch * 0.55, -0.35, 0.35);
      } else {
        targetPitch = 0;
      }
    } else {
      targetRoll = turnInput * 0.3;
      targetPitch = THREE.MathUtils.clamp(velocity.y * 0.025, -0.32, 0.38);
    }

    const orientBlend = 1 - Math.exp(-9.0 * safeDt);
    visualRoll = THREE.MathUtils.lerp(visualRoll, targetRoll, orientBlend);
    visualPitch = THREE.MathUtils.lerp(visualPitch, targetPitch, orientBlend);

    visualGroup.rotation.z = visualRoll;
    visualGroup.rotation.x = visualPitch;
    // Gentle hover bob when grounded or gliding
    visualGroup.position.y = Math.sin(elapsed * (isGliding ? 4.2 : 3.2)) * (isGliding ? 0.11 : 0.06);

    // Thruster glow & flame animation
    const speedRatio = Math.min(1, Math.hypot(velocity.x, velocity.z) / GLIDE_BOOST_SPEED);
    const pulse = 0.88 + Math.sin(elapsed * 32) * 0.12;
    const flameScaleZ = isBoosting
      ? (1.75 + speedRatio * 0.65) * pulse
      : isGliding
        ? (0.75 + speedRatio * 0.45) * pulse
        : (0.28 + speedRatio * 0.5) * pulse;
    const flameScaleXY = isBoosting ? 1.32 : isGliding ? 0.92 : 0.72;

    for (let i = 0; i < flames.length; i++) {
      flames[i].scale.set(flameScaleXY, flameScaleXY, flameScaleZ);
    }

    if (isBoosting) {
      thrusterCoreMat.emissive.setHex(0xff9f1c);
      thrusterCoreMat.emissiveIntensity = 2.8;
      flameMat.color.setHex(0xffbe55);
      flameMat.opacity = 0.92;
      thrusterLight.color.setHex(0xff9f1c);
      thrusterLight.intensity = 2.8;
    } else {
      thrusterCoreMat.emissive.setHex(0x0ea5e9);
      thrusterCoreMat.emissiveIntensity = isGliding ? 1.7 : 1.1;
      flameMat.color.setHex(0x7dd3fc);
      flameMat.opacity = isGliding ? 0.76 : 0.55;
      thrusterLight.color.setHex(0x38bdf8);
      thrusterLight.intensity = isGliding ? 1.5 : 0.9;
    }

    // Subtle FOV punch when boosting
    const targetFov = isBoosting ? BOOST_FOV : isGliding ? BASE_FOV + 4 : BASE_FOV;
    const nextFov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-6.5 * safeDt));
    if (Math.abs(nextFov - camera.fov) > 0.01) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }

    // Update camera
    if (cameraMode === 'Follow') {
      const followDist = isBoosting ? 13.6 : isGliding ? 12.6 : 11.2;
      const followHeight = isGliding ? 4.8 : 4.2;

      desiredCamPos.set(
        playerGroup.position.x - forwardVec.x * followDist,
        playerGroup.position.y + followHeight,
        playerGroup.position.z - forwardVec.z * followDist
      );
      clampCameraHeight(desiredCamPos);

      const camSmooth = 1 - Math.exp(-6.8 * safeDt);
      camera.position.lerp(desiredCamPos, camSmooth);
      clampCameraHeight(camera.position);

      const lookAhead = isGliding ? 7.5 : 5.0;
      camLookTarget.set(
        playerGroup.position.x + forwardVec.x * lookAhead,
        playerGroup.position.y + 1.1,
        playerGroup.position.z + forwardVec.z * lookAhead
      );
      camera.lookAt(camLookTarget);
    } else {
      // Orbit mode: pointer-drag orbit + scroll zoom around glider
      const cosPitch = Math.cos(orbitPitch);
      desiredCamPos.set(
        playerGroup.position.x + Math.sin(orbitYaw) * cosPitch * orbitDistance,
        playerGroup.position.y + Math.sin(orbitPitch) * orbitDistance + 1.2,
        playerGroup.position.z + Math.cos(orbitYaw) * cosPitch * orbitDistance
      );
      clampCameraHeight(desiredCamPos);

      const orbitSmooth = 1 - Math.exp(-14.0 * safeDt);
      camera.position.lerp(desiredCamPos, orbitSmooth);
      clampCameraHeight(camera.position);

      camLookTarget.set(
        playerGroup.position.x,
        playerGroup.position.y + 0.7,
        playerGroup.position.z
      );
      camera.lookAt(camLookTarget);
    }
  }

  function getPosition() {
    return playerGroup.position;
  }

  function getState() {
    const speed = Math.hypot(velocity.x, velocity.z);
    return {
      speed,
      altitude: Math.max(0, playerGroup.position.y - WATER_LEVEL),
      isGliding,
      isGrounded,
      isBoosting,
      boostEnergy,
      cameraMode,
      onSkyIsland,
    };
  }

  function dispose() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    if (domElement) {
      domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      domElement.removeEventListener('wheel', onWheel);
    }
    scene.remove(playerGroup);
    playerGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }

  return {
    update,
    getPosition,
    getState,
    toggleCameraMode,
    dispose,
  };
}
