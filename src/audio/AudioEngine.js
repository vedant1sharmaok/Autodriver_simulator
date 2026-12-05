import * as THREE from 'three';
import { EVENTS } from '../core/EventBus.js';

/**
 * Core Web Audio API Spatial Audio Engine.
 *
 * Manages:
 *  - Safe browser AudioContext unlock on first user interaction (Desktop & Android Chrome)
 *  - Four independent GainNode buses (`master`, `engine`, `ambience`, `sfx`) synced live
 *    with `StateStore.state.settings`
 *  - Soft dynamics limiter on the master output so layered horns & collisions never clip
 *  - 3D spatial `AudioListener` synchronized every frame to `CameraRig.camera`
 *  - Reusable procedural noise buffers (white, pink, brown) shared across VehicleAudio
 *    and DelhiAmbience for zero runtime audio-buffer allocation
 */
export class AudioEngine {
  constructor({ cameraRig, stateStore, eventBus }) {
    this.cameraRig = cameraRig;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    this.ctx = null;
    this.isUnlocked = false;
    this.isMutedByPause = false;

    // Master & Category Buses
    this.masterGain = null;
    this.limiter = null;
    this.buses = {
      engine: null,
      ambience: null,
      sfx: null
    };

    // Cached noise AudioBuffers
    this.noiseBuffers = {
      white: null,
      pink: null,
      brown: null
    };

    // Scratch math objects for zero-GC spatial listener updates
    this._camPos = new THREE.Vector3();
    this._camFwd = new THREE.Vector3();
    this._camUp = new THREE.Vector3();
    this._camQuat = new THREE.Quaternion();

    this._onUnlockCallbacks = [];
    this._bindEvents();
  }

  _bindEvents() {
    this._unsubPause = this.eventBus.on(EVENTS.ENGINE_PAUSED, () => {
      this.isMutedByPause = true;
      this.syncVolumes();
    });

    this._unsubResume = this.eventBus.on(EVENTS.ENGINE_RESUMED, () => {
      this.isMutedByPause = false;
      this.syncVolumes();
    });

    // Fallback unlock listener in case user interacts before clicking Start
    this._gestureUnlockBound = () => {
      this.unlock();
    };
    window.addEventListener('pointerdown', this._gestureUnlockBound, { passive: true });
    window.addEventListener('keydown', this._gestureUnlockBound, { passive: true });
  }

  onUnlocked(callback) {
    if (this.isUnlocked && this.ctx) {
      callback(this);
      return;
    }
    this._onUnlockCallbacks.push(callback);
  }

  /**
   * Initializes and resumes the Web Audio API context cleanly inside a user gesture.
   */
  async unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -6;
      this.limiter.knee.value = 12;
      this.limiter.ratio.value = 8;
      this.limiter.attack.value = 0.004;
      this.limiter.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;

      this.buses.engine = this.ctx.createGain();
      this.buses.ambience = this.ctx.createGain();
      this.buses.sfx = this.ctx.createGain();

      this.buses.engine.connect(this.masterGain);
      this.buses.ambience.connect(this.masterGain);
      this.buses.sfx.connect(this.masterGain);

      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.ctx.destination);

      this._generateNoiseBuffers();
    }

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }

    if (!this.isUnlocked && this.ctx.state === 'running') {
      this.isUnlocked = true;
      this.syncVolumes();
      window.removeEventListener('pointerdown', this._gestureUnlockBound);
      window.removeEventListener('keydown', this._gestureUnlockBound);

      const cbs = this._onUnlockCallbacks.splice(0, this._onUnlockCallbacks.length);
      for (const cb of cbs) {
        try {
          cb(this);
        } catch (err) {
          console.error('[AudioEngine] Unlock subscriber error:', err);
        }
      }
    }

    return this.isUnlocked;
  }

  _generateNoiseBuffers() {
    const sr = this.ctx.sampleRate;
    const len = sr * 3; // 3-second seamless noise buffers

    // 1. White Noise (sparks, rain ticks, glass shatter)
    const whiteBuf = this.ctx.createBuffer(1, len, sr);
    const whiteData = whiteBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }

    // 2. Pink Noise (rain sheet, tire skid, market ambience)
    const pinkBuf = this.ctx.createBuffer(1, len, sr);
    const pinkData = pinkBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pinkData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }

    // 3. Brown Noise (distant Delhi arterial rumble, wind, thunder)
    const brownBuf = this.ctx.createBuffer(1, len, sr);
    const brownData = brownBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * w) / 1.02;
      brownData[i] = lastOut * 3.2;
    }

    this.noiseBuffers.white = whiteBuf;
    this.noiseBuffers.pink = pinkBuf;
    this.noiseBuffers.brown = brownBuf;
  }

  /**
   * Synchronizes all gain buses smoothly with live Settings UI values.
   */
  syncVolumes() {
    if (!this.ctx || !this.masterGain) return;
    const s = this.stateStore.state.settings;
    const now = this.ctx.currentTime;
    const master = this.isMutedByPause ? 0.0 : Math.min(1, Math.max(0, s.masterVolume ?? 0.85));

    this.masterGain.gain.setTargetAtTime(master, now, 0.04);
    this.buses.engine.gain.setTargetAtTime(Math.min(1, Math.max(0, s.engineVolume ?? 0.72)), now, 0.04);
    this.buses.ambience.gain.setTargetAtTime(Math.min(1, Math.max(0, s.ambienceVolume ?? 0.65)), now, 0.04);
    this.buses.sfx.gain.setTargetAtTime(Math.min(1, Math.max(0, s.sfxVolume ?? 0.80)), now, 0.04);
  }

  /**
   * Creates a 3D spatialized PannerNode positioned in Delhi world space.
   */
  createSpatialPanner(worldPos, refDistance = 6, maxDistance = 95, rolloffFactor = 1.25) {
    if (!this.ctx) return null;
    const panner = this.ctx.createPanner();
    panner.panningModel = 'equalpower';
    panner.distanceModel = 'inverse';
    panner.refDistance = refDistance;
    panner.maxDistance = maxDistance;
    panner.rolloffFactor = rolloffFactor;

    if (worldPos) {
      this.setPannerPosition(panner, worldPos.x, worldPos.y ?? 1.2, worldPos.z);
    }
    return panner;
  }

  setPannerPosition(panner, x, y, z) {
    if (!panner || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (panner.positionX) {
      panner.positionX.setTargetAtTime(x, now, 0.02);
      panner.positionY.setTargetAtTime(y, now, 0.02);
      panner.positionZ.setTargetAtTime(z, now, 0.02);
    } else if (panner.setPosition) {
      panner.setPosition(x, y, z);
    }
  }

  /**
   * Updates the Web Audio 3D AudioListener position & orientation from CameraRig.
   */
  update() {
    if (!this.isUnlocked || !this.ctx || !this.cameraRig?.camera) return;

    const cam = this.cameraRig.camera;
    cam.getWorldPosition(this._camPos);
    cam.getWorldQuaternion(this._camQuat);
    this._camFwd.set(0, 0, -1).applyQuaternion(this._camQuat).normalize();
    this._camUp.set(0, 1, 0).applyQuaternion(this._camQuat).normalize();

    const listener = this.ctx.listener;
    const now = this.ctx.currentTime;

    if (listener.positionX) {
      listener.positionX.setTargetAtTime(this._camPos.x, now, 0.02);
      listener.positionY.setTargetAtTime(this._camPos.y, now, 0.02);
      listener.positionZ.setTargetAtTime(this._camPos.z, now, 0.02);
      listener.forwardX.setTargetAtTime(this._camFwd.x, now, 0.02);
      listener.forwardY.setTargetAtTime(this._camFwd.y, now, 0.02);
      listener.forwardZ.setTargetAtTime(this._camFwd.z, now, 0.02);
      listener.upX.setTargetAtTime(this._camUp.x, now, 0.02);
      listener.upY.setTargetAtTime(this._camUp.y, now, 0.02);
      listener.upZ.setTargetAtTime(this._camUp.z, now, 0.02);
    } else if (listener.setPosition) {
      listener.setPosition(this._camPos.x, this._camPos.y, this._camPos.z);
      listener.setOrientation(
        this._camFwd.x,
        this._camFwd.y,
        this._camFwd.z,
        this._camUp.x,
        this._camUp.y,
        this._camUp.z
      );
    }
  }

  dispose() {
    this._unsubPause?.();
    this._unsubResume?.();
    window.removeEventListener('pointerdown', this._gestureUnlockBound);
    window.removeEventListener('keydown', this._gestureUnlockBound);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.isUnlocked = false;
  }
}
