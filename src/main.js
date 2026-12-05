import * as THREE from 'three';
import { CONFIG } from './core/Config.js';
import { EventBus } from './core/EventBus.js';
import { StateStore } from './core/StateStore.js';
import { AssetManager } from './core/AssetManager.js';
import { GameEngine } from './engine/GameEngine.js';
import { FaceProjectionMapper } from './characters/FaceProjectionMapper.js';
import { DriverBuilder } from './characters/DriverBuilder.js';
import { DriverAnimator } from './characters/DriverAnimator.js';
import { FaceStudioModal } from './characters/FaceStudioModal.js';
import { AutoRickshawModel } from './vehicles/AutoRickshawModel.js';
import { PhysicsWorld } from './physics/PhysicsWorld.js';
import { VehiclePhysics } from './physics/VehiclePhysics.js';

/**
 * Application Bootstrap for Delhi Auto-Rickshaw Driving Simulator.
 * Mounts WebGL2 GameEngine, Rapier3D Physics, Realistic Bajaj RE Auto-Rickshaw,
 * Seated 6ft Slender Driver with live Handlebar IK, and 4-Angle Face Photo Studio.
 */
class DelhiSimulatorApp {
  constructor() {
    this.eventBus = new EventBus();
    this.stateStore = new StateStore();
    this.assetManager = new AssetManager();
    this.engine = null;
    this.physicsWorld = null;
    this.autoModel = null;
    this.vehiclePhysics = null;
    this.driver = null;
    this.driverAnimator = null;
    this.faceMapper = null;
    this.faceStudioModal = null;

    this.dom = {
      canvas: document.getElementById('game-canvas'),
      bootOverlay: document.getElementById('boot-overlay'),
      bootProgressBar: document.getElementById('boot-progress-bar'),
      bootStatusText: document.getElementById('boot-status-text'),
      bootDiagnostics: document.getElementById('boot-diagnostics'),
      btnStart: document.getElementById('btn-start-sim'),
      btnFullscreenBoot: document.getElementById('btn-fullscreen-boot'),
      btnForceLandscape: document.getElementById('btn-force-landscape'),
      hudRoot: document.getElementById('hud-root'),
      modalRoot: document.getElementById('modal-root')
    };
  }

  logDiagnostic(line) {
    if (!this.dom.bootDiagnostics) return;
    const row = document.createElement('div');
    row.textContent = `> ${line}`;
    this.dom.bootDiagnostics.appendChild(row);
    this.dom.bootDiagnostics.scrollTop = this.dom.bootDiagnostics.scrollHeight;
  }

  setProgress(fraction, statusText) {
    if (this.dom.bootProgressBar) {
      this.dom.bootProgressBar.style.width = `${Math.round(fraction * 100)}%`;
    }
    if (this.dom.bootStatusText && statusText) {
      this.dom.bootStatusText.textContent = statusText;
    }
  }

  async requestLandscapeFullscreen() {
    const target = document.documentElement;
    try {
      if (!document.fullscreenElement && target.requestFullscreen) {
        await target.requestFullscreen();
      }
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape').catch(() => {});
      }
    } catch (err) {
      this.logDiagnostic(`Fullscreen/orientation lock advisory: ${err.message}`);
    }
  }

  bindBootUI() {
    this.dom.btnFullscreenBoot?.addEventListener('click', () => {
      this.requestLandscapeFullscreen();
    });

    this.dom.btnForceLandscape?.addEventListener('click', () => {
      this.requestLandscapeFullscreen();
    });

    this.dom.btnStart?.addEventListener('click', async () => {
      if (!this.engine) return;
      await this.requestLandscapeFullscreen();
      this.dom.bootOverlay.classList.add('hidden');
      this.dom.hudRoot.classList.remove('hidden');
      this.engine.start();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.engine?.isRunning) return;
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

      if (e.code === 'KeyE' && this.driverAnimator) {
        // Only allow exiting when auto-rickshaw is nearly stopped
        if (!this.vehiclePhysics || this.vehiclePhysics.getSpeedKmh() < 6) {
          this.driverAnimator.toggleEnterExit();
        }
      } else if (e.code === 'KeyF' && this.faceStudioModal) {
        this.faceStudioModal.toggle();
      }
    });
  }

  /**
   * Temporary road-test speed bumps & bollards on the staging apron so suspension
   * & physics collisions can be verified immediately before CHUNK 005 Delhi World mounts.
   */
  _addStagingPhysicsTestProps(engine) {
    const bumpMat = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.9 });
    const bollardMat = new THREE.MeshStandardMaterial({ color: 0xd9a426, roughness: 0.55 });
    const stagingProps = new THREE.Group();
    stagingProps.name = 'StagingPhysicsTestProps';

    // 2 Delhi-style yellow-black speed breakers ahead of spawn
    for (const z of [14, 28]) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(8, 0.11, 0.65), bumpMat);
      mesh.position.set(0, 0.055, z);
      mesh.receiveShadow = true;
      stagingProps.add(mesh);
      const col = this.physicsWorld.createStaticBox(0, 0.055, z, 4.0, 0.055, 0.325, {
        type: 'speed_breaker',
        label: 'SpeedBreaker'
      });
      this.physicsWorld.stagingColliders.push(col);
    }

    // Side concrete test bollards for collision verification
    for (const [x, z] of [[8, 20], [-8, 20], [10, 40], [-10, 40]]) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.9), bollardMat);
      mesh.position.set(x, 0.55, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      stagingProps.add(mesh);
      engine.cameraRig.addCollisionMesh(mesh);
      const col = this.physicsWorld.createStaticBox(x, 0.55, z, 0.45, 0.55, 0.45, {
        type: 'bollard',
        label: 'TestBollard'
      });
      this.physicsWorld.stagingColliders.push(col);
    }

    engine.scene.add(stagingProps);
    engine._stagingTestProps = stagingProps;
  }

  attachEngine(engineInstance) {
    this.engine = engineInstance;
    if (this.dom.btnStart) {
      this.dom.btnStart.disabled = false;
      this.dom.btnStart.textContent = 'START DELHI SHIFT';
    }
  }

  async init() {
    this.bindBootUI();
    const quality = this.stateStore.state.settings.graphicsQuality;
    this.logDiagnostic(`Delhi Auto Simulator v${CONFIG.VERSION} — Preset: ${quality.toUpperCase()}`);

    const report = await this.assetManager.preloadAll((progress, label) => {
      this.setProgress(progress * 0.5, label);
    });

    this.logDiagnostic(
      `External GLBs: ${report.externalModelsLoaded.length} | Sculpted models: ${report.fallbackModelsActive.length}`
    );

    this.setProgress(0.60, 'Initializing WebGL2 PBR Renderer & Delhi Atmosphere...');
    const engine = new GameEngine({
      canvas: this.dom.canvas,
      eventBus: this.eventBus,
      stateStore: this.stateStore,
      assetManager: this.assetManager
    });

    this.setProgress(0.72, 'Initializing Rapier3D Rigid-Body Physics Engine...');
    this.physicsWorld = new PhysicsWorld();
    await this.physicsWorld.init();
    this.physicsWorld.createGroundPlane(CONFIG.WORLD_GEO.worldHalfExtentMeters);

    this.setProgress(0.84, 'Building Bajaj RE CNG Auto-Rickshaw & Seating 6ft Driver...');
    this.autoModel = new AutoRickshawModel(this.assetManager);
    engine.scene.add(this.autoModel.root);

    this.faceMapper = new FaceProjectionMapper(this.assetManager, this.stateStore, this.eventBus);
    const driverBuilder = new DriverBuilder(this.assetManager, this.faceMapper);
    this.driver = driverBuilder.build();
    this.driverAnimator = new DriverAnimator(this.driver, this.eventBus);

    // Mount driver cleanly into the auto-rickshaw cockpit & bind 2-bone IK to moving handlebar grips
    this.autoModel.driverSeatSocket.add(this.driver.root);
    this.driverAnimator.bindHandlebarGrips(
      this.autoModel.leftGripSocket,
      this.autoModel.rightGripSocket
    );
    this.driverAnimator.setPoseImmediate('SEATED');

    this.setProgress(0.94, 'Configuring 3-Wheel Suspension & Drivetrain Simulation...');
    this.vehiclePhysics = new VehiclePhysics({
      physicsWorld: this.physicsWorld,
      autoModel: this.autoModel,
      driverAnimator: this.driverAnimator,
      environment: engine.environment,
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      spawnPos: new THREE.Vector3(0, 0.35, 0),
      spawnYaw: 0
    });

    // Calibrate cockpit cameras to the exact seated 6ft driver eye level
    engine.cameraRig.firstPersonLocalOffset.set(0, 1.46, 0.24);
    engine.cameraRig.interiorCabinLocalOffset.set(-0.34, 1.30, -0.58);
    engine.cameraRig.inspectPivotLocalOffset.set(0, 1.15, 0.22);

    // Register systems in deterministic fixed-step order: Physics -> Vehicle -> Driver Animation
    engine.registerSystem('physicsWorld', this.physicsWorld);
    engine.registerSystem('vehiclePhysics', this.vehiclePhysics);
    engine.registerSystem('driverAnimator', this.driverAnimator);
    engine.setPlayerVehicle(this.vehiclePhysics);
    engine.cameraRig.setMode('THIRD_PERSON');

    this._addStagingPhysicsTestProps(engine);

    this.faceStudioModal = new FaceStudioModal(
      this.dom.modalRoot,
      this.faceMapper,
      engine.cameraRig
    );

    this.attachEngine(engine);

    this.logDiagnostic(`Rapier3D Physics + Bajaj RE (${CONFIG.AUTO_SPEC.delhiNumberPlate}) online.`);
    this.logDiagnostic('Drive: [WASD/Arrows] | [Space] Handbrake | [E] Enter/Exit | [C] Camera | [L] Lights | [F] Face Mapper');
    this.setProgress(1.0, 'Bajaj RE CNG Auto-Rickshaw ready. Click START DELHI SHIFT.');
  }
}

const app = new DelhiSimulatorApp();
window.__DELHI_AUTO_APP__ = app;

window.addEventListener('DOMContentLoaded', () => {
  app.init().catch((err) => {
    console.error('[DelhiSimulatorApp] Fatal boot error:', err);
  });
});

export { app };
