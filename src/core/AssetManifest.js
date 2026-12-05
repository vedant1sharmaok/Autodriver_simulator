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
    // Optional External Indian NPC GLB Overrides (MPFB2 / Sketchfab CC0-CCBY / Mixamo)
    npcMalePedestrian: {
      path: './assets/models/npcs/indian_male_pedestrian.glb',
      required: false,
      fallback: 'IndianNPCBuilder:MALE_PEDESTRIAN',
      source: 'MPFB2 / Sketchfab CC-BY / Mixamo',
      license: 'CC0 / CC-BY 4.0'
    },
    npcFemalePedestrian: {
      path: './assets/models/npcs/indian_female_saree.glb',
      required: false,
      fallback: 'IndianNPCBuilder:FEMALE_PEDESTRIAN',
      source: 'MPFB2 / Sketchfab CC-BY / Mixamo',
      license: 'CC0 / CC-BY 4.0'
    },
    npcChild: {
      path: './assets/models/npcs/indian_child.glb',
      required: false,
      fallback: 'IndianNPCBuilder:CHILD',
      source: 'MPFB2 / Original',
      license: 'CC0 / Original'
    },
    npcElderly: {
      path: './assets/models/npcs/indian_elderly.glb',
      required: false,
      fallback: 'IndianNPCBuilder:ELDERLY',
      source: 'MPFB2 / Original',
      license: 'CC0 / Original'
    },
    npcAutoDriver: {
      path: './assets/models/npcs/delhi_auto_driver.glb',
      required: false,
      fallback: 'IndianNPCBuilder:AUTO_DRIVER',
      source: 'MPFB2 / Original',
      license: 'CC0 / Original'
    },
    npcTaxiDriver: {
      path: './assets/models/npcs/delhi_taxi_driver.glb',
      required: false,
      fallback: 'IndianNPCBuilder:TAXI_DRIVER',
      source: 'MPFB2 / Original',
      license: 'CC0 / Original'
    },
    npcPassenger: {
      path: './assets/models/npcs/delhi_commuter_passenger.glb',
      required: false,
      fallback: 'IndianNPCBuilder:PASSENGER',
      source: 'MPFB2 / Sketchfab CC-BY',
      license: 'CC0 / CC-BY 4.0'
    },
    npcStreetVendor: {
      path: './assets/models/npcs/delhi_street_vendor.glb',
      required: false,
      fallback: 'IndianNPCBuilder:STREET_VENDOR',
      source: 'MPFB2 / Original',
      license: 'CC0 / Original'
    },
    npcShopkeeper: {
      path: './assets/models/npcs/delhi_shopkeeper.glb',
      required: false,
      fallback: 'IndianNPCBuilder:SHOPKEEPER',
      source: 'MPFB2 / Original',
      license: 'CC0 / Original'
    },
    npcTrafficPolice: {
      path: './assets/models/npcs/delhi_traffic_police.glb',
      required: false,
      fallback: 'IndianNPCBuilder:TRAFFIC_POLICE',
      source: 'MPFB2 / Original',
      license: 'CC0 / Original'
    },
    npcDeliveryRider: {
      path: './assets/models/npcs/indian_delivery_rider.glb',
      required: false,
      fallback: 'IndianNPCBuilder:DELIVERY_RIDER',
      source: 'MPFB2 / Original',
      license: 'CC0 / Original'
    },
    npcBusPassenger: {
      path: './assets/models/npcs/delhi_bus_passenger.glb',
      required: false,
      fallback: 'IndianNPCBuilder:BUS_PASSENGER',
      source: 'MPFB2 / Original',
      license: 'CC0 / Original'
    },
    npcRoadsideWorker: {
      path: './assets/models/npcs/delhi_roadside_worker.glb',
      required: false,
      fallback: 'IndianNPCBuilder:ROADSIDE_WORKER',
      source: 'MPFB2 / Original',
      license: 'CC0 / Original'
    },
    // Optional External Traffic Vehicle GLB Overrides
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
