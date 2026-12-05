import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { CONFIG } from '../core/Config.js';
import { EVENTS } from '../core/EventBus.js';

/**
 * Manages realistic Delhi atmospheric optics, sun/moon cycle (28.6° N latitude),
 * dynamic PMREM sky reflections, atmospheric haze/fog, and Monsoon rain with
 * wet road roughness/reflection modulation and distant storm lightning.
 */
export class EnvironmentSystem {
  constructor(scene, renderer, stateStore, eventBus) {
    this.scene = scene;
    this.renderer = renderer;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    this.sunDirection = new THREE.Vector3(0.4, 0.7, -0.5).normalize();
    this.envRenderTarget = null;
    this.lastEnvBakeHours = -999;

    // Wetness smoothly transitions 0 (dry Delhi road) -> 1 (monsoon soaked reflective road)
    this.roadWetness = 0;
    /** @type {Set<THREE.MeshStandardMaterial>} */
    this.wettableRoadMaterials = new Set();

    // Lightning state during heavy monsoon
    this.lightningTimer = 12;
    this.lightningFlash = 0;

    this._initSkyAndFog();
    this._initLights();
    this._initMonsoonRain();

    this.setTimeOfDay(this.stateStore.state.world.timeHours, true);
    this.setWeather(this.stateStore.state.world.weather, true);

    this._unsubQuality = this.eventBus.on(EVENTS.QUALITY_CHANGED, () => {
      this._applyShadowQuality();
      this._rebuildRainCount();
    });
  }

  _initSkyAndFog() {
    this.sky = new Sky();
    this.sky.scale.setScalar(18000);
    this.scene.add(this.sky);

    // Dedicated lightweight sky clone used for PMREM reflection baking
    this.envSkyScene = new THREE.Scene();
    this.envSky = new Sky();
    this.envSky.scale.setScalar(4500);
    this.envSkyScene.add(this.envSky);

    this.fog = new THREE.FogExp2(0xc9d0d6, 0.0014);
    this.scene.fog = this.fog;
  }

  _initLights() {
    const quality = this.stateStore.getQualityConfig();

    // Primary Sun / Moon directional key light
    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 2.8);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 260;

    const shadowRadius = 72;
    this.sunLight.shadow.camera.left = -shadowRadius;
    this.sunLight.shadow.camera.right = shadowRadius;
    this.sunLight.shadow.camera.top = shadowRadius;
    this.sunLight.shadow.camera.bottom = -shadowRadius;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.035;

    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Sky-ground hemisphere bounce (Delhi dusty ochre ground bounce + pale sky dome)
    this.hemiLight = new THREE.HemisphereLight(0xb9d0e8, 0x6b5c4d, 0.72);
    this.scene.add(this.hemiLight);

    // Subtle monsoon lightning fill light
    this.lightningLight = new THREE.DirectionalLight(0xdce8ff, 0);
    this.lightningLight.position.set(120, 220, -90);
    this.scene.add(this.lightningLight);
  }

  _applyShadowQuality() {
    const quality = this.stateStore.getQualityConfig();
    this.sunLight.castShadow = quality.shadowsEnabled;
    if (this.sunLight.shadow.mapSize.width !== quality.shadowMapSize) {
      this.sunLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  _initMonsoonRain() {
    this.rainGroup = new THREE.Group();
    this.scene.add(this.rainGroup);
    this.rainLines = null;
    this.rainPositions = null;
    this.rainSpeeds = null;
    this._rebuildRainCount();
  }

  _rebuildRainCount() {
    if (this.rainLines) {
      this.rainGroup.remove(this.rainLines);
      this.rainLines.geometry.dispose();
      this.rainLines.material.dispose();
    }

    const quality = this.stateStore.getQualityConfig();
    const count = quality.rainParticles;
    // Two vertices per rain streak for realistic slanted velocity lines
    const positions = new Float32Array(count * 2 * 3);
    const speeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 68;
      const y = Math.random() * 28;
      const z = (Math.random() - 0.5) * 68;
      const len = 0.55 + Math.random() * 0.45;
      speeds[i] = 17 + Math.random() * 7;

      const base = i * 6;
      positions[base] = x;
      positions[base + 1] = y;
      positions[base + 2] = z;
      positions[base + 3] = x - 0.14;
      positions[base + 4] = y - len;
      positions[base + 5] = z + 0.08;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.LineBasicMaterial({
      color: 0xc9d6e2,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });

    this.rainPositions = positions;
    this.rainSpeeds = speeds;
    this.rainLines = new THREE.LineSegments(geom, mat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = this.stateStore.state.world.weather === 'MONSOON_RAIN';
    this.rainGroup.add(this.rainLines);
  }

  /**
   * Registers road asphalt materials so Monsoon rain dynamically lowers roughness
   * and boosts environment reflections for realistic wet Delhi streets.
   */
  registerWettableRoadMaterial(material) {
    if (!material) return;
    if (material.userData.dryRoughness === undefined) {
      material.userData.dryRoughness = material.roughness ?? 0.88;
      material.userData.dryEnvIntensity = material.envMapIntensity ?? 0.45;
    }
    this.wettableRoadMaterials.add(material);
    this._syncWetMaterial(material);
  }

  _syncWetMaterial(mat) {
    const quality = this.stateStore.getQualityConfig();
    const wetness = quality.wetReflections ? this.roadWetness : this.roadWetness * 0.35;
    const dryR = mat.userData.dryRoughness ?? 0.88;
    const dryEnv = mat.userData.dryEnvIntensity ?? 0.45;

    mat.roughness = THREE.MathUtils.lerp(dryR, 0.16, wetness);
    mat.envMapIntensity = THREE.MathUtils.lerp(dryEnv, 1.85, wetness);
  }

  setTimeOfDay(hours, forceBake = false) {
    const normalized = ((hours % 24) + 24) % 24;
    this.stateStore.state.world.timeHours = normalized;

    // Realistic sun arc for New Delhi (~28.6° N)
    const dayFraction = (normalized - 6) / 12; // 0 at 06:00, 0.5 at 12:00, 1 at 18:00
    const elevationRad = Math.sin(dayFraction * Math.PI) * 1.12; // Max ~64° altitude
    const azimuthRad = Math.PI * 0.5 + dayFraction * Math.PI;

    const cosElev = Math.cos(elevationRad);
    this.sunDirection.set(
      Math.cos(azimuthRad) * cosElev,
      Math.sin(elevationRad),
      Math.sin(azimuthRad) * cosElev
    ).normalize();

    const weather = this.stateStore.state.world.weather;
    const isRain = weather === 'MONSOON_RAIN';
    const isHaze = weather === 'HAZE';

    // Sky shader physical parameters (Delhi warm dust turbidity)
    const turbidity = isRain ? 14.0 : isHaze ? 11.5 : 5.2;
    const rayleigh = isRain ? 0.85 : isHaze ? 1.4 : 2.1;
    const mieCoeff = isRain ? 0.018 : isHaze ? 0.014 : 0.0055;
    const mieDirG = isRain ? 0.72 : 0.82;

    for (const skyObj of [this.sky, this.envSky]) {
      const uniforms = skyObj.material.uniforms;
      uniforms.turbidity.value = turbidity;
      uniforms.rayleigh.value = rayleigh;
      uniforms.mieCoefficient.value = mieCoeff;
      uniforms.mieDirectionalG.value = mieDirG;
      uniforms.sunPosition.value.copy(this.sunDirection);
    }

    // Daylight factor (smooth dawn/dusk twilight transition)
    const sunElev = this.sunDirection.y;
    const daylight = THREE.MathUtils.smoothstep(sunElev, -0.1, 0.22);
    const goldenHour = 1.0 - Math.min(1.0, Math.abs(sunElev - 0.08) / 0.22);

    // Sun vs Moon key light color & intensity
    const rainDim = isRain ? 0.42 : isHaze ? 0.78 : 1.0;
    if (sunElev >= -0.05) {
      const middayColor = new THREE.Color(0xfff4e4);
      const sunsetColor = new THREE.Color(0xff9c54);
      const stormColor = new THREE.Color(0x9fb0bf);

      const finalSunColor = middayColor.lerp(sunsetColor, goldenHour * 0.75);
      if (isRain) finalSunColor.lerp(stormColor, 0.65);

      this.sunLight.color.copy(finalSunColor);
      this.sunLight.intensity = THREE.MathUtils.lerp(0.25, 3.1, daylight) * rainDim;
    } else {
      // Delhi night moonlight + urban skyglow
      this.sunLight.color.setHex(0x6d89b8);
      this.sunLight.intensity = 0.42;
    }

    // Hemisphere sky/ground bounce
    const daySky = isRain ? new THREE.Color(0x6f7f8c) : new THREE.Color(0xaec8e0);
    const nightSky = new THREE.Color(0x1b2638);
    const dayGround = new THREE.Color(0x695a4b);
    const nightGround = new THREE.Color(0x181614);

    this.hemiLight.color.copy(nightSky).lerp(daySky, daylight);
    this.hemiLight.groundColor.copy(nightGround).lerp(dayGround, daylight);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.28, isRain ? 0.62 : 0.78, daylight);

    // Atmospheric perspective fog matching time & Delhi AQI/Monsoon
    const dayFog = isRain
      ? new THREE.Color(0x7c8994)
      : isHaze
        ? new THREE.Color(0xd2c4ae)
        : new THREE.Color(0xc8d2da);
    const sunsetFog = new THREE.Color(0xd9a074);
    const nightFog = new THREE.Color(0x111722);

    const activeFogColor = nightFog.clone().lerp(dayFog, daylight);
    if (!isRain) {
      activeFogColor.lerp(sunsetFog, goldenHour * 0.48 * daylight);
    }
    this.fog.color.copy(activeFogColor);

    const quality = this.stateStore.getQualityConfig();
    const baseDensity = 1.65 / quality.drawDistance;
    const weatherMult = isRain ? 2.45 : isHaze ? 1.85 : 1.0;
    this.fog.density = baseDensity * weatherMult;

    // Tone mapping exposure adjustment for night vs sunlit glare
    const exposure = THREE.MathUtils.lerp(0.88, isRain ? 0.96 : 1.06, daylight);
    this.renderer.setExposure(exposure);

    // Re-bake PMREM reflections every ~18 simulated minutes or on forced change
    if (forceBake || Math.abs(normalized - this.lastEnvBakeHours) >= 0.3) {
      this._bakeEnvironmentReflections();
      this.lastEnvBakeHours = normalized;
    }
  }

  _bakeEnvironmentReflections() {
    const newRT = this.renderer.bakeEnvironmentFromScene(this.envSkyScene);
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
    }
    this.envRenderTarget = newRT;
    this.scene.environment = newRT.texture;
  }

  setWeather(weatherKey, instant = false) {
    const valid = ['CLEAR', 'HAZE', 'MONSOON_RAIN'].includes(weatherKey) ? weatherKey : 'CLEAR';
    this.stateStore.state.world.weather = valid;
    if (this.rainLines) {
      this.rainLines.visible = valid === 'MONSOON_RAIN';
    }
    if (instant) {
      this.roadWetness = valid === 'MONSOON_RAIN' ? 0.95 : 0.0;
      for (const mat of this.wettableRoadMaterials) {
        this._syncWetMaterial(mat);
      }
    }
    this.setTimeOfDay(this.stateStore.state.world.timeHours, true);
    this.eventBus.emit(EVENTS.WEATHER_CHANGED, { weather: valid });
  }

  /**
   * Advances Delhi day/night cycle, snaps shadow frustum cleanly around the player
   * to maximize shadow texel sharpness, and updates monsoon rain particles.
   */
  update(dt, focusPosition) {
    // 1. Slow natural day/night progression (~1 game hour per 2.5 real minutes at 1x)
    const timeScale = this.stateStore.state.world.timeScale ?? 1.0;
    if (timeScale > 0) {
      const nextHours = this.stateStore.state.world.timeHours + (dt / 150) * timeScale;
      this.setTimeOfDay(nextHours, false);
    }

    // 2. Keep directional shadow camera tightly anchored to the player vehicle
    // Snap to 1m texel increments to prevent distracting shadow shimmering
    const snapX = Math.round(focusPosition.x);
    const snapZ = Math.round(focusPosition.z);
    const lightDir = this.sunDirection.y >= -0.05
      ? this.sunDirection
      : new THREE.Vector3(-0.35, 0.55, 0.45).normalize();

    this.sunLight.target.position.set(snapX, 0, snapZ);
    this.sunLight.position.set(
      snapX + lightDir.x * 115,
      Math.max(18, lightDir.y * 115),
      snapZ + lightDir.z * 115
    );
    this.sunLight.target.updateMatrixWorld();

    // 3. Smoothly transition road wetness & reflective sheen
    const targetWet = this.stateStore.state.world.weather === 'MONSOON_RAIN' ? 0.95 : 0.0;
    if (Math.abs(this.roadWetness - targetWet) > 0.002) {
      const rate = targetWet > this.roadWetness ? 0.08 : 0.03;
      this.roadWetness = THREE.MathUtils.lerp(this.roadWetness, targetWet, Math.min(1, dt * rate * 5));
      for (const mat of this.wettableRoadMaterials) {
        this._syncWetMaterial(mat);
      }
    }

    // 4. Monsoon rain fall & subtle distant lightning
    if (this.rainLines && this.rainLines.visible) {
      this.rainGroup.position.set(focusPosition.x, 0, focusPosition.z);
      const posAttr = this.rainLines.geometry.attributes.position;
      const arr = this.rainPositions;
      const count = this.rainSpeeds.length;

      for (let i = 0; i < count; i++) {
        const base = i * 6;
        const drop = this.rainSpeeds[i] * dt;
        const windX = -2.2 * dt;
        const windZ = 1.1 * dt;

        arr[base] += windX;
        arr[base + 1] -= drop;
        arr[base + 2] += windZ;
        arr[base + 3] += windX;
        arr[base + 4] -= drop;
        arr[base + 5] += windZ;

        if (arr[base + 4] < 0) {
          const rx = (Math.random() - 0.5) * 68;
          const ry = 22 + Math.random() * 10;
          const rz = (Math.random() - 0.5) * 68;
          const len = 0.55 + Math.random() * 0.45;
          arr[base] = rx;
          arr[base + 1] = ry;
          arr[base + 2] = rz;
          arr[base + 3] = rx - 0.14;
          arr[base + 4] = ry - len;
          arr[base + 5] = rz + 0.08;
        }
      }
      posAttr.needsUpdate = true;

      // Occasional subtle monsoon lightning
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 11 + Math.random() * 18;
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 5.2);
        this.lightningLight.intensity = this.lightningFlash * 2.2;
      } else {
        this.lightningLight.intensity = 0;
      }
    } else {
      this.lightningLight.intensity = 0;
    }
  }

  isNightTime() {
    const h = this.stateStore.state.world.timeHours;
    return h < 6.0 || h >= 18.6;
  }

  dispose() {
    this._unsubQuality?.();
    this.envRenderTarget?.dispose();
    if (this.rainLines) {
      this.rainLines.geometry.dispose();
      this.rainLines.material.dispose();
    }
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.envSky.geometry.dispose();
    this.envSky.material.dispose();
    this.wettableRoadMaterials.clear();
  }
}
