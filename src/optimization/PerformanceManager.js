import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { EVENTS } from '../core/EventBus.js';

/**
 * Adaptive Runtime Performance, Distance LOD, Shadow Culling & Memory Manager.
 *
 * Optimizes frame pacing on both Android mobile GPUs and Desktop browsers:
 *  - Distance-tiered shadow & visibility LOD for Indian NPCs and Delhi Traffic
 *    (full shadow casting within 42m, shadow-off mesh rendering up to draw cap,
 *     complete visibility culling beyond distance horizon)
 *  - World chunk frustum culling checks & dynamic active chunk radius adjustment
 *  - Adaptive Device Pixel Ratio (DPR) governor that trims resolution slightly
 *    when sustained FPS drops below 32 FPS and restores smoothly once above 52 FPS
 *  - WebGL context-loss resilience (`webglcontextlost` / `webglcontextrestored`)
 *  - Structured diagnostics snapshot for QA profiling (`getPerformanceReport`)
 */
export class PerformanceManager {
  constructor({
    engine,
    renderer,
    cameraRig,
    worldStreamer,
    npcManager,
    trafficManager,
    stateStore,
    eventBus
  }) {
    this.engine = engine;
    this.renderer = renderer;
    this.cameraRig = cameraRig;
    this.worldStreamer = worldStreamer;
    this.npcManager = npcManager;
    this.trafficManager = trafficManager;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    this.shadowCullDistSq = 42 * 42;
    this.npcCullDistSq = 128 * 128;
    this.trafficCullDistSq = 185 * 185;

    // Adaptive DPR scaling bounds
    this.dynamicDprScale = 1.0;
    this._minDprScale = 0.68;
    this._fpsWindowTimer = 0;
    this._lowFpsStreak = 0;
    this._highFpsStreak = 0;
    this._lodTickTimer = 0;

    // Frustum culling scratch objects (zero per-frame GC allocation)
    this._frustum = new THREE.Frustum();
    this._projScreenMatrix = new THREE.Matrix4();
    this._chunkBox = new THREE.Box3();
    this._focusPos = new THREE.Vector3();

    this._applyPresetBudgets();
    this._bindEvents();
  }

  _bindEvents() {
    this._unsubQuality = this.eventBus.on(EVENTS.QUALITY_CHANGED, () => {
      this.dynamicDprScale = 1.0;
      this._lowFpsStreak = 0;
      this._highFpsStreak = 0;
      this._applyPresetBudgets();
    });

    const canvas = this.renderer?.canvas;
    if (canvas) {
      this._onContextLost = (e) => {
        e.preventDefault();
        this.engine?.pause();
        console.warn('[PerformanceManager] WebGL context lost — simulation paused cleanly.');
      };
      this._onContextRestored = () => {
        this.renderer?.applyQualityPreset(this.stateStore.state.settings.graphicsQuality);
        this.engine?.resume();
        console.info('[PerformanceManager] WebGL context restored — rendering resumed.');
      };
      canvas.addEventListener('webglcontextlost', this._onContextLost, false);
      canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);
    }
  }

  _applyPresetBudgets() {
    const key = this.stateStore.state.settings.graphicsQuality || 'medium';
    const preset = CONFIG.GRAPHICS_PRESETS[key] || CONFIG.GRAPHICS_PRESETS.medium;

    if (key === 'low') {
      this.shadowCullDistSq = 26 * 26;
      this.npcCullDistSq = 86 * 86;
      this.trafficCullDistSq = 135 * 135;
      if (this.worldStreamer) this.worldStreamer.activeRadius = 1;
    } else if (key === 'medium') {
      this.shadowCullDistSq = 38 * 38;
      this.npcCullDistSq = 115 * 115;
      this.trafficCullDistSq = 165 * 165;
      if (this.worldStreamer) this.worldStreamer.activeRadius = 2;
    } else if (key === 'high') {
      this.shadowCullDistSq = 54 * 54;
      this.npcCullDistSq = 135 * 135;
      this.trafficCullDistSq = 195 * 195;
      if (this.worldStreamer) this.worldStreamer.activeRadius = 2;
    } else {
      // ultra
      this.shadowCullDistSq = 72 * 72;
      this.npcCullDistSq = 150 * 150;
      this.trafficCullDistSq = 220 * 220;
      if (this.worldStreamer) this.worldStreamer.activeRadius = 2;
    }

    if (this.cameraRig?.camera) {
      this.cameraRig.camera.far = Math.max(600, preset.drawDistance * 1.15);
      this.cameraRig.camera.updateProjectionMatrix();
    }
  }

  _setBranchShadowCast(object3D, enabled) {
    if (object3D.userData._lodShadowState === enabled) return;
    object3D.userData._lodShadowState = enabled;
    object3D.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = enabled;
      }
    });
  }

  /**
   * Applies distance-based LOD visibility & shadow-casting culling across
   * NPCs, Traffic vehicles, and streamed Delhi world chunks.
   */
  _updateSpatialLODAndFrustum(focusPos) {
    const cam = this.cameraRig?.camera;
    if (!cam) return;

    cam.updateMatrixWorld();
    this._projScreenMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._projScreenMatrix);

    // 1. Chunk-level Frustum Culling for WorldStreamer
    if (this.worldStreamer?.activeChunks) {
      const size = this.worldStreamer.chunkSize;
      for (const [key, chunk] of this.worldStreamer.activeChunks.entries()) {
        const [cxStr, czStr] = key.split(',');
        const minX = Number(cxStr) * size - 20;
        const minZ = Number(czStr) * size - 20;
        this._chunkBox.min.set(minX, -5, minZ);
        this._chunkBox.max.set(minX + size + 40, 65, minZ + size + 40);
        chunk.group.visible = this._frustum.intersectsBox(this._chunkBox);
      }
    }

    // 2. NPC Distance Visibility + Shadow-Cast Tiering
    if (this.npcManager) {
      const npcs = this.npcManager.getActiveNPCs();
      for (let i = 0; i < npcs.length; i++) {
        const npc = npcs[i];
        if (npc.isBoarded) {
          npc.rig.root.visible = true;
          this._setBranchShadowCast(npc.rig.root, true);
          continue;
        }
        const dSq = npc.position.distanceToSquared(focusPos);
        const visible = dSq <= this.npcCullDistSq;
        npc.rig.root.visible = visible;
        if (visible) {
          this._setBranchShadowCast(npc.rig.root, dSq <= this.shadowCullDistSq);
        }
      }
    }

    // 3. Traffic Distance Visibility + Shadow-Cast Tiering
    if (this.trafficManager) {
      const vehicles = this.trafficManager.getActiveVehicles();
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        const dSq = v.position.distanceToSquared(focusPos);
        const visible = dSq <= this.trafficCullDistSq;
        v.root.visible = visible;
        if (visible) {
          this._setBranchShadowCast(v.root, dSq <= this.shadowCullDistSq * 1.35);
        }
      }
    }
  }

  /**
   * Smoothly scales WebGL pixel ratio if sustained FPS drops on mobile devices.
   */
  _evaluateAdaptiveDPR() {
    const fps = this.engine?.fps ?? 60;
    const preset = this.stateStore.getQualityConfig();
    const baseDpr = Math.min(window.devicePixelRatio || 1, preset.pixelRatioMax);

    if (fps < 30) {
      this._lowFpsStreak += 1;
      this._highFpsStreak = 0;
      if (this._lowFpsStreak >= 2 && this.dynamicDprScale > this._minDprScale) {
        this.dynamicDprScale = Math.max(this._minDprScale, this.dynamicDprScale - 0.12);
        this.renderer.webgl.setPixelRatio(Math.max(0.75, baseDpr * this.dynamicDprScale));
        this._lowFpsStreak = 0;
      }
    } else if (fps >= 54) {
      this._highFpsStreak += 1;
      this._lowFpsStreak = 0;
      if (this._highFpsStreak >= 3 && this.dynamicDprScale < 1.0) {
        this.dynamicDprScale = Math.min(1.0, this.dynamicDprScale + 0.08);
        this.renderer.webgl.setPixelRatio(baseDpr * this.dynamicDprScale);
        this._highFpsStreak = 0;
      }
    } else {
      this._lowFpsStreak = 0;
      this._highFpsStreak = 0;
    }
  }

  getPerformanceReport() {
    const stats = this.renderer.getRenderStats();
    const visibleNPCs = this.npcManager
      ? this.npcManager.getActiveNPCs().filter((n) => n.rig.root.visible).length
      : 0;
    const visibleTraffic = this.trafficManager
      ? this.trafficManager.getActiveVehicles().filter((v) => v.root.visible).length
      : 0;

    return {
      fps: this.engine?.fps ?? 0,
      preset: this.stateStore.state.settings.graphicsQuality,
      dynamicDprScale: Number(this.dynamicDprScale.toFixed(2)),
      activeChunks: this.worldStreamer?.activeChunks?.size ?? 0,
      visibleNPCs,
      totalNPCs: this.npcManager?.getActiveNPCs()?.length ?? 0,
      visibleTraffic,
      totalTraffic: this.trafficManager?.getActiveVehicles()?.length ?? 0,
      ...stats
    };
  }

  update(dt, focusPos) {
    if (!focusPos) return;
    this._focusPos.copy(focusPos);

    // Run spatial LOD & frustum culling at ~6 Hz (zero noticeable pop-in, minimal CPU cost)
    this._lodTickTimer += dt;
    if (this._lodTickTimer >= 0.16) {
      this._lodTickTimer = 0;
      this._updateSpatialLODAndFrustum(this._focusPos);
    }

    // Evaluate adaptive DPR every 2.0 seconds
    this._fpsWindowTimer += dt;
    if (this._fpsWindowTimer >= 2.0) {
      this._fpsWindowTimer = 0;
      this._evaluateAdaptiveDPR();
    }
  }

  dispose() {
    this._unsubQuality?.();
    const canvas = this.renderer?.canvas;
    if (canvas && this._onContextLost) {
      canvas.removeEventListener('webglcontextlost', this._onContextLost);
      canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
    }
  }
}
