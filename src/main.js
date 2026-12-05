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
import { DamageSystem } from './physics/DamageSystem.js';
import { CollisionHandler } from './physics/CollisionHandler.js';
import { RoadNetwork } from './world/RoadNetwork.js';
import { LandmarkBuilder } from './world/LandmarkBuilder.js';
import { WorldStreamer } from './world/WorldStreamer.js';
import { NPCManager } from './npcs/NPCManager.js';
import { HindiVoiceSynthesizer } from './dialogue/HindiVoiceSynthesizer.js';
import { DialogueEngine } from './dialogue/DialogueEngine.js';
import { TrafficManager } from './traffic/TrafficManager.js';
import { NavigationSystem } from './gameplay/NavigationSystem.js';
import { SatisfactionEngine } from './gameplay/SatisfactionEngine.js';
import { MissionManager } from './gameplay/MissionManager.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { VehicleAudio } from './audio/VehicleAudio.js';
import { DelhiAmbience } from './audio/DelhiAmbience.js';
import { InputManager } from './input/InputManager.js';
import { MinimapRenderer } from './ui/MinimapRenderer.js';
import { HUDManager } from './ui/HUDManager.js';
import { MenusManager } from './ui/MenusManager.js';

/**
 * Application Bootstrap for Delhi Auto-Rickshaw Driving Simulator.
 * Mounts all core, physics, world, character, NPC, traffic, dialogue, mission,
 * spatial audio, HUD, minimap, pause/settings, and unified input subsystems.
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
    this.trafficManager = null;
    this.voiceSynthesizer = null;
    this.dialogueEngine = null;
    this.autoModel = null;
    this.vehiclePhysics = null;
    this.damageSystem = null;
    this.collisionHandler = null;
    this.navigationSystem = null;
    this.satisfactionEngine = null;
    this.missionManager = null;
    this.audioEngine = null;
    this.vehicleAudio = null;
    this.delhiAmbience = null;
    this.inputManager = null;
    this.minimapRenderer = null;
    this.hudManager = null;
    this.menusManager = null;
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
      topBar: document.getElementById('hud-top-bar'),
      minimapSlot: document.getElementById('hud-minimap-slot'),
      missionSlot: document.getElementById('hud-mission-slot'),
      subtitleSlot: document.getElementById('hud-subtitle-slot'),
      telemetrySlot: document.getElementById('hud-telemetry-slot'),
      touchControls: document.getElementById('hud-touch-controls'),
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
      await this.audioEngine?.unlock();
      await this.requestLandscapeFullscreen();
      this.dom.bootOverlay.classList.add('hidden');
      this.dom.hudRoot.classList.remove('hidden');
      this.engine.start();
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
      this.setProgress(progress * 0.20, label);
    });

    this.logDiagnostic(
      `External GLBs: ${report.externalModelsLoaded.length} | OSM Cache: ${
        report.osmExternalLoaded ? 'LOADED' : 'Built-In Delhi Geo-Graph'
      }`
    );

    this.setProgress(0.28, 'Initializing WebGL2 PBR Renderer & Delhi Atmosphere...');
    const engine = new GameEngine({
      canvas: this.dom.canvas,
      eventBus: this.eventBus,
      stateStore: this.stateStore,
      assetManager: this.assetManager
    });
    engine.removeStagingGround();

    this.setProgress(0.38, 'Initializing Rapier3D Physics Engine...');
    this.physicsWorld = new PhysicsWorld();
    await this.physicsWorld.init();
    this.physicsWorld.createGroundPlane(CONFIG.WORLD_GEO.worldHalfExtentMeters);

    this.setProgress(0.48, 'Constructing Delhi Road Network, Metro Viaduct & Landmarks...');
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

    this.setProgress(0.58, 'Building Bajaj RE CNG Auto-Rickshaw & Seating 6ft Driver...');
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

    const spawnPos = new THREE.Vector3(-135, 0.38, -4.5);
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

    this.setProgress(0.68, 'Populating Delhi Streets with Indian NPCs & Traffic...');
    this.npcManager = new NPCManager({
      scene: engine.scene,
      roadNetwork: this.roadNetwork,
      assetManager: this.assetManager,
      stateStore: this.stateStore,
      eventBus: this.eventBus
    });
    this.npcManager.setPlayerVehicle(this.vehiclePhysics);
    this.npcManager.populateInitial(spawnPos);

    this.trafficManager = new TrafficManager({
      scene: engine.scene,
      roadNetwork: this.roadNetwork,
      physicsWorld: this.physicsWorld,
      npcManager: this.npcManager,
      environment: engine.environment,
      assetManager: this.assetManager,
      stateStore: this.stateStore,
      eventBus: this.eventBus
    });
    this.trafficManager.setPlayerVehicle(this.vehiclePhysics);
    this.trafficManager.populateInitial(spawnPos);

    this.setProgress(0.78, 'Mounting Persistent Damage, Hindi Voices & Passenger Missions...');
    this.damageSystem = new DamageSystem({
      scene: engine.scene,
      autoModel: this.autoModel,
      vehiclePhysics: this.vehiclePhysics,
      stateStore: this.stateStore,
      eventBus: this.eventBus
    });

    this.collisionHandler = new CollisionHandler({
      scene: engine.scene,
      vehiclePhysics: this.vehiclePhysics,
      damageSystem: this.damageSystem,
      trafficManager: this.trafficManager,
      stateStore: this.stateStore,
      eventBus: this.eventBus
    });

    this.voiceSynthesizer = new HindiVoiceSynthesizer(this.stateStore);
    this.dialogueEngine = new DialogueEngine({
      eventBus: this.eventBus,
      stateStore: this.stateStore,
      voiceSynthesizer: this.voiceSynthesizer,
      subtitleContainer: this.dom.subtitleSlot
    });

    this.navigationSystem = new NavigationSystem({
      scene: engine.scene,
      roadNetwork: this.roadNetwork,
      eventBus: this.eventBus
    });

    this.satisfactionEngine = new SatisfactionEngine({
      eventBus: this.eventBus,
      stateStore: this.stateStore
    });

    this.missionManager = new MissionManager({
      scene: engine.scene,
      roadNetwork: this.roadNetwork,
      npcManager: this.npcManager,
      autoModel: this.autoModel,
      vehiclePhysics: this.vehiclePhysics,
      navigationSystem: this.navigationSystem,
      satisfactionEngine: this.satisfactionEngine,
      dialogueEngine: this.dialogueEngine,
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      modalRoot: this.dom.modalRoot
    });

    this.setProgress(0.88, 'Initializing Spatial Delhi Audio & Simulator HUD...');
    this.audioEngine = new AudioEngine({
      cameraRig: engine.cameraRig,
      stateStore: this.stateStore,
      eventBus: this.eventBus
    });

    this.vehicleAudio = new VehicleAudio({
      audioEngine: this.audioEngine,
      vehiclePhysics: this.vehiclePhysics,
      driverAnimator: this.driverAnimator,
      environment: engine.environment,
      stateStore: this.stateStore,
      eventBus: this.eventBus
    });

    this.delhiAmbience = new DelhiAmbience({
      audioEngine: this.audioEngine,
      trafficManager: this.trafficManager,
      environment: engine.environment,
      roadNetwork: this.roadNetwork,
      vehiclePhysics: this.vehiclePhysics,
      stateStore: this.stateStore,
      eventBus: this.eventBus
    });

    this.faceStudioModal = new FaceStudioModal(
      this.dom.modalRoot,
      this.faceMapper,
      engine.cameraRig
    );

    this.inputManager = new InputManager({
      touchContainer: this.dom.touchControls,
      vehiclePhysics: this.vehiclePhysics,
      driverAnimator: this.driverAnimator,
      cameraRig: engine.cameraRig,
      missionManager: this.missionManager,
      collisionHandler: this.collisionHandler,
      faceStudioModal: this.faceStudioModal,
      dialogueEngine: this.dialogueEngine,
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      onTogglePause: () => this.menusManager?.togglePause()
    });

    this.menusManager = new MenusManager({
      modalRoot: this.dom.modalRoot,
      engine,
      audioEngine: this.audioEngine,
      inputManager: this.inputManager,
      faceStudioModal: this.faceStudioModal,
      stateStore: this.stateStore,
      eventBus: this.eventBus
    });

    this.minimapRenderer = new MinimapRenderer({
      roadNetwork: this.roadNetwork,
      navigationSystem: this.navigationSystem,
      trafficManager: this.trafficManager,
      vehiclePhysics: this.vehiclePhysics
    });

    this.hudManager = new HUDManager({
      domSlots: {
        topBar: this.dom.topBar,
        minimapSlot: this.dom.minimapSlot,
        missionSlot: this.dom.missionSlot,
        telemetrySlot: this.dom.telemetrySlot
      },
      minimapRenderer: this.minimapRenderer,
      missionManager: this.missionManager,
      collisionHandler: this.collisionHandler,
      cameraRig: engine.cameraRig,
      faceStudioModal: this.faceStudioModal,
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      onOpenPause: () => this.menusManager.open('PAUSE'),
      getFPS: () => engine.fps
    });

    // Register systems in deterministic update order
    engine.registerSystem('inputManager', this.inputManager);
    engine.registerSystem('trafficManager', this.trafficManager);
    engine.registerSystem('physicsWorld', this.physicsWorld);
    engine.registerSystem('vehiclePhysics', this.vehiclePhysics);
    engine.registerSystem('damageSystem', this.damageSystem);
    engine.registerSystem('collisionHandler', this.collisionHandler);
    engine.registerSystem('driverAnimator', this.driverAnimator);
    engine.registerSystem('roadNetwork', this.roadNetwork);
    engine.registerSystem('worldStreamer', this.worldStreamer);
    engine.registerSystem('npcManager', this.npcManager);
    engine.registerSystem('dialogueEngine', this.dialogueEngine);
    engine.registerSystem('missionManager', this.missionManager);
    engine.registerSystem('audioEngine', this.audioEngine);
    engine.registerSystem('vehicleAudio', this.vehicleAudio);
    engine.registerSystem('delhiAmbience', this.delhiAmbience);
    engine.registerSystem('hudManager', this.hudManager);

    engine.setPlayerVehicle(this.vehiclePhysics);
    engine.cameraRig.setMode('THIRD_PERSON');
    this.worldStreamer.update(0, spawnPos);
    this.missionManager.startNextCuratedDispatch();

    this.attachEngine(engine);

    this.logDiagnostic('Simulator HUD, Live Delhi Minimap, Pause/Settings & Mobile Touch Controls online.');
    this.setProgress(1.0, 'All Delhi Driving Simulator systems ready. Click START DELHI SHIFT.');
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
