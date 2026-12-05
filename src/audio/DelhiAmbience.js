import * as THREE from 'three';
import { EVENTS } from '../core/EventBus.js';

/**
 * Spatial Delhi City Soundscape & Weather Acoustics.
 *
 * Brings Delhi streets to life with position-aware 3D audio:
 *  - Urban Delhi arterial traffic hum + dynamic open-air wind rush
 *  - Spatialized Indian Traffic Horns by vehicle class (DTC bus air horn, car dual-beep,
 *    tinny commuter motorcycle horn, e-rickshaw buzzer) triggered by `TrafficManager`
 *  - 3D spatialized passing engine/diesel rumble tracking the closest live traffic vehicles
 *  - District-aware bazaar murmur & periodic street-vendor market ambience in Old Delhi,
 *    Chandni Chowk, Paharganj, Karol Bagh & Connaught Place
 *  - Dynamic Monsoon rain sheet + delayed rolling storm thunder synced with lightning
 */
export class DelhiAmbience {
  constructor({ audioEngine, trafficManager, environment, roadNetwork, vehiclePhysics, stateStore, eventBus }) {
    this.audio = audioEngine;
    this.trafficManager = trafficManager;
    this.environment = environment;
    this.roadNetwork = roadNetwork;
    this.vehicle = vehiclePhysics;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    this._initialized = false;

    // Continuous atmospheric beds
    this._cityBedGain = null;
    this._windFilter = null;
    this._windGain = null;
    this._bazaarFilter = null;
    this._bazaarGain = null;
    this._rainFilter = null;
    this._rainGain = null;

    // 2 Spatial passing-traffic vehicle sound emitters
    this._passingSlots = [];

    // Timers & state
    this._currentDistrictId = 'lutyens_india_gate';
    this._lastLightningFlash = 0;
    this._distantHornTimer = 5.5;
    this._vendorCallTimer = 8.0;
    this._playerPos = new THREE.Vector3();

    this._bindEvents();
    this.audio.onUnlocked(() => this._initSoundscape());
  }

  _bindEvents() {
    this._unsubHorn = this.eventBus.on(EVENTS.VEHICLE_HORN, (payload) => {
      if (!payload || payload.source !== 'traffic' || !payload.position) return;
      this.playSpatialTrafficHorn(payload.vehicleType || 'hatchback', payload.position);
    });

    this._unsubDistrict = this.eventBus.on(EVENTS.DISTRICT_ENTERED, ({ district }) => {
      if (district?.id) {
        this._currentDistrictId = district.id;
      }
    });
  }

  _initSoundscape() {
    if (this._initialized || !this.audio.ctx) return;
    const ctx = this.audio.ctx;

    // 1. Distant Delhi Arterial Traffic Hum (low-passed brown noise)
    const citySrc = ctx.createBufferSource();
    citySrc.buffer = this.audio.noiseBuffers.brown;
    citySrc.loop = true;
    const cityLP = ctx.createBiquadFilter();
    cityLP.type = 'lowpass';
    cityLP.frequency.value = 260;
    this._cityBedGain = ctx.createGain();
    this._cityBedGain.gain.value = 0.16;
    citySrc.connect(cityLP);
    cityLP.connect(this._cityBedGain);
    this._cityBedGain.connect(this.audio.buses.ambience);
    citySrc.start();
    this._citySrc = citySrc;

    // 2. Open-Air Auto-Rickshaw Wind Rush (scales with vehicle speed)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.audio.noiseBuffers.pink;
    windSrc.loop = true;
    this._windFilter = ctx.createBiquadFilter();
    this._windFilter.type = 'bandpass';
    this._windFilter.frequency.value = 420;
    this._windFilter.Q.value = 0.8;
    this._windGain = ctx.createGain();
    this._windGain.gain.value = 0.02;
    windSrc.connect(this._windFilter);
    this._windFilter.connect(this._windGain);
    this._windGain.connect(this.audio.buses.ambience);
    windSrc.start();
    this._windSrc = windSrc;

    // 3. Indian Bazaar / Market Crowd Murmur (rises in Chandni Chowk, Paharganj, CP, Karol Bagh)
    const bazaarSrc = ctx.createBufferSource();
    bazaarSrc.buffer = this.audio.noiseBuffers.pink;
    bazaarSrc.loop = true;
    this._bazaarFilter = ctx.createBiquadFilter();
    this._bazaarFilter.type = 'bandpass';
    this._bazaarFilter.frequency.value = 920;
    this._bazaarFilter.Q.value = 1.6;
    this._bazaarGain = ctx.createGain();
    this._bazaarGain.gain.value = 0.03;
    bazaarSrc.connect(this._bazaarFilter);
    this._bazaarFilter.connect(this._bazaarGain);
    this._bazaarGain.connect(this.audio.buses.ambience);
    bazaarSrc.start();
    this._bazaarSrc = bazaarSrc;

    // 4. Monsoon Rain Soundscape (crossfades smoothly with weather)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.audio.noiseBuffers.pink;
    rainSrc.loop = true;
    this._rainFilter = ctx.createBiquadFilter();
    this._rainFilter.type = 'bandpass';
    this._rainFilter.frequency.value = 1850;
    this._rainFilter.Q.value = 0.55;
    this._rainGain = ctx.createGain();
    this._rainGain.gain.value = 0.0;
    rainSrc.connect(this._rainFilter);
    this._rainFilter.connect(this._rainGain);
    this._rainGain.connect(this.audio.buses.ambience);
    rainSrc.start();
    this._rainSrc = rainSrc;

    // 5. Two 3D Spatial Passing Traffic Vehicle Emitters (Bus/Truck diesel + Bike buzz)
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 65;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 320;
      const gain = ctx.createGain();
      gain.gain.value = 0.0;
      const panner = this.audio.createSpatialPanner(new THREE.Vector3(0, 1, 0), 5, 55, 1.4);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(panner);
      panner.connect(this.audio.buses.ambience);
      osc.start();

      this._passingSlots.push({ osc, lp, gain, panner });
    }

    this._initialized = true;
  }

  /**
   * Plays an authentic class-specific Indian horn spatialized at `worldPos`.
   */
  playSpatialTrafficHorn(vehicleType, worldPos) {
    if (!this._initialized || !this.audio.ctx || !worldPos) return;
    const ctx = this.audio.ctx;
    const now = ctx.currentTime;

    const panner = this.audio.createSpatialPanner(worldPos, 7, 110, 1.3);
    panner.connect(this.audio.buses.sfx);

    const g = ctx.createGain();
    g.connect(panner);

    if (vehicleType === 'bus' || vehicleType === 'truck') {
      // Classic deep Indian truck/DTC air-horn double blast
      const f1 = ctx.createOscillator();
      const f2 = ctx.createOscillator();
      f1.type = 'sawtooth';
      f2.type = 'sawtooth';
      f1.frequency.value = 232;
      f2.frequency.value = 292;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;

      f1.connect(lp);
      f2.connect(lp);
      lp.connect(g);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.03);
      g.gain.setValueAtTime(0.24, now + 0.24);
      g.gain.linearRampToValueAtTime(0.001, now + 0.28);
      g.gain.linearRampToValueAtTime(0.22, now + 0.36);
      g.gain.setValueAtTime(0.22, now + 0.56);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.64);

      f1.start(now);
      f2.start(now);
      f1.stop(now + 0.66);
      f2.stop(now + 0.66);
    } else if (vehicleType === 'motorcycle' || vehicleType === 'scooter') {
      // Sharp single-tone Indian 2-wheeler "pee-pee!" horn
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 695;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      osc.connect(bp);
      bp.connect(g);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.015);
      g.gain.linearRampToValueAtTime(0.001, now + 0.14);
      g.gain.linearRampToValueAtTime(0.13, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

      osc.start(now);
      osc.stop(now + 0.38);
    } else if (vehicleType === 'erickshaw') {
      // High-pitched Delhi e-rickshaw electric piezo beep
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 1180;
      osc.connect(g);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.12, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.24);
    } else {
      // Indian hatchback / sedan / SUV / taxi dual-tone horn
      const a = ctx.createOscillator();
      const b = ctx.createOscillator();
      a.type = 'sawtooth';
      b.type = 'sawtooth';
      a.frequency.value = 398;
      b.frequency.value = 498;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1050;
      a.connect(bp);
      b.connect(bp);
      bp.connect(g);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.02);
      g.gain.setValueAtTime(0.18, now + 0.26);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      a.start(now);
      b.start(now);
      a.stop(now + 0.36);
      b.stop(now + 0.36);
    }
  }

  /**
   * Distant Monsoon rolling thunder triggered slightly after lightning flashes.
   */
  _playMonsoonThunder() {
    if (!this._initialized || !this.audio.ctx) return;
    const ctx = this.audio.ctx;
    const delay = 0.65 + Math.random() * 0.85;
    const start = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = this.audio.noiseBuffers.brown;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160, start);
    lp.frequency.exponentialRampToValueAtTime(52, start + 2.6);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(0.36, start + 0.22);
    g.gain.exponentialRampToValueAtTime(0.001, start + 2.8);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.audio.buses.ambience);
    src.start(start);
    src.stop(start + 2.9);
  }

  /**
   * Subtle spatial market chime / chai-wallah bell pulse in crowded bazaar zones.
   */
  _playBazaarPulse(playerPos) {
    if (!this._initialized || !this.audio.ctx) return;
    const ctx = this.audio.ctx;
    const now = ctx.currentTime;
    const angle = Math.random() * Math.PI * 2;
    const pos = new THREE.Vector3(
      playerPos.x + Math.cos(angle) * (10 + Math.random() * 14),
      1.6,
      playerPos.z + Math.sin(angle) * (10 + Math.random() * 14)
    );

    const panner = this.audio.createSpatialPanner(pos, 5, 45, 1.4);
    panner.connect(this.audio.buses.ambience);

    // Subtle brass bicycle/rickshaw bell ("tring-tring!") iconic to Chandni Chowk
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2480, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    g.gain.linearRampToValueAtTime(0.08, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(g);
    g.connect(panner);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  update(dt, focusPos) {
    if (!this._initialized || !this.audio.ctx) return;

    const ctx = this.audio.ctx;
    const now = ctx.currentTime;

    if (this.vehicle) {
      this.vehicle.getPosition(this._playerPos);
    } else if (focusPos) {
      this._playerPos.copy(focusPos);
    }
    const speedKmh = this.vehicle ? this.vehicle.getSpeedKmh() : 0;

    // 1. Wind Rush scaling smoothly with driving speed
    const windVol = THREE.MathUtils.clamp(0.018 + (speedKmh / 62) * 0.14, 0.018, 0.17);
    this._windFilter.frequency.setTargetAtTime(340 + speedKmh * 14, now, 0.12);
    this._windGain.gain.setTargetAtTime(windVol, now, 0.12);

    // 2. District-Aware Delhi Bazaar Murmur & Rickshaw Bells
    const isDenseMarket = [
      'old_delhi_chandni',
      'paharganj_ndls',
      'karol_bagh_west',
      'connaught_place'
    ].includes(this._currentDistrictId);

    const targetBazaarVol = isDenseMarket ? 0.14 : 0.035;
    this._bazaarGain.gain.setTargetAtTime(targetBazaarVol, now, 0.45);

    if (isDenseMarket) {
      this._vendorCallTimer -= dt;
      if (this._vendorCallTimer <= 0) {
        this._vendorCallTimer = 6.5 + Math.random() * 8.5;
        this._playBazaarPulse(this._playerPos);
      }
    }

    // 3. Monsoon Rain & Rolling Lightning-Synced Thunder
    const isRain = this.stateStore.state.world.weather === 'MONSOON_RAIN';
    this._rainGain.gain.setTargetAtTime(isRain ? 0.24 : 0.0, now, 0.55);
    if (isRain && this.environment) {
      const flash = this.environment.lightningFlash || 0;
      if (flash > 0.85 && this._lastLightningFlash <= 0.85) {
        this._playMonsoonThunder();
      }
      this._lastLightningFlash = flash;
    }

    // 4. Spatialize the 2 Closest Moving Delhi Traffic Vehicles (Bus/Truck Diesel or Bike Buzz)
    if (this.trafficManager) {
      const all = this.trafficManager.getActiveVehicles();
      const nearest = [];
      for (let i = 0; i < all.length; i++) {
        const tv = all[i];
        if (tv.speedMs < 0.8) continue;
        const dSq = tv.position.distanceToSquared(this._playerPos);
        if (dSq < 42 * 42) {
          nearest.push({ tv, dSq });
        }
      }
      nearest.sort((a, b) => a.dSq - b.dSq);

      for (let s = 0; s < this._passingSlots.length; s++) {
        const slot = this._passingSlots[s];
        const entry = nearest[s];
        if (!entry) {
          slot.gain.gain.setTargetAtTime(0.0, now, 0.12);
          continue;
        }
        const tv = entry.tv;
        const isHeavy = tv.spec.id === 'bus' || tv.spec.id === 'truck';
        const isTwoWheeler = tv.spec.id === 'motorcycle' || tv.spec.id === 'scooter';
        const baseFreq = isHeavy ? 42 : isTwoWheeler ? 115 : 68;
        const freq = baseFreq + tv.speedMs * (isTwoWheeler ? 4.8 : 2.1);

        this.audio.setPannerPosition(slot.panner, tv.position.x, 1.1, tv.position.z);
        slot.osc.frequency.setTargetAtTime(freq, now, 0.06);
        slot.lp.frequency.setTargetAtTime(isHeavy ? 220 : isTwoWheeler ? 680 : 380, now, 0.06);
        slot.gain.gain.setTargetAtTime(isHeavy ? 0.14 : 0.08, now, 0.08);
      }
    }

    // 5. Authentic Occasional Distant Delhi Street Horn Ambience
    this._distantHornTimer -= dt;
    if (this._distantHornTimer <= 0) {
      this._distantHornTimer = isDenseMarket ? 5 + Math.random() * 7 : 9 + Math.random() * 13;
      const angle = Math.random() * Math.PI * 2;
      const dist = 28 + Math.random() * 38;
      const pos = new THREE.Vector3(
        this._playerPos.x + Math.cos(angle) * dist,
        1.4,
        this._playerPos.z + Math.sin(angle) * dist
      );
      const types = ['hatchback', 'motorcycle', 'bus', 'sedan', 'scooter'];
      this.playSpatialTrafficHorn(types[Math.floor(Math.random() * types.length)], pos);
    }
  }

  dispose() {
    this._unsubHorn?.();
    this._unsubDistrict?.();
    try {
      this._citySrc?.stop();
      this._windSrc?.stop();
      this._bazaarSrc?.stop();
      this._rainSrc?.stop();
      for (const slot of this._passingSlots) {
        slot.osc.stop();
      }
    } catch {
      // Ignore already-stopped nodes
    }
    this._passingSlots = [];
  }
}
