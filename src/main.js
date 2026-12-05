import * as THREE from 'three';
import { CONFIG } from './core/Config.js';
import { EventBus, EVENTS } from './core/EventBus.js';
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
import { RoadNetwork } from './world/RoadNetwork.js';
import { LandmarkBuilder } from './world/LandmarkBuilder.js';
import { WorldStreamer } from './world/WorldStreamer.js';
import { NPCManager } from './npcs/NPCManager.js';

/**
 * Application Bootstrap for Delhi Auto-Rickshaw Driving Simulator.
 * Mounts WebGL2 Engine, Rapier3D Physics, Real Delhi World, Bajaj RE Auto-Rickshaw,
 * Seated 6ft Slender Driver with Handlebar IK, and Contextual Indian NPC Population.
 */
class DelhiSimulatorApp {
  constructor() {
    this.eventBus = new EventBus();
    this.stateStore = new StateStore();
    this.assetManager = new AssetManager();
    this.engine = null;
    this.physicsWorld = null;
    this.roadNetwork = null;
    this.landmarkBuilder = null;
    this.worldStreamer = null;
    this.npcManager = null;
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
        if (!this.vehiclePhysics || this.vehiclePhysics.getSpeedKmh() < 6) {
          this.driverAnimator.toggleEnterExit();
        }
      } else if (e.code === 'KeyF' && this.faceStudioModal) {
        this.faceStudioModal.toggle();
      }
    });

    this.eventBus.on(EVENTS.DISTRICT_ENTERED, ({ district }) => {
      this.stateStore.state.player.currentDistrict = district.name;
    });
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
      this.setProgress(progress * 0.38, label);
    });

    this.logDiagnostic(
      `External GLBs: ${report.externalModelsLoaded.length} | OSM Cache: ${
        report.osmExternalLoaded ? 'LOADED' : 'Built-In Delhi Geo-Graph'
      }`
    );

    this.setProgress(0.46, 'Initializing WebGL2 PBR Renderer & Delhi Atmosphere...');
    const engine = new GameEngine({
      canvas: this.dom.canvas,
      eventBus: this.eventBus,
      stateStore: this.stateStore,
      assetManager: this.assetManager
    });
    engine.removeStagingGround();

    this.setProgress(0.56, 'Initializing Rapier3D Physics Engine...');
    this.physicsWorld = new PhysicsWorld();
    await this.physicsWorld.init();
    this.physicsWorld.createGroundPlane(CONFIG.WORLD_GEO.worldHalfExtentMeters);

    this.setProgress(0.68, 'Constructing Delhi Road Network, Metro Viaduct & Landmarks...');
    this.roadNetwork = new RoadNetwork({
      scene: engine.scene,
      physicsWorld: this.physicsWorld,
      pbrTextures: engine.pbrTextures,
      environment: engine.environment,
      assetManager: this.assetManager,
      eventBus: this.eventBus
    });

    this.landmarkBuilder = new LandmarkBuilder({
      scene: engine.scene,
      physicsWorld: this.physicsWorld,
      pbrTextures: engine.pbrTextures,
      cameraRig: engine.cameraRig
    });

    this.worldStreamer = new WorldStreamer({
      scene: engine.scene,
      physicsWorld: this.physicsWorld,
      roadNetwork: this.roadNetwork,
      pbrTextures: engine.pbrTextures,
      assetManager: this.assetManager,
      cameraRig: engine.cameraRig
    });
    engine.worldStreamer = this.worldStreamer;

    this.setProgress(0.78, 'Building Bajaj RE CNG Auto-Rickshaw & Seating 6ft Driver...');
    this.autoModel = new AutoRickshawModel(this.assetManager);
    engine.scene.add(this.autoModel.root);

    this.faceMapper = new FaceProjectionMapper(this.assetManager, this.stateStore, this.eventBus);
    const driverBuilder = new DriverBuilder(this.assetManager, this.faceMapper);
    this.driver = driverBuilder.build();
    this.driverAnimator = new DriverAnimator(this.driver, this.eventBus);

    this.autoModel.driverSeatSocket.add(this.driver.root);
    this.driverAnimator.bindHandlebarGrips(
      this.autoModel.leftGripSocket,
      this.autoModel.rightGripSocket
    );
    this.driverAnimator.setPoseImmediate('SEATED');

    const spawnPos = new THREE.Vector3(-135, 0.38, 4.5);
    const spawnYaw = Math.PI * 0.5;

    this.vehiclePhysics = new VehiclePhysics({
      physicsWorld: this.physicsWorld,
      autoModel: this.autoModel,
      driverAnimator: this.driverAnimator,
      environment: engine.environment,
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      spawnPos,
      spawnYaw
    });

    engine.cameraRig.firstPersonLocalOffset.set(0, 1.46, 0.24);
    engine.cameraRig.interiorCabinLocalOffset.set(-0.34, 1.30, -0.58);
    engine.cameraRig.inspectPivotLocalOffset.set(0, 1.15, 0.22);

    this.setProgress(0.90, 'Populating Delhi Streets with Contextual Indian NPCs...');
    this.npcManager = new NPCManager({
      scene: engine.scene,
      roadNetwork: this.roadNetwork,
      assetManager: this.assetManager,
      stateStore: this.stateStore,
      eventBus: this.eventBus
    });
    this.npcManager.setPlayerVehicle(this.vehiclePhysics);
    this.npcManager.populateInitial(spawnPos);

    // Register systems in deterministic simulation order
    engine.registerSystem('physicsWorld', this.physicsWorld);
    engine.registerSystem('vehiclePhysics', this.vehiclePhysics);
    engine.registerSystem('driverAnimator', this.driverAnimator);
    engine.registerSystem('roadNetwork', this.roadNetwork);
    engine.registerSystem('worldStreamer', this.worldStreamer);
    engine.registerSystem('npcManager', this.npcManager);

    engine.setPlayerVehicle(this.vehiclePhysics);
    engine.cameraRig.setMode('THIRD_PERSON');
    this.worldStreamer.update(0, spawnPos);

    this.faceStudioModal = new FaceStudioModal(
      this.dom.modalRoot,
      this.faceMapper,
      engine.cameraRig
    );

    this.attachEngine(engine);

    this.logDiagnostic(`Indian NPC Population active: ${this.npcManager.getActiveNPCs().length} residents across 13 roles.`);
    this.logDiagnostic('Drive: [WASD] | [H] Honk at NPCs | [C] Cam | [E] Exit | [F] Face Mapper');
    this.setProgress(1.0, 'Delhi streets are alive. Click START DELHI SHIFT.');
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
