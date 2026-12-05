/**
 * Master Asset Registry for external GLB models, PBR textures, and Hindi audio packs.
 * Every asset specifies a verified path, legal license metadata, and whether an
 * anatomically/structurally detailed runtime builder provides fallback when
 * optional external packs are not yet installed in /public/assets/.
 */
export const ASSET_MANIFEST = Object.freeze({
  models: {
    driverProtagonist: {
      path: './assets/models/driver/driver_protagonist.glb',
      required: false,
      fallback: 'DriverBuilder',
      source: 'Blender + MPFB2 + FaceBuilder (User 4-angle reference photos)',
      license: 'User-Owned / CC0 Base Mesh'
    },
    autoRickshawBajajRE: {
      path: './assets/models/vehicles/bajaj_re_cng_delhi.glb',
      required: false,
      fallback: 'AutoRickshawModel',
      source: 'Custom Blender / Sketchfab CC-BY',
      license: 'CC-BY 4.0 / Original'
    },
    trafficHatchback: {
      path: './assets/models/vehicles/indian_hatchback.glb',
      required: false,
      fallback: 'TrafficVehicleModels:hatchback',
      source: 'Sketchfab CC0 / Original',
      license: 'CC0 / Original'
    },
    trafficSedan: {
      path: './assets/models/vehicles/indian_sedan_dzire.glb',
      required: false,
      fallback: 'TrafficVehicleModels:sedan',
      source: 'Sketchfab CC0 / Original',
      license: 'CC0 / Original'
    },
    trafficSUV: {
      path: './assets/models/vehicles/indian_suv_scorpio.glb',
      required: false,
      fallback: 'TrafficVehicleModels:suv',
      source: 'Sketchfab CC0 / Original',
      license: 'CC0 / Original'
    },
    trafficDTCBus: {
      path: './assets/models/vehicles/delhi_dtc_bus.glb',
      required: false,
      fallback: 'TrafficVehicleModels:bus',
      source: 'Original / Sketchfab CC-BY',
      license: 'CC-BY 4.0 / Original'
    },
    trafficMotorcycle: {
      path: './assets/models/vehicles/indian_commuter_bike.glb',
      required: false,
      fallback: 'TrafficVehicleModels:motorcycle',
      source: 'Sketchfab CC0 / Original',
      license: 'CC0 / Original'
    },
    trafficERickshaw: {
      path: './assets/models/vehicles/delhi_erickshaw.glb',
      required: false,
      fallback: 'TrafficVehicleModels:erickshaw',
      source: 'Original',
      license: 'Original'
    },
    trafficTruck: {
      path: './assets/models/vehicles/indian_tata_truck.glb',
      required: false,
      fallback: 'TrafficVehicleModels:truck',
      source: 'Sketchfab CC-BY / Original',
      license: 'CC-BY 4.0 / Original'
    }
  },

  driverReferencePhotos: {
    front: './assets/driver_face/front.jpg',
    left: './assets/driver_face/left.jpg',
    right: './assets/driver_face/right.jpg',
    back: './assets/driver_face/back.jpg'
  },

  textures: {
    asphaltColor: {
      path: './assets/textures/polyhaven/asphalt_04_diff_1k.jpg',
      fallback: 'ProceduralPBR:asphalt',
      source: 'Poly Haven',
      license: 'CC0 1.0'
    },
    asphaltNormal: {
      path: './assets/textures/polyhaven/asphalt_04_nor_gl_1k.jpg',
      fallback: 'ProceduralPBR:asphaltNormal',
      source: 'Poly Haven',
      license: 'CC0 1.0'
    },
    sandstoneColor: {
      path: './assets/textures/polyhaven/red_sandstone_diff_1k.jpg',
      fallback: 'ProceduralPBR:sandstone',
      source: 'Poly Haven',
      license: 'CC0 1.0'
    },
    plasterColor: {
      path: './assets/textures/polyhaven/delhi_plaster_diff_1k.jpg',
      fallback: 'ProceduralPBR:plaster',
      source: 'Poly Haven',
      license: 'CC0 1.0'
    }
  },

  geoData: {
    delhiOsmCache: {
      path: './assets/geo/delhi_central_osm.json',
      fallback: 'DelhiGeoData:builtin',
      source: 'OpenStreetMap Overpass API',
      license: 'ODbL 1.0 (© OpenStreetMap contributors)'
    }
  },

  audio: {
    hindiVoicePackBase: './assets/audio/hindi_piper/',
    source: 'Rhasspy Piper TTS (hi_IN-rohan, hi_IN-pratham, hi_IN-priyamvada)',
    license: 'GPL-3.0 Engine / Per-Voice MODEL_CARD'
  }
});
