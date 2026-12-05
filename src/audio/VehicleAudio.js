import * as THREE from 'three';
import { EVENTS } from '../core/EventBus.js';

/**
 * Procedural Indian Bajaj RE CNG Auto-Rickshaw Audio Synthesizer.
 *
 * Synthesizes authentic mechanical & physical vehicle acoustics in real time:
 *  - Signature single-cylinder 4-stroke CNG auto-rickshaw engine ("phut-phut-phut"
 *    low-end exhaust pulse + harmonic throttle growl + misfire sputter when damaged)
 *  - Classic Delhi auto-rickshaw dual-tone horn (`[H]` key / mobile horn button)
 *  - Dynamic tire skid screech on dry tarmac & water-spray hiss during Monsoon rain
 *  - Mechanical drum-brake friction squeal under heavy braking
 *  - Layered collision impact thud + crumpled sheet-metal clang + tempered glass crack
 *  - CNG refuel pressurized gas hiss, garage air-wrench repair & driver footsteps
 */
export class VehicleAudio {
  constructor({ audioEngine, vehiclePhysics, driverAnimator, environment, stateStore, eventBus }) {
    this.audio = audioEngine;
    this.vehicle = vehiclePhysics;
    this.driverAnimator = driverAnimator;
    this.environment = environment;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    this._initialized = false;

    // Continuous Engine Nodes
    this._engineOscMain = null;
    this._engineOscHarm = null;
    this._engineLfo = null;
    this._engineLfoGain = null;
    this._engineFilter = null;
    this._engineGain = null;
    this._exhaustNoiseGain = null;

    // Continuous Skid / Wet Tire & Brake Squeal Nodes
    this._skidFilter = null;
    this._skidGain = null;
    this._brakeOsc = null;
    this._brakeGain = null;

    // Player Auto-Rickshaw Horn Nodes
    this._hornOscA = null;
    this._hornOscB = null;
    this._hornGain = null;

    // Footstep cadence tracker during Enter/Exit
    this._footstepTimer = 0;
    this._sputterPhase = 0;
    this._lastCrackLevel = this.stateStore.state.vehicle.windscreenCrackLevel || 0;

    this._bindEvents();
    this.audio.onUnlocked(() => this._initAudioGraph());
  }

  _bindEvents() {
    this._unsubHorn = this.eventBus.on(EVENTS.VEHICLE_HORN, (payload) => {
      // Ignore AI traffic horns here (handled spatially by DelhiAmbience)
      if (!payload || payload.source === 'traffic') return;
      this.setPlayerHorn(Boolean(payload.active));
    });

    this._unsubCollision = this.eventBus.on(EVENTS.VEHICLE_COLLISION, (payload) => {
      if (!payload) return;
      this.playCollisionImpact(payload.severity01 || 0.35, payload.otherType || 'world');
    });

    this._unsubDamaged = this.eventBus.on(EVENTS.VEHICLE_DAMAGED, (payload) => {
      if (!payload) return;
      if ((payload.windscreenCrackLevel || 0) > this._lastCrackLevel) {
        this._lastCrackLevel = payload.windscreenCrackLevel;
        this.playWindscreenCrack();
      }
    });

    this._unsubRepaired = this.eventBus.on(EVENTS.VEHICLE_REPAIRED, () => {
      this._lastCrackLevel = 0;
      this.playRepairWrenchSFX();
    });

    this._unsubRefueled = this.eventBus.on(EVENTS.VEHICLE_REFUELED, () => {
      this.playCNGRefuelHiss();
    });
  }

  _initAudioGraph() {
    if (this._initialized || !this.audio.ctx) return;
    const ctx = this.audio.ctx;

    // -------------------------------------------------------------------------
    // 1. BAJAJ RE SINGLE-CYLINDER CNG ENGINE SYNTHESIS
    // -------------------------------------------------------------------------
    this._engineGain = ctx.createGain();
    this._engineGain.gain.value = 0.001;
    this._engineGain.connect(this.audio.buses.engine);

    this._engineFilter = ctx.createBiquadFilter();
    this._engineFilter.type = 'lowpass';
    this._engineFilter.frequency.value = 340;
    this._engineFilter.Q.value = 2.4;
    this._engineFilter.connect(this._engineGain);

    // Subtle waveshaper gives authentic gritty Indian auto exhaust character
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = Math.tanh(x * 2.6);
    }
    shaper.curve = curve;
    shaper.connect(this._engineFilter);

    // Primary cylinder firing sawtooth + 2nd harmonic triangle
    this._engineOscMain = ctx.createOscillator();
    this._engineOscMain.type = 'sawtooth';
    this._engineOscMain.frequency.value = 34;

    this._engineOscHarm = ctx.createOscillator();
    this._engineOscHarm.type = 'triangle';
    this._engineOscHarm.frequency.value = 68;

    const mainMix = ctx.createGain();
    mainMix.gain.value = 0.55;
    const harmMix = ctx.createGain();
    harmMix.gain.value = 0.30;

    this._engineOscMain.connect(mainMix);
    this._engineOscHarm.connect(harmMix);
    mainMix.connect(shaper);
    harmMix.connect(shaper);

    // Amplitude-modulation firing thump ("phut-phut-phut" idle pulse)
    this._engineLfo = ctx.createOscillator();
    this._engineLfo.type = 'sine';
    this._engineLfo.frequency.value = 13;
    this._engineLfoGain = ctx.createGain();
    this._engineLfoGain.gain.value = 0.08;
    this._engineLfo.connect(this._engineLfoGain);
    this._engineLfoGain.connect(this._engineGain.gain);

    // Mechanical exhaust air puff noise
    const exhaustNoise = ctx.createBufferSource();
    exhaustNoise.buffer = this.audio.noiseBuffers.brown;
    exhaustNoise.loop = true;
    const exhaustBand = ctx.createBiquadFilter();
    exhaustBand.type = 'bandpass';
    exhaustBand.frequency.value = 180;
    exhaustBand.Q.value = 1.1;
    this._exhaustNoiseGain = ctx.createGain();
    this._exhaustNoiseGain.gain.value = 0.14;
    exhaustNoise.connect(exhaustBand);
    exhaustBand.connect(this._exhaustNoiseGain);
    this._exhaustNoiseGain.connect(this._engineGain);

    this._engineOscMain.start();
    this._engineOscHarm.start();
    this._engineLfo.start();
    exhaustNoise.start();
    this._exhaustNoiseSource = exhaustNoise;

    // -------------------------------------------------------------------------
    // 2. DUAL-TONE INDIAN AUTO-RICKSHAW HORN (415 Hz + 518 Hz)
    // -------------------------------------------------------------------------
    this._hornGain = ctx.createGain();
    this._hornGain.gain.value = 0.0;
    this._hornGain.connect(this.audio.buses.sfx);

    const hornFilter = ctx.createBiquadFilter();
    hornFilter.type = 'bandpass';
    hornFilter.frequency.value = 1150;
    hornFilter.Q.value = 1.4;
    hornFilter.connect(this._hornGain);

    this._hornOscA = ctx.createOscillator();
    this._hornOscA.type = 'sawtooth';
    this._hornOscA.frequency.value = 415;

    this._hornOscB = ctx.createOscillator();
    this._hornOscB.type = 'sawtooth';
    this._hornOscB.frequency.value = 518;

    this._hornOscA.connect(hornFilter);
    this._hornOscB.connect(hornFilter);
    this._hornOscA.start();
    this._hornOscB.start();

    // -------------------------------------------------------------------------
    // 3. TIRE SKID / WET ROAD SPRAY & DRUM BRAKE SQUEAL
    // -------------------------------------------------------------------------
    const skidSrc = ctx.createBufferSource();
    skidSrc.buffer = this.audio.noiseBuffers.pink;
    skidSrc.loop = true;
    this._skidFilter = ctx.createBiquadFilter();
    this._skidFilter.type = 'bandpass';
    this._skidFilter.frequency.value = 1350;
    this._skidFilter.Q.value = 4.2;
    this._skidGain = ctx.createGain();
    this._skidGain.gain.value = 0.0;
    skidSrc.connect(this._skidFilter);
    this._skidFilter.connect(this._skidGain);
    this._skidGain.connect(this.audio.buses.sfx);
    skidSrc.start();
    this._skidSource = skidSrc;

    this._brakeOsc = ctx.createOscillator();
    this._brakeOsc.type = 'sine';
    this._brakeOsc.frequency.value = 2150;
    this._brakeGain = ctx.createGain();
    this._brakeGain.gain.value = 0.0;
    this._brakeOsc.connect(this._brakeGain);
    this._brakeGain.connect(this.audio.buses.sfx);
    this._brakeOsc.start();

    this._initialized = true;
  }

  setPlayerHorn(active) {
    if (!this._initialized || !this.audio.ctx || !this._hornGain) return;
    const now = this.audio.ctx.currentTime;
    this._hornGain.gain.setTargetAtTime(active ? 0.28 : 0.0, now, active ? 0.012 : 0.025);
  }

  /**
   * Layered realistic impact thud + crumpled auto-rickshaw sheet-metal clang.
   */
  playCollisionImpact(severity01, otherType = 'world') {
    if (!this._initialized || !this.audio.ctx) return;
    const ctx = this.audio.ctx;
    const now = ctx.currentTime;
    const sev = THREE.MathUtils.clamp(severity01, 0.1, 1.0);

    // 1. Sub-bass body impact thump
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(125 + sev * 45, now);
    thudOsc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
    thudGain.gain.setValueAtTime(0.45 * sev, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    thudOsc.connect(thudGain);
    thudGain.connect(this.audio.buses.sfx);
    thudOsc.start(now);
    thudOsc.stop(now + 0.30);

    // 2. Sheet-metal crunch burst (filtered white noise)
    const crunch = ctx.createBufferSource();
    crunch.buffer = this.audio.noiseBuffers.white;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = otherType === 'traffic_vehicle' ? 980 : 620;
    bp.Q.value = 1.6;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.38 * sev, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18 + sev * 0.22);
    crunch.connect(bp);
    bp.connect(cGain);
    cGain.connect(this.audio.buses.sfx);
    crunch.start(now);
    crunch.stop(now + 0.42);
  }

  playWindscreenCrack() {
    if (!this._initialized || !this.audio.ctx) return;
    const ctx = this.audio.ctx;
    const now = ctx.currentTime;

    const glass = ctx.createBufferSource();
    glass.buffer = this.audio.noiseBuffers.white;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    glass.connect(hp);
    hp.connect(g);
    g.connect(this.audio.buses.sfx);
    glass.start(now);
    glass.stop(now + 0.24);
  }

  playCNGRefuelHiss() {
    if (!this._initialized || !this.audio.ctx) return;
    const ctx = this.audio.ctx;
    const now = ctx.currentTime;

    const hiss = ctx.createBufferSource();
    hiss.buffer = this.audio.noiseBuffers.white;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4200, now);
    bp.frequency.linearRampToValueAtTime(2400, now + 0.9);
    bp.Q.value = 2.0;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    hiss.connect(bp);
    bp.connect(g);
    g.connect(this.audio.buses.sfx);
    hiss.start(now);
    hiss.stop(now + 1.05);
  }

  playRepairWrenchSFX() {
    if (!this._initialized || !this.audio.ctx) return;
    const ctx = this.audio.ctx;
    const now = ctx.currentTime;

    // Two crisp pneumatic garage wrench pulses
    for (const offset of [0, 0.26]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(620, now + offset);
      osc.frequency.linearRampToValueAtTime(980, now + offset + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
      osc.connect(g);
      g.connect(this.audio.buses.sfx);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    }
  }

  playFootstep() {
    if (!this._initialized || !this.audio.ctx) return;
    const ctx = this.audio.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.audio.noiseBuffers.brown;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.audio.buses.sfx);
    src.start(now);
    src.stop(now + 0.10);
  }

  update(dt) {
    if (!this._initialized || !this.audio.ctx || !this.vehicle) return;

    const ctx = this.audio.ctx;
    const now = ctx.currentTime;
    const vState = this.stateStore.state.vehicle;

    const hasFuel = vState.fuelKg > 0.01;
    const rpm = hasFuel ? Math.max(950, this.vehicle.rpm || 1100) : 0;
    const throttle = this.vehicle.controls.throttle || 0;
    const brake = this.vehicle.controls.brake || 0;
    const speedKmh = this.vehicle.getSpeedKmh();
    const slip = this.vehicle.slipRatio || 0;
    const wetness = this.environment ? this.environment.roadWetness : 0;

    // 1. Update Bajaj RE Single-Cylinder CNG Engine Acoustics
    if (hasFuel) {
      // Single-cylinder 4-stroke fires once every 2 revolutions -> fundamental ~ rpm / 120 * harmonic
      const firingHz = THREE.MathUtils.clamp((rpm / 60) * 1.65, 24, 175);
      const lfoHz = THREE.MathUtils.clamp(rpm / 120, 9, 46);

      // Authentic sputter/cough if engine health is critically damaged
      let sputterMult = 1.0;
      if (vState.engineHealth < 52) {
        this._sputterPhase += dt * 22;
        if (Math.sin(this._sputterPhase) * Math.cos(this._sputterPhase * 0.43) > 0.58) {
          sputterMult = 0.48;
        }
      }

      const targetVol = (0.14 + throttle * 0.13 + Math.min(0.08, speedKmh * 0.0015)) * sputterMult;
      const cutoffHz = 260 + (rpm / 6000) * 950 + throttle * 420;

      this._engineOscMain.frequency.setTargetAtTime(firingHz, now, 0.045);
      this._engineOscHarm.frequency.setTargetAtTime(firingHz * 2.02, now, 0.045);
      this._engineLfo.frequency.setTargetAtTime(lfoHz, now, 0.05);
      this._engineFilter.frequency.setTargetAtTime(cutoffHz, now, 0.05);
      this._engineGain.gain.setTargetAtTime(targetVol, now, 0.05);
      this._exhaustNoiseGain.gain.setTargetAtTime(0.10 + throttle * 0.16, now, 0.05);
    } else {
      this._engineGain.gain.setTargetAtTime(0.0001, now, 0.12);
    }

    // 2. Tire Skid Screech (dry tarmac) or Wet Road Tire Spray (Monsoon rain)
    const drySkidVol = slip > 0.22 && speedKmh > 14 ? Math.min(0.24, (slip - 0.2) * 0.42) : 0;
    const wetSprayVol = wetness > 0.25 && speedKmh > 10 ? wetness * Math.min(0.16, speedKmh * 0.0032) : 0;
    const combinedTireVol = Math.max(drySkidVol, wetSprayVol);

    this._skidFilter.frequency.setTargetAtTime(
      drySkidVol > wetSprayVol ? 1480 : 880 + speedKmh * 18,
      now,
      0.06
    );
    this._skidFilter.Q.setTargetAtTime(drySkidVol > wetSprayVol ? 5.2 : 0.9, now, 0.06);
    this._skidGain.gain.setTargetAtTime(combinedTireVol, now, 0.05);

    // 3. Subtle Indian Auto Drum-Brake Squeal when braking from speed
    const squealVol =
      (brake > 0.45 || this.vehicle.controls.handbrake) && speedKmh > 8 && speedKmh < 34
        ? 0.032
        : 0.0;
    this._brakeOsc.frequency.setTargetAtTime(2050 + speedKmh * 14, now, 0.05);
    this._brakeGain.gain.setTargetAtTime(squealVol, now, 0.04);

    // 4. Driver Footstep Audio when Exiting or Entering the Auto-Rickshaw
    if (this.driverAnimator && (this.driverAnimator.state === 'EXITING' || this.driverAnimator.state === 'ENTERING')) {
      this._footstepTimer -= dt;
      if (this._footstepTimer <= 0) {
        this._footstepTimer = 0.36;
        this.playFootstep();
      }
    }
  }

  dispose() {
    this._unsubHorn?.();
    this._unsubCollision?.();
    this._unsubDamaged?.();
    this._unsubRepaired?.();
    this._unsubRefueled?.();
    try {
      this._engineOscMain?.stop();
      this._engineOscHarm?.stop();
      this._engineLfo?.stop();
      this._exhaustNoiseSource?.stop();
      this._hornOscA?.stop();
      this._hornOscB?.stop();
      this._skidSource?.stop();
      this._brakeOsc?.stop();
    } catch {
      // Ignore already-stopped oscillator nodes
    }
  }
                                   }
