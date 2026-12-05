import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { EVENTS } from '../core/EventBus.js';

/**
 * Multi-mode vehicle simulator CameraRig supporting:
 *  - THIRD_PERSON: Spring-damped follow camera, mouse/touch look-around, scroll/pinch zoom,
 *    and raycast geometry collision avoidance so the camera never clips into Delhi buildings.
 *  - FIRST_PERSON: Driver eye-level cockpit camera with natural suspension bounce & look left/right.
 *  - INTERIOR_MIRROR: Over-the-shoulder / rear-cabin perspective showcasing driver hands,
 *    steering handle, dashboard meter, and oncoming Delhi traffic.
 *  - ORBIT_INSPECT: 360° free inspection camera around driver face & auto-rickshaw body.
 */
export class CameraRig {
  constructor(canvas, stateStore, eventBus) {
    this.canvas = canvas;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    this.camera = new THREE.PerspectiveCamera(
      CONFIG.CAMERA.fovDefault,
      16 / 9,
      CONFIG.CAMERA.near,
      CONFIG.CAMERA.far
    );
    this.camera.position.set(0, 2.5, 5.2);

    this.mode = this.stateStore.state.settings.cameraMode || CONFIG.CAMERA.defaultMode;

    // Target vehicle or placeholder anchor
    this.targetObject = null;
    this.fallbackAnchor = new THREE.Object3D();
    this.fallbackAnchor.position.set(0, 0.0, 0);

    // Optional cockpit anchor sockets set when AutoRickshaw + Driver mount
    this.firstPersonLocalOffset = new THREE.Vector3(0, 1.38, 0.36);
    this.interiorCabinLocalOffset = new THREE.Vector3(-0.34, 1.24, -0.58);
    this.inspectPivotLocalOffset = new THREE.Vector3(0, 1.18, 0.15);

    // Orbit / Look-around state
    this.userYawOffset = 0;
    this.userPitchOffset = 0.16;
    this.zoomDistance = 5.4;
    this.minZoom = 2.6;
    this.maxZoom = 11.5;
    this.lastManualInputTime = -99;

    // Smooth camera state vectors
    this.currentPos = new THREE.Vector3(0, 2.5, 5.2);
    this.currentLookAt = new THREE.Vector3(0, 1.1, 0);
    this.shakeIntensity = 0;

    // Collision avoidance raycaster
    this.raycaster = new THREE.Raycaster();
    /** @type {THREE.Object3D[]} */
    this.collisionMeshes = [];

    // Scratch math objects (zero per-frame GC allocations)
    this._tmpPivot = new THREE.Vector3();
    this._tmpDesiredPos = new THREE.Vector3();
    this._tmpLookTarget = new THREE.Vector3();
    this._tmpForward = new THREE.Vector3();
    this._tmpRayDir = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

    this._isPointerDragging = false;
    this._activePointerId = null;
    this._lastPointerX = 0;
    this._lastPointerY = 0;

    this._bindPointerControls();
    this._applyModeFOV();
  }

  setTarget(object3D) {
    this.targetObject = object3D;
  }

  /**
   * Registers world building/terrain meshes that the third-person camera
   * must collide against rather than clipping through.
   */
  setCollisionMeshes(meshes) {
    this.collisionMeshes = meshes || [];
  }

  addCollisionMesh(mesh) {
    if (mesh && !this.collisionMeshes.includes(mesh)) {
      this.collisionMeshes.push(mesh);
    }
  }

  removeCollisionMesh(mesh) {
    const idx = this.collisionMeshes.indexOf(mesh);
    if (idx !== -1) this.collisionMeshes.splice(idx, 1);
  }

  triggerImpactShake(severity01) {
    this.shakeIntensity = Math.min(0.45, Math.max(this.shakeIntensity, severity01 * 0.35));
  }

  setMode(modeName) {
    if (!CONFIG.CAMERA.modes.includes(modeName)) return;
    this.mode = modeName;
    this.stateStore.state.settings.cameraMode = modeName;
    this.userYawOffset = modeName === 'ORBIT_INSPECT' ? 0.55 : 0;
    this.userPitchOffset = modeName === 'ORBIT_INSPECT' ? 0.14 : 0.16;
    if (modeName === 'ORBIT_INSPECT') {
      this.zoomDistance = 2.4;
    } else if (modeName === 'THIRD_PERSON') {
      this.zoomDistance = 5.4;
    }
    this._applyModeFOV();
    this.eventBus.emit(EVENTS.CAMERA_MODE_CHANGED, { mode: modeName });
  }

  cycleMode() {
    const modes = CONFIG.CAMERA.modes;
    const nextIdx = (modes.indexOf(this.mode) + 1) % modes.length;
    this.setMode(modes[nextIdx]);
    return modes[nextIdx];
  }

  _applyModeFOV() {
    const targetFov =
      this.mode === 'FIRST_PERSON' || this.mode === 'INTERIOR_MIRROR'
        ? CONFIG.CAMERA.fovFirstPerson
        : CONFIG.CAMERA.fovDefault;
    this.camera.fov = targetFov;
    this.camera.updateProjectionMatrix();
  }

  _bindPointerControls() {
    this._onPointerDown = (e) => {
      // Ignore drags originating on HUD buttons/controls
      if (e.target !== this.canvas) return;
      this._isPointerDragging = true;
      this._activePointerId = e.pointerId;
      this._lastPointerX = e.clientX;
      this._lastPointerY = e.clientY;
    };

    this._onPointerMove = (e) => {
      if (!this._isPointerDragging || e.pointerId !== this._activePointerId) return;
      const dx = e.clientX - this._lastPointerX;
      const dy = e.clientY - this._lastPointerY;
      this._lastPointerX = e.clientX;
      this._lastPointerY = e.clientY;

      const invert = this.stateStore.state.settings.invertCameraY ? -1 : 1;
      const sensitivity = 0.0052;

      this.userYawOffset -= dx * sensitivity;
      this.userPitchOffset = THREE.MathUtils.clamp(
        this.userPitchOffset + dy * sensitivity * invert,
        this.mode === 'FIRST_PERSON' ? -0.32 : 0.02,
        this.mode === 'FIRST_PERSON' ? 0.35 : 0.92
      );

      if (this.mode === 'FIRST_PERSON') {
        this.userYawOffset = THREE.MathUtils.clamp(this.userYawOffset, -1.65, 1.65);
      }

      this.lastManualInputTime = performance.now() * 0.001;
    };

    this._onPointerUp = (e) => {
      if (e.pointerId === this._activePointerId) {
        this._isPointerDragging = false;
        this._activePointerId = null;
      }
    };

    this._onWheel = (e) => {
      if (this.mode !== 'THIRD_PERSON' && this.mode !== 'ORBIT_INSPECT') return;
      const minD = this.mode === 'ORBIT_INSPECT' ? 1.15 : this.minZoom;
      const maxD = this.mode === 'ORBIT_INSPECT' ? 6.5 : this.maxZoom;
      this.zoomDistance = THREE.MathUtils.clamp(
        this.zoomDistance + e.deltaY * 0.0035,
        minD,
        maxD
      );
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: true });
  }

  /**
   * Pulls the camera closer to the vehicle pivot if a solid wall/building/ground
   * obstructs the line of sight.
   */
  _resolveCameraCollision(pivot, desiredPos) {
    if (this.collisionMeshes.length === 0) return desiredPos;

    this._tmpRayDir.subVectors(desiredPos, pivot);
    const fullDist = this._tmpRayDir.length();
    if (fullDist < 0.1) return desiredPos;

    this._tmpRayDir.divideScalar(fullDist);
    this.raycaster.set(pivot, this._tmpRayDir);
    this.raycaster.near = 0.25;
    this.raycaster.far = fullDist;

    const hits = this.raycaster.intersectObjects(this.collisionMeshes, false);
    if (hits.length > 0) {
      const safeDist = Math.max(0.85, hits[0].distance - 0.35);
      desiredPos.copy(pivot).addScaledVector(this._tmpRayDir, safeDist);
    }
    return desiredPos;
  }

  update(dt, vehicleSpeedKmh = 0) {
    const target = this.targetObject || this.fallbackAnchor;
    target.updateMatrixWorld();

    const nowSec = performance.now() * 0.001;
    const damp = 1 - Math.exp(-8.5 * dt);
    const lookDamp = 1 - Math.exp(-12.0 * dt);

    // Extract target world heading
    target.getWorldQuaternion(this._tmpQuat);
    this._tmpForward.set(0, 0, 1).applyQuaternion(this._tmpQuat).normalize();
    const targetYaw = Math.atan2(this._tmpForward.x, this._tmpForward.z);

    if (this.mode === 'THIRD_PERSON') {
      // Gently recenter yaw behind moving auto-rickshaw after 2.4s of idle camera drag
      if (!this._isPointerDragging && Math.abs(vehicleSpeedKmh) > 5 && nowSec - this.lastManualInputTime > 2.4) {
        this.userYawOffset = THREE.MathUtils.lerp(this.userYawOffset, 0, 1 - Math.exp(-2.8 * dt));
        this.userPitchOffset = THREE.MathUtils.lerp(this.userPitchOffset, 0.18, 1 - Math.exp(-2.2 * dt));
      }

      this._tmpPivot.set(0, 1.35, 0).applyMatrix4(target.matrixWorld);

      // Slight dynamic speed pull-back for speed sensation
      const speedPull = Math.min(1.1, Math.abs(vehicleSpeedKmh) * 0.014);
      const dist = this.zoomDistance + speedPull;
      const orbitYaw = targetYaw + Math.PI + this.userYawOffset;

      const horiz = Math.cos(this.userPitchOffset) * dist;
      const vert = Math.sin(this.userPitchOffset) * dist;

      this._tmpDesiredPos.set(
        this._tmpPivot.x + Math.sin(orbitYaw) * horiz,
        Math.max(0.45, this._tmpPivot.y + vert),
        this._tmpPivot.z + Math.cos(orbitYaw) * horiz
      );

      this._resolveCameraCollision(this._tmpPivot, this._tmpDesiredPos);

      this._tmpLookTarget.copy(this._tmpPivot).addScaledVector(this._tmpForward, 2.2);
      this.currentPos.lerp(this._tmpDesiredPos, damp);
      this.currentLookAt.lerp(this._tmpLookTarget, lookDamp);
    } else if (this.mode === 'FIRST_PERSON') {
      // Subtle suspension vibration inside cockpit
      const roadVib = Math.sin(nowSec * 28) * Math.min(0.012, Math.abs(vehicleSpeedKmh) * 0.00025);
      this._tmpDesiredPos.copy(this.firstPersonLocalOffset);
      this._tmpDesiredPos.y += roadVib;
      this._tmpDesiredPos.applyMatrix4(target.matrixWorld);

      // Smoothly return driver head look when driving forward
      if (!this._isPointerDragging && nowSec - this.lastManualInputTime > 2.0) {
        this.userYawOffset = THREE.MathUtils.lerp(this.userYawOffset, 0, 1 - Math.exp(-4.0 * dt));
        this.userPitchOffset = THREE.MathUtils.lerp(this.userPitchOffset, -0.04, 1 - Math.exp(-4.0 * dt));
      }

      const lookYaw = targetYaw + this.userYawOffset;
      this._tmpLookTarget.set(
        this._tmpDesiredPos.x + Math.sin(lookYaw) * 14,
        this._tmpDesiredPos.y + Math.sin(-this.userPitchOffset) * 8,
        this._tmpDesiredPos.z + Math.cos(lookYaw) * 14
      );

      this.currentPos.copy(this._tmpDesiredPos);
      this.currentLookAt.lerp(this._tmpLookTarget, 1 - Math.exp(-18 * dt));
    } else if (this.mode === 'INTERIOR_MIRROR') {
      // Rear-left cabin viewpoint showing driver posture, arms on handlebar, and windshield ahead
      this._tmpDesiredPos.copy(this.interiorCabinLocalOffset).applyMatrix4(target.matrixWorld);
      this._tmpLookTarget.set(0.06, 1.18, 2.6).applyMatrix4(target.matrixWorld);

      this.currentPos.lerp(this._tmpDesiredPos, 1 - Math.exp(-16 * dt));
      this.currentLookAt.lerp(this._tmpLookTarget, 1 - Math.exp(-16 * dt));
    } else if (this.mode === 'ORBIT_INSPECT') {
      this._tmpPivot.copy(this.inspectPivotLocalOffset).applyMatrix4(target.matrixWorld);
      const orbitYaw = targetYaw + this.userYawOffset;
      const horiz = Math.cos(this.userPitchOffset) * this.zoomDistance;
      const vert = Math.sin(this.userPitchOffset) * this.zoomDistance;

      this._tmpDesiredPos.set(
        this._tmpPivot.x + Math.sin(orbitYaw) * horiz,
        Math.max(0.35, this._tmpPivot.y + vert),
        this._tmpPivot.z + Math.cos(orbitYaw) * horiz
      );

      this.currentPos.lerp(this._tmpDesiredPos, damp);
      this.currentLookAt.lerp(this._tmpPivot, lookDamp);
    }

    // Apply collision impact camera shake
    this.camera.position.copy(this.currentPos);
    if (this.shakeIntensity > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.z += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.6);
    }

    this.camera.lookAt(this.currentLookAt);
  }

  dispose() {
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('wheel', this._onWheel);
  }
}
