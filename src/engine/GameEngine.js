import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { EVENTS } from '../core/EventBus.js';
import { Renderer } from './Renderer.js';
import { EnvironmentSystem } from './EnvironmentSystem.js';
import { CameraRig } from './CameraRig.js';
import { ProceduralPBRTextures } from './ProceduralPBRTextures.js';

/**
 * Core Simulation Orchestrator.
 * Owns the Three.js scene, fixed-timestep physics accumulator, variable-rate
 * rendering/animation update loop, and modular subsystem registry so CHUNKs
 * 003–014 plug cleanly into a single unified architecture.
 */
export class GameEngine {
  constructor({ canvas, eventBus, stateStore, assetManager }) {
    this.canvas = canvas;
    this.eventBus = eventBus;
    this.stateStore = stateStore;
    this.assetManager = assetManager;

    this.scene = new THREE.Scene();
    this.pbrTextures = new ProceduralPBRTextures(this.assetManager);
    this.renderer = new Renderer(this.canvas, this.stateStore, this.eventBus);
    this.environment = new EnvironmentSystem(
      this.scene,
      this.renderer,
      this.stateStore,
      this.eventBus
    );
    this.cameraRig = new CameraRig(this.canvas, this.stateStore, this.eventBus);

    // Subsystem hooks populated progressively by CHUNKs 003–014
    /** @type {Array<{ name: string, fixedUpdate?: Function, update?: Function, dispose?: Function }>} */
    this.systems = [];
    this.playerVehicle = null;
    this.worldStreamer = null;

    // Loop timing state
    this.isRunning = false;
    this.isPaused = false;
    this._rafId = null;
    this._lastTimestamp = 0;
    this._physicsAccumulator = 0;

    // Performance metrics
    this.fps = 60;
    this._fpsFrames = 0;
    this._fpsAccum = 0;

    // Temporary Delhi India Gate asphalt staging apron (auto-removed once WorldStreamer mounts in CHUNK 005)
    this._stagingGround = null;
    this._createStagingGround();

    this._bindGlobalEvents();
    this._bindQuickDebugKeys();
  }

  _createStagingGround() {
    const asphalt = this.pbrTextures.getAsphaltSet(48, 48);
    const mat = new THREE.MeshStandardMaterial({
      map: asphalt.map,
      roughnessMap: asphalt.roughnessMap || null,
      bumpMap: asphalt.bumpMap || null,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.5
    });

    this.environment.registerWettableRoadMaterial(mat);

    const geom = new THREE.PlaneGeometry(420, 420);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    mesh.name = 'StagingDelhiGround';

    this.scene.add(mesh);
    this._stagingGround = mesh;
  }

  /**
   * Removes the temporary staging plane once the full Delhi OSM WorldStreamer
   * takes over terrain & road generation in CHUNK 005.
   */
  removeStagingGround() {
    if (!this._stagingGround) return;
    this.scene.remove(this._stagingGround);
    this._stagingGround.geometry.dispose();
    this._stagingGround.material.dispose();
    this._stagingGround = null;
  }

  registerSystem(name, systemInstance) {
    if (!systemInstance) return;
    const existing = this.systems.find((s) => s.name === name);
    if (existing) {
      console.warn(`[GameEngine] System "${name}" already registered; skipping duplicate.`);
      return;
    }
    this.systems.push({
      name,
      instance: systemInstance,
      fixedUpdate: typeof systemInstance.fixedUpdate === 'function'
        ? systemInstance.fixedUpdate.bind(systemInstance)
        : null,
      update: typeof systemInstance.update === 'function'
        ? systemInstance.update.bind(systemInstance)
        : null,
      dispose: typeof systemInstance.dispose === 'function'
        ? systemInstance.dispose.bind(systemInstance)
        : null
    });
  }

  getSystem(name) {
    return this.systems.find((s) => s.name === name)?.instance || null;
  }

  setPlayerVehicle(vehicleController) {
    this.playerVehicle = vehicleController;
    if (vehicleController?.rootObject) {
      this.cameraRig.setTarget(vehicleController.rootObject);
    }
  }

  _bindGlobalEvents() {
    this._unsubCollision = this.eventBus.on(EVENTS.VEHICLE_COLLISION, (payload) => {
      if (payload?.severity01) {
        this.cameraRig.triggerImpactShake(payload.severity01);
      }
    });

    this._onVisibilityChange = () => {
      if (document.hidden && this.isRunning && !this.isPaused) {
        this.pause();
      }
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  /**
   * Lightweight baseline keyboard shortcuts active before full InputManager (CHUNK 013).
   */
  _bindQuickDebugKeys() {
    this._onKeyDown = (e) => {
      if (!this.isRunning) return;
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

      if (e.code === 'KeyC') {
        this.cameraRig.cycleMode();
      } else if (e.code === 'KeyT') {
        // Cycle Delhi Morning -> Sunset -> Night for visual inspection
        const h = this.stateStore.state.world.timeHours;
        const next = h < 15 ? 17.6 : h < 20 ? 21.5 : 9.5;
        this.environment.setTimeOfDay(next, true);
      } else if (e.code === 'KeyR' && e.shiftKey) {
        const order = ['CLEAR', 'HAZE', 'MONSOON_RAIN'];
        const cur = this.stateStore.state.world.weather;
        const next = order[(order.indexOf(cur) + 1) % order.length];
        this.environment.setWeather(next, false);
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.isPaused = false;
    this._lastTimestamp = performance.now();
    this._physicsAccumulator = 0;

    this.eventBus.emit(EVENTS.ENGINE_READY, { engine: this });
    this._rafId = requestAnimationFrame((ts) => this._frame(ts));
  }

  pause() {
    if (!this.isRunning || this.isPaused) return;
    this.isPaused = true;
    this.eventBus.emit(EVENTS.ENGINE_PAUSED, {});
  }

  resume() {
    if (!this.isRunning || !this.isPaused) return;
    this.isPaused = false;
    this._lastTimestamp = performance.now();
    this.eventBus.emit(EVENTS.ENGINE_RESUMED, {});
  }

  _getFocusPosition() {
    if (this.playerVehicle?.rootObject) {
      return this.playerVehicle.rootObject.position;
    }
    return this.cameraRig.fallbackAnchor.position;
  }

  _getVehicleSpeedKmh() {
    if (this.playerVehicle && typeof this.playerVehicle.getSpeedKmh === 'function') {
      return this.playerVehicle.getSpeedKmh();
    }
    return 0;
  }

  _frame(timestamp) {
    if (!this.isRunning) return;
    this._rafId = requestAnimationFrame((ts) => this._frame(ts));

    // Clamp delta to prevent spiral-of-death after tab switches
    const rawDt = (timestamp - this._lastTimestamp) * 0.001;
    this._lastTimestamp = timestamp;
    const dt = Math.min(0.05, Math.max(0.0001, rawDt));

    // FPS measurement
    this._fpsFrames += 1;
    this._fpsAccum += dt;
    if (this._fpsAccum >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsFrames = 0;
      this._fpsAccum = 0;
    }

    if (!this.isPaused) {
      // 1. Fixed-timestep physics & deterministic simulation tick
      const fixedStep = CONFIG.PHYSICS.fixedTimestep;
      this._physicsAccumulator += dt;
      let steps = 0;
      while (this._physicsAccumulator >= fixedStep && steps < CONFIG.PHYSICS.maxSubsteps) {
        for (const sys of this.systems) {
          if (sys.fixedUpdate) sys.fixedUpdate(fixedStep);
        }
        this._physicsAccumulator -= fixedStep;
        steps += 1;
      }

      // 2. Variable-timestep subsystem updates (animations, AI, audio, HUD)
      const focusPos = this._getFocusPosition();
      for (const sys of this.systems) {
        if (sys.update) sys.update(dt, focusPos);
      }

      // 3. Atmosphere, shadows, rain & camera update
      this.environment.update(dt, focusPos);
      this.cameraRig.update(dt, this._getVehicleSpeedKmh());
    }

    // 4. Render frame
    this.renderer.render(this.scene, this.cameraRig.camera);
  }

  getDiagnostics() {
    return {
      fps: this.fps,
      cameraMode: this.cameraRig.mode,
      weather: this.stateStore.state.world.weather,
      timeHours: Number(this.stateStore.state.world.timeHours.toFixed(2)),
      ...this.renderer.getRenderStats()
    };
  }

  dispose() {
    this.isRunning = false;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    window.removeEventListener('keydown', this._onKeyDown);
    this._unsubCollision?.();

    for (const sys of this.systems) {
      sys.dispose?.();
    }
    this.systems = [];

    this.removeStagingGround();
    this.cameraRig.dispose();
    this.environment.dispose();
    this.pbrTextures.dispose();
    this.renderer.dispose();
  }
}
