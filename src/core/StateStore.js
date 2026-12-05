import { CONFIG } from './Config.js';

const STORAGE_KEY = 'delhi_auto_simulator_save_v1';

function detectDefaultQuality() {
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const cores = navigator.hardwareConcurrency || 4;
  if (isTouch) {
    return cores >= 8 ? 'medium' : 'low';
  }
  return cores >= 8 ? 'high' : 'medium';
}

export function createDefaultState() {
  return {
    player: {
      cashINR: 650,
      reputation: 4.5, // Out of 5.0
      completedRides: 0,
      totalDistanceKm: 0,
      challansPaid: 0,
      currentDistrict: 'India Gate & Kartavya Path'
    },
    vehicle: {
      fuelKg: CONFIG.AUTO_SPEC.fuelTankKgCNG,
      integrity: 100, // 0-100 overall structural health
      engineHealth: 100,
      windscreenCrackLevel: 0, // 0..3
      odometerKm: 14284.5,
      zoneDamage: {
        front: 0,
        rear: 0,
        left: 0,
        right: 0,
        roof: 0
      }
    },
    world: {
      timeHours: 9.5, // 09:30 AM Delhi morning
      weather: 'CLEAR', // CLEAR | HAZE | MONSOON_RAIN
      timeScale: 1.0
    },
    mission: {
      active: null, // Populated by MissionManager
      satisfaction: 100
    },
    settings: {
      graphicsQuality: detectDefaultQuality(),
      cameraMode: CONFIG.CAMERA.defaultMode,
      dialogueFrequency: 1.0, // 0.5 low, 1.0 normal, 1.5 high
      subtitlesEnabled: true,
      hindiVoiceEnabled: true,
      masterVolume: CONFIG.AUDIO.masterVolume,
      engineVolume: CONFIG.AUDIO.engineVolume,
      ambienceVolume: CONFIG.AUDIO.ambienceVolume,
      dialogueVolume: CONFIG.AUDIO.dialogueVolume,
      sfxVolume: CONFIG.AUDIO.sfxVolume,
      mobileControlMode: 'BUTTONS', // BUTTONS | WHEEL
      invertCameraY: false
    },
    driverFaceOverrides: {
      front: null,
      left: null,
      right: null,
      back: null
    }
  };
}

export class StateStore {
  constructor() {
    this.state = this.load();
  }

  load() {
    const defaults = createDefaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        ...defaults,
        player: { ...defaults.player, ...(parsed.player || {}) },
        vehicle: {
          ...defaults.vehicle,
          ...(parsed.vehicle || {}),
          zoneDamage: {
            ...defaults.vehicle.zoneDamage,
            ...(parsed.vehicle?.zoneDamage || {})
          }
        },
        world: { ...defaults.world, ...(parsed.world || {}) },
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
        driverFaceOverrides: {
          ...defaults.driverFaceOverrides,
          ...(parsed.driverFaceOverrides || {})
        }
      };
    } catch (err) {
      console.warn('[StateStore] Could not parse saved state, resetting to defaults:', err);
      return defaults;
    }
  }

  save() {
    try {
      const persistable = {
        player: this.state.player,
        vehicle: this.state.vehicle,
        world: this.state.world,
        settings: this.state.settings
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persistable));
    } catch (err) {
      console.warn('[StateStore] LocalStorage save failed:', err);
    }
  }

  resetProgress() {
    const preservedSettings = { ...this.state.settings };
    this.state = createDefaultState();
    this.state.settings = preservedSettings;
    this.save();
  }

  getQualityConfig() {
    return CONFIG.GRAPHICS_PRESETS[this.state.settings.graphicsQuality] || CONFIG.GRAPHICS_PRESETS.medium;
  }
}
