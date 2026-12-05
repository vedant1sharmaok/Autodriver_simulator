import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { ASSET_MANIFEST } from './AssetManifest.js';

/**
 * Production AssetManager handling GLTF/GLB, Textures, JSON GeoData, and Audio buffers.
 * Automatically degrades to high-detail runtime builders when optional external GLB
 * packs are absent, while logging exact availability for QA verification.
 */
export class AssetManager {
  constructor() {
    this.loadingManager = new THREE.LoadingManager();
    this.textureLoader = new THREE.TextureLoader(this.loadingManager);
    this.gltfLoader = new GLTFLoader(this.loadingManager);

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    this.gltfLoader.setDRACOLoader(dracoLoader);
    this.dracoLoader = dracoLoader;

    /** @type {Map<string, any>} */
    this.models = new Map();
    /** @type {Map<string, THREE.Texture>} */
    this.textures = new Map();
    /** @type {Map<string, HTMLImageElement>} */
    this.driverPhotos = new Map();
    /** @type {Map<string, any>} */
    this.jsonCache = new Map();

    this.auditReport = {
      externalModelsLoaded: [],
      fallbackModelsActive: [],
      driverPhotosLoaded: [],
      osmExternalLoaded: false
    };
  }

  async urlExists(url) {
    try {
      const response = await fetch(url, { method: 'HEAD' });
      const contentType = response.headers.get('content-type') || '';
      // Avoid Vite SPA HTML fallback false-positives
      if (!response.ok || contentType.includes('text/html')) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  async loadOptionalGLB(key, descriptor) {
    const exists = await this.urlExists(descriptor.path);
    if (!exists) {
      this.auditReport.fallbackModelsActive.push({
        key,
        fallback: descriptor.fallback,
        expectedPath: descriptor.path
      });
      return null;
    }

    try {
      const gltf = await this.gltfLoader.loadAsync(descriptor.path);
      gltf.scene.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      this.models.set(key, gltf);
      this.auditReport.externalModelsLoaded.push(key);
      return gltf;
    } catch (err) {
      console.warn(`[AssetManager] Failed loading GLB "${key}", using fallback:`, err);
      this.auditReport.fallbackModelsActive.push({
        key,
        fallback: descriptor.fallback,
        expectedPath: descriptor.path
      });
      return null;
    }
  }

  async loadImageElement(url) {
    const exists = await this.urlExists(url);
    if (!exists) return null;
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  async loadOptionalTexture(key, descriptor, isColor = true) {
    const exists = await this.urlExists(descriptor.path);
    if (!exists) return null;
    try {
      const tex = await this.textureLoader.loadAsync(descriptor.path);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      if (isColor) {
        tex.colorSpace = THREE.SRGBColorSpace;
      }
      this.textures.set(key, tex);
      return tex;
    } catch {
      return null;
    }
  }

  async loadOptionalJSON(key, path) {
    const exists = await this.urlExists(path);
    if (!exists) return null;
    try {
      const res = await fetch(path);
      if (!res.ok) return null;
      const data = await res.json();
      this.jsonCache.set(key, data);
      return data;
    } catch {
      return null;
    }
  }

  /**
   * Probes and preloads all registered assets with progress callbacks.
   */
  async preloadAll(onProgress = () => {}) {
    const modelEntries = Object.entries(ASSET_MANIFEST.models);
    const photoEntries = Object.entries(ASSET_MANIFEST.driverReferencePhotos);
    const textureEntries = Object.entries(ASSET_MANIFEST.textures);
    const totalTasks = modelEntries.length + photoEntries.length + textureEntries.length + 1;
    let completed = 0;

    const advance = (label) => {
      completed += 1;
      onProgress(Math.min(1, completed / totalTasks), label);
    };

    // 1. Probe 4-angle driver reference images
    for (const [angle, path] of photoEntries) {
      const img = await this.loadImageElement(path);
      if (img) {
        this.driverPhotos.set(angle, img);
        this.auditReport.driverPhotosLoaded.push(angle);
      }
      advance(`Checking driver reference angle: ${angle}`);
    }

    // 2. Probe external GLB models
    for (const [key, desc] of modelEntries) {
      await this.loadOptionalGLB(key, desc);
      advance(`Checking 3D asset: ${key}`);
    }

    // 3. Probe Poly Haven PBR textures
    for (const [key, desc] of textureEntries) {
      const isColor = !key.toLowerCase().includes('normal');
      await this.loadOptionalTexture(key, desc, isColor);
      advance(`Checking PBR texture: ${key}`);
    }

    // 4. Probe cached Delhi OpenStreetMap GeoJSON
    const osmData = await this.loadOptionalJSON('delhiOsm', ASSET_MANIFEST.geoData.delhiOsmCache.path);
    this.auditReport.osmExternalLoaded = Boolean(osmData);
    advance('Checking Delhi OpenStreetMap geospatial dataset');

    return this.auditReport;
  }

  getModel(key) {
    return this.models.get(key) || null;
  }

  getTexture(key) {
    return this.textures.get(key) || null;
  }

  getDriverPhoto(angle) {
    return this.driverPhotos.get(angle) || null;
  }

  setDriverPhotoFromDataURL(angle, dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.driverPhotos.set(angle, img);
        resolve(img);
      };
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  dispose() {
    for (const tex of this.textures.values()) {
      tex.dispose();
    }
    this.textures.clear();
    this.models.clear();
    this.driverPhotos.clear();
    this.jsonCache.clear();
    this.dracoLoader.dispose();
  }
}
