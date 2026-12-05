/**
 * Centralized simulation configuration for Delhi Open-World Auto-Rickshaw Simulator.
 * All spatial measurements use SI units (meters, kilograms, seconds, radians).
 */
export const CONFIG = Object.freeze({
  VERSION: '1.0.0',

  // Real Delhi Geographic Reference Anchor (India Gate, New Delhi)
  WORLD_GEO: {
    originLat: 28.6129,
    originLon: 77.2295,
    metersPerDegLat: 110829.0,
    metersPerDegLon: 97726.0, // cos(28.6129°) * 111320
    chunkSizeMeters: 450,
    activeChunkRadius: 2,
    worldHalfExtentMeters: 3600
  },

  // Reference Driver Specifications (Slender 6'0" Male)
  DRIVER_SPEC: {
    heightMeters: 1.83,
    shoulderWidthMeters: 0.41,
    waistWidthMeters: 0.28,
    headHeightMeters: 0.225,
    skinBaseHex: 0xa87c5a,
    hairBaseHex: 0x1a1715,
    shirtHex: 0x454a50 // Dark ribbed t-shirt matching reference photos
  },

  // Indian Bajaj RE Compact CNG Auto-Rickshaw Physical Spec
  AUTO_SPEC: {
    massKg: 345,
    lengthMeters: 2.635,
    widthMeters: 1.30,
    heightMeters: 1.71,
    wheelbaseMeters: 2.00,
    rearTrackMeters: 1.15,
    wheelRadiusMeters: 0.215,
    maxEngineForceN: 2450,
    maxBrakeForceN: 2900,
    maxReverseForceN: 950,
    maxSteerAngleRad: 0.68,
    maxSpeedKmh: 62,
    suspensionRestLength: 0.22,
    suspensionStiffness: 34.0,
    suspensionDamping: 4.8,
    fuelTankKgCNG: 8.0,
    fuelBurnRatePerKm: 0.032,
    delhiNumberPlate: 'DL 1R S 4829'
  },

  // Physics Step Configuration
  PHYSICS: {
    gravityY: -9.81,
    fixedTimestep: 1 / 60,
    maxSubsteps: 3
  },

  // Camera Modes
  CAMERA: {
    fovDefault: 60,
    fovFirstPerson: 68,
    near: 0.12,
    far: 2400,
    modes: ['THIRD_PERSON', 'FIRST_PERSON', 'INTERIOR_MIRROR', 'ORBIT_INSPECT'],
    defaultMode: 'THIRD_PERSON'
  },

  // Scalable Graphics Presets for Android Mobile and Desktop GPUs
  GRAPHICS_PRESETS: {
    low: {
      label: 'Low (Android Saver)',
      pixelRatioMax: 1.0,
      shadowMapSize: 1024,
      shadowsEnabled: true,
      antialias: false,
      drawDistance: 550,
      maxTrafficVehicles: 16,
      maxActiveNPCs: 28,
      rainParticles: 350,
      wetReflections: false
    },
    medium: {
      label: 'Medium (Mobile Balanced)',
      pixelRatioMax: 1.5,
      shadowMapSize: 2048,
      shadowsEnabled: true,
      antialias: true,
      drawDistance: 950,
      maxTrafficVehicles: 28,
      maxActiveNPCs: 48,
      rainParticles: 800,
      wetReflections: true
    },
    high: {
      label: 'High (Desktop Standard)',
      pixelRatioMax: 2.0,
      shadowMapSize: 2048,
      shadowsEnabled: true,
      antialias: true,
      drawDistance: 1450,
      maxTrafficVehicles: 42,
      maxActiveNPCs: 72,
      rainParticles: 1400,
      wetReflections: true
    },
    ultra: {
      label: 'Ultra (High-End Desktop)',
      pixelRatioMax: 2.0,
      shadowMapSize: 4096,
      shadowsEnabled: true,
      antialias: true,
      drawDistance: 2100,
      maxTrafficVehicles: 60,
      maxActiveNPCs: 96,
      rainParticles: 2200,
      wetReflections: true
    }
  },

  // Dialogue System Tuning
  DIALOGUE: {
    minCooldownSeconds: 4.5,
    repeatLineCooldownSeconds: 45.0,
    wrongRouteDistanceThresholdMeters: 48,
    dangerousSpeedKmh: 50,
    harshBrakeThresholdMs2: 9.5
  },

  // Audio Bus Defaults
  AUDIO: {
    masterVolume: 0.85,
    engineVolume: 0.72,
    ambienceVolume: 0.65,
    dialogueVolume: 1.0,
    sfxVolume: 0.8
  }
});

/**
 * Convert Delhi latitude/longitude to local Three.js XZ meters.
 * +X = East, -Z = North (right-handed Y-up coordinate system).
 */
export function geoToWorldXZ(lat, lon) {
  const x = (lon - CONFIG.WORLD_GEO.originLon) * CONFIG.WORLD_GEO.metersPerDegLon;
  const z = -(lat - CONFIG.WORLD_GEO.originLat) * CONFIG.WORLD_GEO.metersPerDegLat;
  return { x, z };
}

/**
 * Convert local Three.js XZ meters back to approximate Delhi latitude/longitude.
 */
export function worldXZToGeo(x, z) {
  const lat = CONFIG.WORLD_GEO.originLat - z / CONFIG.WORLD_GEO.metersPerDegLat;
  const lon = CONFIG.WORLD_GEO.originLon + x / CONFIG.WORLD_GEO.metersPerDegLon;
  return { lat, lon };
}
