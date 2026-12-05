import { CONFIG } from './core/Config.js';
import { EventBus } from './core/EventBus.js';
import { StateStore } from './core/StateStore.js';
import { AssetManager } from './core/AssetManager.js';
import { GameEngine } from './engine/GameEngine.js';
import { FaceProjectionMapper } from './characters/FaceProjectionMapper.js';
import { DriverBuilder } from './characters/DriverBuilder.js';
import { DriverAnimator } from './characters/DriverAnimator.js';
import { FaceStudioModal } from './characters/FaceStudioModal.js';

/**
 * Application Bootstrap for Delhi Auto-Rickshaw Driving Simulator.
 * Mounts WebGL2 GameEngine, 6ft Slender Human Driver Reconstruction,
 * 4-Angle Face Photo Studio, and progressive subsystems.
 */
class DelhiSimulatorApp {
  constructor() {
    this.eventBus = new EventBus();
    this.stateStore = new StateStore();
    this.assetManager = new AssetManager();
    this.engine = null;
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

    // Quick inspection shortcuts (extended by full InputManager in CHUNK 013)
    window.addEventListener('keydown', (e) => {
      if (!this.engine?.isRunning) return;
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

      if (e.code === 'KeyE' && this.driverAnimator) {
        this.driverAnimator.toggleEnterExit();
      } else if (e.code === 'KeyF' && this.faceStudioModal) {
        this.faceStudioModal.toggle();
      }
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
    this.logDiagnostic(`Geo Origin: India Gate (${CONFIG.WORLD_GEO.originLat}, ${CONFIG.WORLD_GEO.originLon})`);

    const report = await this.assetManager.preloadAll((progress, label) => {
      this.setProgress(progress * 0.65, label);
    });

    this.logDiagnostic(
      `External GLBs: ${report.externalModelsLoaded.length} | Sculpted fallbacks: ${report.fallbackModelsActive.length}`
    );

    this.setProgress(0.75, 'Initializing WebGL2 PBR Renderer, Delhi Sky & Camera Rig...');
    const engine = new GameEngine({
      canvas: this.dom.canvas,
      eventBus: this.eventBus,
      stateStore: this.stateStore,
      assetManager: this.assetManager
    });

    this.setProgress(0.88, 'Reconstructing 6ft Slender Human Driver & Skeletal Rig...');
    this.faceMapper = new FaceProjectionMapper(this.assetManager, this.stateStore, this.eventBus);
    const driverBuilder = new DriverBuilder(this.assetManager, this.faceMapper);
    this.driver = driverBuilder.build();
    this.driverAnimator = new DriverAnimator(this.driver, this.eventBus);
    this.driverAnimator.setPoseImmediate('STANDING'); // Standing preview until auto mounts in CHUNK 004

    engine.scene.add(this.driver.root);
    engine.registerSystem('driverAnimator', this.driverAnimator);
    engine.cameraRig.setTarget(this.driver.root);
    engine.cameraRig.setMode('ORBIT_INSPECT');

    this.faceStudioModal = new FaceStudioModal(
      this.dom.modalRoot,
      this.faceMapper,
      engine.cameraRig
    );

    this.attachEngine(engine);

    this.logDiagnostic(
      `Driver reconstructed (${CONFIG.DRIVER_SPEC.heightMeters}m slender rig, ${
        this.driver.isExternalGLB ? 'External GLB' : 'Sculpted Craniofacial + Skeletal Mesh'
      }).`
    );
    this.logDiagnostic('Controls: [C] Camera | [E] Seated/Standing | [F] 4-Angle Face Mapper | [T] Time | [Shift+R] Weather');
    this.setProgress(1.0, 'Driver & Engine ready. Click START DELHI SHIFT to inspect.');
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
