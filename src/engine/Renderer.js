import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { EVENTS } from '../core/EventBus.js';

/**
 * High-end WebGL2 PBR Renderer wrapper.
 * Manages ACES Filmic tone mapping, soft shadow mapping, PMREM environment maps,
 * responsive 16:9 viewport scaling, and live graphics quality preset switching.
 */
export class Renderer {
  constructor(canvas, stateStore, eventBus) {
    this.canvas = canvas;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    const quality = this.stateStore.getQualityConfig();

    this.webgl = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: quality.antialias,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true
    });

    this.webgl.outputColorSpace = THREE.SRGBColorSpace;
    this.webgl.toneMapping = THREE.ACESFilmicToneMapping;
    this.webgl.toneMappingExposure = 1.05;
    this.webgl.shadowMap.enabled = quality.shadowsEnabled;
    this.webgl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.webgl.shadowMap.autoUpdate = true;

    this.pmremGenerator = new THREE.PMREMGenerator(this.webgl);
    this.pmremGenerator.compileEquirectangularShader();

    this.currentQualityKey = this.stateStore.state.settings.graphicsQuality;
    this._onResizeBound = () => this.resize();
    this._resizeObserver = null;

    this._initResizeHandling();
    this.applyQualityPreset(this.currentQualityKey);

    this._unsubQuality = this.eventBus.on(EVENTS.QUALITY_CHANGED, (presetKey) => {
      this.applyQualityPreset(presetKey);
    });
  }

  _initResizeHandling() {
    window.addEventListener('resize', this._onResizeBound);
    window.addEventListener('orientationchange', this._onResizeBound);

    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this._resizeObserver = new ResizeObserver(() => this.resize());
      this._resizeObserver.observe(this.canvas.parentElement);
    }

    this.resize();
  }

  applyQualityPreset(presetKey) {
    const preset = CONFIG.GRAPHICS_PRESETS[presetKey] || CONFIG.GRAPHICS_PRESETS.medium;
    this.currentQualityKey = presetKey;

    const dpr = Math.min(window.devicePixelRatio || 1, preset.pixelRatioMax);
    this.webgl.setPixelRatio(dpr);
    this.webgl.shadowMap.enabled = preset.shadowsEnabled;
    this.webgl.shadowMap.needsUpdate = true;

    this.resize();
  }

  resize() {
    const parent = this.canvas.parentElement;
    const width = Math.max(320, parent ? parent.clientWidth : window.innerWidth);
    const height = Math.max(180, parent ? parent.clientHeight : window.innerHeight);

    this.webgl.setSize(width, height, false);
    this.width = width;
    this.height = height;
    this.aspect = width / height;
  }

  /**
   * Generates a physically based prefiltered environment map from a sky scene
   * for metallic reflections on vehicle panels, windscreens, and wet Delhi roads.
   */
  bakeEnvironmentFromScene(skyScene) {
    return this.pmremGenerator.fromScene(skyScene, 0.04);
  }

  setExposure(exposure) {
    this.webgl.toneMappingExposure = exposure;
  }

  render(scene, camera) {
    if (camera.aspect !== this.aspect) {
      camera.aspect = this.aspect;
      camera.updateProjectionMatrix();
    }
    this.webgl.render(scene, camera);
  }

  getRenderStats() {
    const info = this.webgl.info;
    return {
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures
    };
  }

  dispose() {
    window.removeEventListener('resize', this._onResizeBound);
    window.removeEventListener('orientationchange', this._onResizeBound);
    this._resizeObserver?.disconnect();
    this._unsubQuality?.();
    this.pmremGenerator.dispose();
    this.webgl.dispose();
  }
}
