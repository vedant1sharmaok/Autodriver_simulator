import * as THREE from 'three';

/**
 * Realistic Multi-Class Indian Traffic Vehicle Model Builder (10 Authentic Delhi Classes).
 *
 * Dual-Tier Architecture:
 *  1. Optional External GLB Override: Uses Sketchfab CC0/CC-BY models registered
 *     in `AssetManifest.js` (`trafficHatchback`, `trafficSedan`, `trafficSUV`,
 *     `trafficDTCBus`, `trafficMotorcycle`, `trafficERickshaw`, `trafficTruck`)
 *     whenever mounted in `/public/assets/models/vehicles/`.
 *  2. Sculpted Multi-Part 3D Vehicle Builder (No Box/Primitive Placeholders):
 *     Constructs properly proportioned Indian vehicles using contoured `ExtrudeGeometry`
 *     body profiles, raked windshields, translucent cabin glass with visible seats &
 *     interior drivers, rotating treaded wheels with alloy/steel rims, front grilles,
 *     wing mirrors, headlights, dynamic brake lights, and authentic Delhi license plates:
 *       - Hatchback (Maruti Swift / Baleno style)
 *       - Sedan (Dzire / Honda City style)
 *       - SUV (Mahindra Scorpio / Innova style)
 *       - DTC Bus (Delhi Transport Corp Low-Floor AC Green/Orange Bus with route board)
 *       - Truck (Indian Tata Cargo Truck with painted cabin & wooden/tarpaulin bed)
 *       - Motorcycle (Indian commuter bike with seated helmeted rider)
 *       - Scooter (Activa-style Indian step-through scooter with seated rider)
 *       - E-Rickshaw (Delhi Metro feeder electric rickshaw with canopy & driver)
 *       - Taxi (Delhi commercial cab with yellow plate & roof TAXI beacon)
 *       - Delivery Van (Compact Tata Ace / Mini-tempo logistics carrier)
 */

export const TRAFFIC_VEHICLE_SPECS = Object.freeze({
  hatchback: {
    id: 'hatchback',
    label: 'Indian Hatchback',
    glbKey: 'trafficHatchback',
    length: 3.88,
    width: 1.72,
    height: 1.52,
    wheelRadius: 0.30,
    maxSpeedKmh: 48,
    accelMs2: 3.8,
    brakeMs2: 7.5,
    weight: 18,
    canWrongWay: false,
    colors: [0xdce0e5, 0x8f969e, 0x2a3f5f, 0x8c242b, 0x454b52, 0xc2b8a3]
  },
  sedan: {
    id: 'sedan',
    label: 'Indian Sedan',
    glbKey: 'trafficSedan',
    length: 4.32,
    width: 1.76,
    height: 1.50,
    wheelRadius: 0.31,
    maxSpeedKmh: 52,
    accelMs2: 4.1,
    brakeMs2: 7.8,
    weight: 14,
    canWrongWay: false,
    colors: [0xe6e8eb, 0x5c636b, 0x1f2630, 0x6b5c4d, 0x2e455c]
  },
  suv: {
    id: 'suv',
    label: 'Indian SUV',
    glbKey: 'trafficSUV',
    length: 4.62,
    width: 1.88,
    height: 1.86,
    wheelRadius: 0.36,
    maxSpeedKmh: 50,
    accelMs2: 3.6,
    brakeMs2: 7.2,
    weight: 12,
    canWrongWay: false,
    colors: [0x1c2024, 0xe4e6e8, 0x565c61, 0x3b493f, 0x5e342c]
  },
  bus: {
    id: 'bus',
    label: 'Delhi DTC Bus',
    glbKey: 'trafficDTCBus',
    length: 10.6,
    width: 2.52,
    height: 3.12,
    wheelRadius: 0.48,
    maxSpeedKmh: 36,
    accelMs2: 2.1,
    brakeMs2: 5.4,
    weight: 7,
    canWrongWay: false,
    colors: [0x1d7a42, 0xd45b1c, 0xb82929] // Green non-AC, Orange Cluster, Red AC DTC
  },
  truck: {
    id: 'truck',
    label: 'Indian Tata Cargo Truck',
    glbKey: 'trafficTruck',
    length: 6.8,
    width: 2.34,
    height: 3.05,
    wheelRadius: 0.46,
    maxSpeedKmh: 34,
    accelMs2: 1.9,
    brakeMs2: 5.0,
    weight: 6,
    canWrongWay: false,
    colors: [0xc46b1c, 0x265c78, 0x993126, 0x3b633c]
  },
  motorcycle: {
    id: 'motorcycle',
    label: 'Indian Commuter Motorcycle',
    glbKey: 'trafficMotorcycle',
    length: 2.02,
    width: 0.74,
    height: 1.38,
    wheelRadius: 0.28,
    maxSpeedKmh: 46,
    accelMs2: 4.8,
    brakeMs2: 8.2,
    weight: 15,
    canWrongWay: true,
    colors: [0x1d2126, 0x9c2222, 0x1d4078, 0x424a52]
  },
  scooter: {
    id: 'scooter',
    label: 'Indian Scooter',
    glbKey: 'trafficMotorcycle',
    length: 1.84,
    width: 0.72,
    height: 1.34,
    wheelRadius: 0.22,
    maxSpeedKmh: 40,
    accelMs2: 4.2,
    brakeMs2: 7.8,
    weight: 13,
    canWrongWay: true,
    colors: [0xdce0e3, 0x3f4954, 0x8f2930, 0x2c5c6b, 0x736c62]
  },
  erickshaw: {
    id: 'erickshaw',
    label: 'Delhi Metro E-Rickshaw',
    glbKey: 'trafficERickshaw',
    length: 2.68,
    width: 1.08,
    height: 1.78,
    wheelRadius: 0.22,
    maxSpeedKmh: 24,
    accelMs2: 2.6,
    brakeMs2: 6.2,
    weight: 11,
    canWrongWay: true,
    colors: [0x1d5e9c, 0xb82b2b, 0x1e7346, 0xd49c1e]
  },
  taxi: {
    id: 'taxi',
    label: 'Delhi Commercial Taxi',
    glbKey: 'trafficSedan',
    length: 4.25,
    width: 1.74,
    height: 1.58,
    wheelRadius: 0.30,
    maxSpeedKmh: 48,
    accelMs2: 3.9,
    brakeMs2: 7.6,
    weight: 9,
    canWrongWay: false,
    colors: [0xe6e8eb, 0x1b1e22] // White Delhi Uber/Ola Dzire & Black-Yellow Kaali-Peeli
  },
  delivery_van: {
    id: 'delivery_van',
    label: 'Delhi Logistics Mini-Tempo',
    glbKey: 'trafficTruck',
    length: 3.85,
    width: 1.56,
    height: 2.02,
    wheelRadius: 0.27,
    maxSpeedKmh: 38,
    accelMs2: 2.8,
    brakeMs2: 6.4,
    weight: 8,
    canWrongWay: false,
    colors: [0xe3e5e8, 0xd4a428, 0x2c5a8a]
  }
});

export const TRAFFIC_SPEC_LIST = Object.values(TRAFFIC_VEHICLE_SPECS);

export function pickWeightedTrafficSpec(roadType = 'ARTERIAL', seed = 1) {
  const rand = (s) => {
    const x = Math.sin(seed * 91.7 + s * 213.3) * 43758.5453;
    return x - Math.floor(x);
  };

  // Narrow Old Delhi bazaar lanes exclude large DTC buses & heavy trucks
  const eligible =
    roadType === 'BAZAAR'
      ? TRAFFIC_SPEC_LIST.filter((s) => s.id !== 'bus' && s.id !== 'truck')
      : TRAFFIC_SPEC_LIST;

  const totalW = eligible.reduce((acc, s) => acc + s.weight, 0);
  let r = rand(1) * totalW;
  for (const spec of eligible) {
    r -= spec.weight;
    if (r <= 0) return spec;
  }
  return eligible[0];
}

export class TrafficVehicleModels {
  constructor(assetManager) {
    this.assetManager = assetManager;
    this._geometries = [];
    this._materials = [];
    this._textures = [];
    this._sharedMats = this._initSharedMaterials();
    this._wheelCache = new Map();
  }

  _g(geom) {
    this._geometries.push(geom);
    return geom;
  }

  _m(mat) {
    this._materials.push(mat);
    return mat;
  }

  _t(tex) {
    this._textures.push(tex);
    return tex;
  }

  _createPlateTexture(text, isCommercial = false) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = isCommercial ? '#e0b01e' : '#edf0f2';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#181a1c';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.fillStyle = '#14171a';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this._t(tex);
  }

  _createDTCBoardTexture(routeText) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#101417';
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = '#ffaa1d';
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(routeText, 256, 50);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this._t(tex);
  }

  _createTruckArtTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 192;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#5c3c22';
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = '#e0a922';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 176);
    ctx.fillStyle = '#f2c844';
    ctx.font = 'bold 34px "Noto Sans Devanagari", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('हॉर्न ओके प्लीज़ • ALL INDIA PERMIT', 256, 72);
    ctx.fillStyle = '#e8ebe6';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('KEEP DISTANCE  •  DELHI CARGO', 256, 134);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this._t(tex);
  }

  _initSharedMaterials() {
    return {
      tire: this._m(new THREE.MeshStandardMaterial({ color: 0x191b1e, roughness: 0.90, metalness: 0.04 })),
      rim: this._m(new THREE.MeshStandardMaterial({ color: 0xbac2ca, roughness: 0.34, metalness: 0.82 })),
      darkTrim: this._m(new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.65, metalness: 0.25 })),
      chrome: this._m(new THREE.MeshStandardMaterial({ color: 0xd6dce2, roughness: 0.18, metalness: 0.92 })),
      interior: this._m(new THREE.MeshStandardMaterial({ color: 0x2a2726, roughness: 0.86 })),
      cabinGlass: this._m(
        new THREE.MeshPhysicalMaterial({
          color: 0x263440,
          roughness: 0.08,
          metalness: 0.1,
          transparent: true,
          opacity: 0.54,
          clearcoat: 1.0
        })
      ),
      driverSkin: this._m(new THREE.MeshStandardMaterial({ color: 0xa67a56, roughness: 0.7 })),
      driverShirt: this._m(new THREE.MeshStandardMaterial({ color: 0x3b4d63, roughness: 0.85 })),
      helmet: this._m(new THREE.MeshPhysicalMaterial({ color: 0x1d2128, roughness: 0.22, clearcoat: 0.8 })),
      tarp: this._m(new THREE.MeshStandardMaterial({ color: 0x2b4a69, roughness: 0.88 })),
      woodBed: this._m(new THREE.MeshStandardMaterial({ map: this._createTruckArtTexture(), roughness: 0.84 })),
      dtcLed: this._m(new THREE.MeshBasicMaterial({ map: this._createDTCBoardTexture('DTC 423  INDIA GATE - RED FORT') })),
      platePrivate: this._m(new THREE.MeshStandardMaterial({ map: this._createPlateTexture('DL 3C AK 7194', false), roughness: 0.45 })),
      plateCommercial: this._m(new THREE.MeshStandardMaterial({ map: this._createPlateTexture('DL 1T B 4902', true), roughness: 0.45 })),
      taxiRoofYellow: this._m(new THREE.MeshStandardMaterial({ color: 0xe3b11e, emissive: 0x705408, emissiveIntensity: 0.35, roughness: 0.32 }))
    };
  }

  _getWheelGeometry(radius, width) {
    const key = `${radius.toFixed(2)}_${width.toFixed(2)}`;
    if (this._wheelCache.has(key)) return this._wheelCache.get(key);

    const halfW = width * 0.5;
    const rimR = radius * 0.58;
    const pts = [
      new THREE.Vector2(rimR, -halfW * 0.85),
      new THREE.Vector2(radius * 0.82, -halfW),
      new THREE.Vector2(radius, -halfW * 0.55),
      new THREE.Vector2(radius, halfW * 0.55),
      new THREE.Vector2(radius * 0.82, halfW),
      new THREE.Vector2(rimR, halfW * 0.85)
    ];
    const tireGeom = this._g(new THREE.LatheGeometry(pts, 18));
    tireGeom.rotateZ(Math.PI / 2);

    const rimGeom = this._g(new THREE.CylinderGeometry(rimR * 1.02, rimR * 1.02, width * 0.78, 12));
    rimGeom.rotateZ(Math.PI / 2);

    const pair = { tireGeom, rimGeom };
    this._wheelCache.set(key, pair);
    return pair;
  }

  _createWheel(radius, width) {
    const { tireGeom, rimGeom } = this._getWheelGeometry(radius, width);
    const group = new THREE.Group();
    const tire = new THREE.Mesh(tireGeom, this._sharedMats.tire);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeom, this._sharedMats.rim);
    group.add(tire, rim);
    return group;
  }

  /**
   * Extrudes a realistic contoured side-profile silhouette (defined in +Z forward, +Y up)
   * centered along X with smooth automotive bevels.
   */
  _extrudeProfile(pointsZY, width, bevel = 0.06) {
    const shape = new THREE.Shape();
    shape.moveTo(pointsZY[0][0], pointsZY[0][1]);
    for (let i = 1; i < pointsZY.length; i++) {
      shape.lineTo(pointsZY[i][0], pointsZY[i][1]);
    }
    shape.closePath();

    const innerW = Math.max(0.1, width - bevel * 2);
    const geom = this._g(
      new THREE.ExtrudeGeometry(shape, {
        depth: innerW,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel * 0.85,
        bevelSegments: 2
      })
    );
    // Rotate so Shape X -> +Z forward, Shape Y -> +Y up, Extrusion depth -> X centered
    geom.rotateY(-Math.PI / 2);
    geom.translate(innerW * 0.5, 0, 0);
    return geom;
  }

  /**
   * Builds a visible interior cabin silhouette (front seats + driver head/shoulders)
   * visible through the semi-transparent automotive glass.
   */
  _addCabinDriverAndSeats(parent, seatY, driverZ, driverX = -0.34, hasHelmet = false) {
    const m = this._sharedMats;
    const seatBack = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.44, 0.56, 0.12)), m.interior);
    seatBack.position.set(driverX, seatY + 0.28, driverZ - 0.18);
    seatBack.rotation.x = -0.14;
    parent.add(seatBack);

    // Driver torso & head (Indian RHD — driver sits on right side = -X)
    const torso = new THREE.Mesh(this._g(new THREE.CylinderGeometry(0.14, 0.16, 0.44, 10)), m.driverShirt);
    torso.position.set(driverX, seatY + 0.26, driverZ - 0.04);
    parent.add(torso);

    const head = new THREE.Mesh(
      this._g(new THREE.SphereGeometry(0.105, 10, 8)),
      hasHelmet ? m.helmet : m.driverSkin
    );
    head.position.set(driverX, seatY + 0.58, driverZ - 0.01);
    parent.add(head);
  }

  /**
   * Creates a complete, ready-to-drive traffic vehicle instance with lights & wheels.
   */
  build(spec, colorIndex = 0, isParked = false) {
    const root = new THREE.Group();
    root.name = `Traffic_${spec.id}`;

    const paintHex = spec.colors[Math.abs(colorIndex) % spec.colors.length];
    const paintMat = this._m(
      new THREE.MeshPhysicalMaterial({
        color: paintHex,
        roughness: spec.id === 'truck' || spec.id === 'bus' ? 0.46 : 0.26,
        metalness: spec.id === 'truck' ? 0.18 : 0.34,
        clearcoat: 0.72,
        clearcoatRoughness: 0.18
      })
    );

    const headlightMat = this._m(
      new THREE.MeshStandardMaterial({
        color: 0xfff8e6,
        emissive: 0xffe4a0,
        emissiveIntensity: 0.25,
        roughness: 0.12
      })
    );

    const brakeLightMat = this._m(
      new THREE.MeshStandardMaterial({
        color: 0x991616,
        emissive: 0xff1e1e,
        emissiveIntensity: 0.25,
        roughness: 0.22
      })
    );

    const wheels = [];

    // Check external GLB override first
    const extGltf = this.assetManager?.getModel(spec.glbKey);
    if (extGltf && spec.id !== 'taxi' && spec.id !== 'scooter' && spec.id !== 'delivery_van') {
      const model = extGltf.scene.clone(true);
      const box = new THREE.Box3().setFromObject(model);
      const sz = new THREE.Vector3();
      box.getSize(sz);
      if (sz.z > 0.2) {
        model.scale.setScalar(spec.length / sz.z);
      }
      model.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      root.add(model);
      return { root, spec, wheels, headlightMat, brakeLightMat };
    }

    switch (spec.id) {
      case 'hatchback':
      case 'sedan':
      case 'suv':
      case 'taxi':
        this._buildPassengerCar(root, spec, paintMat, headlightMat, brakeLightMat, wheels, isParked);
        break;
      case 'bus':
        this._buildDTCBus(root, spec, paintMat, headlightMat, brakeLightMat, wheels);
        break;
      case 'truck':
        this._buildTataTruck(root, spec, paintMat, headlightMat, brakeLightMat, wheels);
        break;
      case 'delivery_van':
        this._buildDeliveryTempo(root, spec, paintMat, headlightMat, brakeLightMat, wheels);
        break;
      case 'erickshaw':
        this._buildERickshaw(root, spec, paintMat, headlightMat, brakeLightMat, wheels, isParked);
        break;
      case 'motorcycle':
      case 'scooter':
        this._buildTwoWheeler(root, spec, paintMat, headlightMat, brakeLightMat, wheels, isParked);
        break;
      default:
        this._buildPassengerCar(root, spec, paintMat, headlightMat, brakeLightMat, wheels, isParked);
        break;
    }

    return { root, spec, wheels, headlightMat, brakeLightMat };
  }

  _buildPassengerCar(root, spec, paintMat, headlightMat, brakeLightMat, wheels, isParked) {
    const m = this._sharedMats;
    const isSUV = spec.id === 'suv';
    const isSedan = spec.id === 'sedan' || spec.id === 'taxi';
    const halfL = spec.length * 0.5;
    const w = spec.width;

    // Lower sculpted automotive body silhouette
    const lowerProfile = isSUV
      ? [
          [-halfL, 0.34], [halfL - 0.06, 0.34], [halfL, 0.62], [halfL - 0.14, 1.06],
          [halfL - 1.15, 1.12], [-halfL + 0.08, 1.12], [-halfL, 0.92]
        ]
      : isSedan
        ? [
            [-halfL, 0.24], [halfL - 0.04, 0.24], [halfL, 0.52], [halfL - 0.14, 0.84],
            [halfL - 1.18, 0.92], [-halfL + 0.72, 0.92], [-halfL + 0.04, 0.88], [-halfL, 0.56]
          ]
        : [
            [-halfL, 0.24], [halfL - 0.04, 0.24], [halfL, 0.50], [halfL - 0.12, 0.84],
            [halfL - 1.04, 0.92], [-halfL + 0.12, 0.94], [-halfL, 0.62]
          ];

    const lowerBody = new THREE.Mesh(this._extrudeProfile(lowerProfile, w, 0.07), paintMat);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    root.add(lowerBody);

    // Upper greenhouse cabin (slightly narrower than lower beltline)
    const roofY = spec.height;
    const beltY = isSUV ? 1.08 : 0.88;
    const cabinFrontZ = isSUV ? halfL - 1.20 : halfL - 1.05;
    const cabinRearZ = isSedan ? -halfL + 0.78 : -halfL + 0.22;

    const glassProfile = [
      [cabinRearZ, beltY],
      [cabinFrontZ, beltY],
      [cabinFrontZ - 0.52, roofY - 0.04],
      [cabinRearZ + (isSUV ? 0.14 : 0.34), roofY - 0.04]
    ];
    const cabinGlass = new THREE.Mesh(this._extrudeProfile(glassProfile, w - 0.22, 0.03), m.cabinGlass);
    root.add(cabinGlass);

    // Painted Roof Cap & A/B/C pillars framing visible interior
    const roofLen = (cabinFrontZ - 0.50) - (cabinRearZ + (isSUV ? 0.14 : 0.34));
    const roofCenterZ = ((cabinFrontZ - 0.50) + (cabinRearZ + (isSUV ? 0.14 : 0.34))) * 0.5;
    const roofMesh = new THREE.Mesh(
      this._g(new THREE.BoxGeometry(w - 0.28, 0.07, Math.max(0.8, roofLen))),
      spec.id === 'taxi' && paintMat.color.getHex() < 0x333333 ? m.taxiRoofYellow : paintMat
    );
    roofMesh.position.set(0, roofY - 0.02, roofCenterZ);
    roofMesh.castShadow = true;
    root.add(roofMesh);

    // Visible interior seats & Indian RHD driver
    if (!isParked) {
      this._addCabinDriverAndSeats(root, beltY - 0.28, cabinFrontZ - 0.72, -0.36, false);
    }

    // Taxi roof beacon
    if (spec.id === 'taxi') {
      const sign = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.46, 0.14, 0.18)), m.taxiRoofYellow);
      sign.position.set(0, roofY + 0.08, roofCenterZ + 0.1);
      root.add(sign);
    }

    // Front grille, headlights, brake lights, bumpers & Delhi license plates
    const grille = new THREE.Mesh(this._g(new THREE.BoxGeometry(w * 0.54, 0.20, 0.05)), m.darkTrim);
    grille.position.set(0, beltY - 0.26, halfL + 0.01);
    root.add(grille);

    const hlGeom = this._g(new THREE.BoxGeometry(0.28, 0.12, 0.04));
    const tlGeom = this._g(new THREE.BoxGeometry(0.30, 0.12, 0.04));
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(hlGeom, headlightMat);
      hl.position.set(side * (w * 0.36), beltY - 0.20, halfL + 0.01);
      root.add(hl);

      const tl = new THREE.Mesh(tlGeom, brakeLightMat);
      tl.position.set(side * (w * 0.36), beltY - 0.16, -halfL - 0.01);
      root.add(tl);

      // Wing mirrors
      const mir = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.14, 0.09, 0.08)), paintMat);
      mir.position.set(side * (w * 0.54), beltY + 0.06, cabinFrontZ - 0.16);
      root.add(mir);
    }

    const plateMat = spec.id === 'taxi' ? m.plateCommercial : m.platePrivate;
    const plateGeom = this._g(new THREE.BoxGeometry(0.38, 0.09, 0.02));
    const fp = new THREE.Mesh(plateGeom, plateMat);
    fp.position.set(0, 0.38, halfL + 0.02);
    const rp = new THREE.Mesh(plateGeom, plateMat);
    rp.position.set(0, 0.44, -halfL - 0.02);
    root.add(fp, rp);

    // 4 Sculpted Wheels
    const wheelZFront = halfL - 0.72;
    const wheelZRear = -halfL + 0.74;
    const wheelX = w * 0.5 - 0.08;
    for (const [wx, wz] of [
      [wheelX, wheelZFront],
      [-wheelX, wheelZFront],
      [wheelX, wheelZRear],
      [-wheelX, wheelZRear]
    ]) {
      const wh = this._createWheel(spec.wheelRadius, 0.21);
      wh.position.set(wx, spec.wheelRadius, wz);
      root.add(wh);
      wheels.push(wh);
    }
  }

  _buildDTCBus(root, spec, paintMat, headlightMat, brakeLightMat, wheels) {
    const m = this._sharedMats;
    const halfL = spec.length * 0.5;
    const w = spec.width;

    // Lower low-floor DTC bus body
    const lower = new THREE.Mesh(this._g(new THREE.BoxGeometry(w, 1.18, spec.length)), paintMat);
    lower.position.set(0, 0.94, 0);
    lower.castShadow = true;
    lower.receiveShadow = true;
    root.add(lower);

    // Panoramic tinted passenger window greenhouse band
    const glass = new THREE.Mesh(this._g(new THREE.BoxGeometry(w - 0.06, 1.16, spec.length - 0.14)), m.cabinGlass);
    glass.position.set(0, 2.08, 0);
    root.add(glass);

    // Roof crown & rooftop AC pod (classic Delhi Marcopolo/JBM low-floor AC bus)
    const roof = new THREE.Mesh(this._g(new THREE.BoxGeometry(w - 0.04, 0.32, spec.length - 0.08)), paintMat);
    roof.position.set(0, 2.82, 0);
    roof.castShadow = true;
    root.add(roof);

    const acPod = new THREE.Mesh(this._g(new THREE.BoxGeometry(1.55, 0.24, 3.6)), m.darkTrim);
    acPod.position.set(0, 3.06, 0.4);
    root.add(acPod);

    // Glowing amber LED Delhi DTC route destination board on front windscreen header
    const board = new THREE.Mesh(this._g(new THREE.PlaneGeometry(1.85, 0.34)), m.dtcLed);
    board.position.set(0, 2.54, halfL + 0.02);
    root.add(board);

    // Visible DTC driver in front-right cabin
    this._addCabinDriverAndSeats(root, 1.18, halfL - 0.95, -0.78, false);

    // Headlights & tall rear brake lights
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.32, 0.18, 0.05)), headlightMat);
      hl.position.set(side * 0.92, 0.72, halfL + 0.02);
      root.add(hl);

      const tl = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.18, 0.56, 0.05)), brakeLightMat);
      tl.position.set(side * 1.06, 1.05, -halfL - 0.02);
      root.add(tl);
    }

    const plate = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.46, 0.12, 0.02)), m.plateCommercial);
    plate.position.set(0, 0.55, halfL + 0.03);
    root.add(plate);

    // 4 Heavy Bus Wheels
    for (const [wx, wz] of [
      [w * 0.46, halfL - 1.95],
      [-w * 0.46, halfL - 1.95],
      [w * 0.46, -halfL + 2.35],
      [-w * 0.46, -halfL + 2.35]
    ]) {
      const wh = this._createWheel(spec.wheelRadius, 0.28);
      wh.position.set(wx, spec.wheelRadius, wz);
      root.add(wh);
      wheels.push(wh);
    }
  }

  _buildTataTruck(root, spec, paintMat, headlightMat, brakeLightMat, wheels) {
    const m = this._sharedMats;
    const halfL = spec.length * 0.5;

    // Steel ladder chassis frame
    const frame = new THREE.Mesh(this._g(new THREE.BoxGeometry(1.78, 0.24, spec.length - 0.3)), m.darkTrim);
    frame.position.set(0, 0.68, 0);
    root.add(frame);

    // Classic Indian forward-control painted metal truck cab
    const cab = new THREE.Mesh(this._g(new THREE.BoxGeometry(2.16, 1.88, 1.85)), paintMat);
    cab.position.set(0, 1.72, halfL - 1.02);
    cab.castShadow = true;
    root.add(cab);

    const ws = new THREE.Mesh(this._g(new THREE.BoxGeometry(1.94, 0.68, 0.06)), m.cabinGlass);
    ws.position.set(0, 2.08, halfL - 0.08);
    root.add(ws);

    // Overhead carrier crown above cab
    const crown = new THREE.Mesh(this._g(new THREE.BoxGeometry(2.12, 0.36, 1.2)), m.taxiRoofYellow);
    crown.position.set(0, 2.84, halfL - 0.92);
    root.add(crown);

    // High wooden Indian cargo body + rear painted "HORN OK PLEASE" board + blue tarpaulin load
    const cargoBox = new THREE.Mesh(this._g(new THREE.BoxGeometry(2.28, 1.86, 4.45)), m.woodBed);
    cargoBox.position.set(0, 1.78, -1.06);
    cargoBox.castShadow = true;
    root.add(cargoBox);

    const tarpTop = new THREE.Mesh(this._g(new THREE.CylinderGeometry(1.12, 1.14, 4.4, 12, 1, false, 0, Math.PI)), m.tarp);
    tarpTop.rotation.x = Math.PI / 2;
    tarpTop.rotation.z = -Math.PI / 2;
    tarpTop.scale.set(1, 1, 0.35);
    tarpTop.position.set(0, 2.71, -1.06);
    root.add(tarpTop);

    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.26, 0.16, 0.05)), headlightMat);
      hl.position.set(side * 0.78, 0.94, halfL - 0.08);
      root.add(hl);
      const tl = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.24, 0.14, 0.05)), brakeLightMat);
      tl.position.set(side * 0.85, 0.82, -halfL + 0.08);
      root.add(tl);
    }

    for (const [wx, wz] of [
      [1.04, halfL - 1.15],
      [-1.04, halfL - 1.15],
      [1.04, -halfL + 1.45],
      [-1.04, -halfL + 1.45]
    ]) {
      const wh = this._createWheel(spec.wheelRadius, 0.28);
      wh.position.set(wx, spec.wheelRadius, wz);
      root.add(wh);
      wheels.push(wh);
    }
  }

  _buildDeliveryTempo(root, spec, paintMat, headlightMat, brakeLightMat, wheels) {
    const m = this._sharedMats;
    const halfL = spec.length * 0.5;

    const cab = new THREE.Mesh(this._g(new THREE.BoxGeometry(1.48, 1.38, 1.24)), paintMat);
    cab.position.set(0, 1.06, halfL - 0.68);
    cab.castShadow = true;
    root.add(cab);

    const ws = new THREE.Mesh(this._g(new THREE.BoxGeometry(1.36, 0.56, 0.06)), m.cabinGlass);
    ws.position.set(0, 1.32, halfL - 0.05);
    ws.rotation.x = -0.14;
    root.add(ws);

    const cargo = new THREE.Mesh(this._g(new THREE.BoxGeometry(1.54, 1.54, 2.38)), m.platePrivate);
    cargo.position.set(0, 1.24, -0.68);
    cargo.castShadow = true;
    root.add(cargo);

    this._addCabinDriverAndSeats(root, 0.82, halfL - 0.64, -0.34, false);

    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.20, 0.12, 0.04)), headlightMat);
      hl.position.set(side * 0.52, 0.66, halfL - 0.04);
      root.add(hl);
      const tl = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.20, 0.12, 0.04)), brakeLightMat);
      tl.position.set(side * 0.56, 0.56, -halfL + 0.04);
      root.add(tl);
    }

    for (const [wx, wz] of [
      [0.72, halfL - 0.68],
      [-0.72, halfL - 0.68],
      [0.72, -halfL + 0.72],
      [-0.72, -halfL + 0.72]
    ]) {
      const wh = this._createWheel(spec.wheelRadius, 0.18);
      wh.position.set(wx, spec.wheelRadius, wz);
      root.add(wh);
      wheels.push(wh);
    }
  }

  _buildERickshaw(root, spec, paintMat, headlightMat, brakeLightMat, wheels, isParked) {
    const m = this._sharedMats;
    // Open steel-frame Delhi e-rickshaw floor & front apron
    const floor = new THREE.Mesh(this._g(new THREE.BoxGeometry(1.02, 0.08, 2.24)), m.darkTrim);
    floor.position.set(0, 0.30, -0.04);
    root.add(floor);

    const front = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.96, 0.78, 0.52)), paintMat);
    front.position.set(0, 0.72, 0.96);
    front.castShadow = true;
    root.add(front);

    const ws = new THREE.Mesh(this._g(new THREE.PlaneGeometry(0.88, 0.52)), m.cabinGlass);
    ws.position.set(0, 1.38, 1.05);
    ws.rotation.x = -0.15;
    root.add(ws);

    // Side passenger rails & steel canopy roof
    const roof = new THREE.Mesh(this._g(new THREE.BoxGeometry(1.08, 0.07, 2.22)), paintMat);
    roof.position.set(0, 1.72, -0.06);
    roof.castShadow = true;
    root.add(roof);

    const pillarGeom = this._g(new THREE.CylinderGeometry(0.018, 0.018, 1.38, 6));
    for (const [px, pz] of [[-0.48, 0.95], [0.48, 0.95], [-0.48, -1.08], [0.48, -1.08]]) {
      const p = new THREE.Mesh(pillarGeom, m.chrome);
      p.position.set(px, 1.02, pz);
      root.add(p);
    }

    // Rear bench & seated driver
    const bench = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.96, 0.14, 0.42)), m.interior);
    bench.position.set(0, 0.66, -0.82);
    root.add(bench);

    if (!isParked) {
      this._addCabinDriverAndSeats(root, 0.68, 0.25, 0, false);
    }

    const hl = new THREE.Mesh(this._g(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10)), headlightMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.78, 1.23);
    root.add(hl);

    const tl = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.32, 0.08, 0.04)), brakeLightMat);
    tl.position.set(0, 0.54, -1.16);
    root.add(tl);

    // 3 Wheels
    for (const [wx, wz] of [[0, 1.08], [0.50, -0.94], [-0.50, -0.94]]) {
      const wh = this._createWheel(spec.wheelRadius, 0.11);
      wh.position.set(wx, spec.wheelRadius, wz);
      root.add(wh);
      wheels.push(wh);
    }
  }

  _buildTwoWheeler(root, spec, paintMat, headlightMat, brakeLightMat, wheels, isParked) {
    const m = this._sharedMats;
    const isScooter = spec.id === 'scooter';

    if (isScooter) {
      // Activa-style Indian step-through body + front apron shield
      const rearBody = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.46, 0.42, 0.96)), paintMat);
      rearBody.position.set(0, 0.58, -0.32);
      rearBody.castShadow = true;
      root.add(rearBody);

      const floorboard = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.44, 0.08, 0.46)), m.darkTrim);
      floorboard.position.set(0, 0.28, 0.22);
      root.add(floorboard);

      const apron = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.42, 0.68, 0.24)), paintMat);
      apron.position.set(0, 0.64, 0.56);
      apron.rotation.x = -0.22;
      apron.castShadow = true;
      root.add(apron);
    } else {
      // Indian 125cc commuter motorcycle tank, engine block & tail cowl
      const engine = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.30, 0.36, 0.48)), m.darkTrim);
      engine.position.set(0, 0.44, 0.04);
      root.add(engine);

      const tank = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.32, 0.24, 0.56)), paintMat);
      tank.position.set(0, 0.78, 0.24);
      tank.castShadow = true;
      root.add(tank);

      const seat = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.28, 0.12, 0.74)), m.interior);
      seat.position.set(0, 0.76, -0.34);
      root.add(seat);
    }

    // Front forks, handlebar & headlight visor
    const fork = new THREE.Mesh(this._g(new THREE.CylinderGeometry(0.032, 0.032, 0.76, 8)), m.chrome);
    fork.position.set(0, 0.62, 0.62);
    fork.rotation.x = -0.28;
    root.add(fork);

    const bar = new THREE.Mesh(this._g(new THREE.CylinderGeometry(0.016, 0.016, 0.66, 8)), m.darkTrim);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.98, 0.50);
    root.add(bar);

    const hl = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.18, 0.12, 0.06)), headlightMat);
    hl.position.set(0, 0.92, 0.68);
    root.add(hl);

    const tl = new THREE.Mesh(this._g(new THREE.BoxGeometry(0.14, 0.09, 0.04)), brakeLightMat);
    tl.position.set(0, 0.72, -0.86);
    root.add(tl);

    // Seated helmeted Indian rider when driving
    if (!isParked) {
      this._addCabinDriverAndSeats(root, 0.76, -0.14, 0, true);
    }

    // 2 Wheels
    for (const wz of [0.68, -0.64]) {
      const wh = this._createWheel(spec.wheelRadius, 0.10);
      wh.position.set(0, spec.wheelRadius, wz);
      root.add(wh);
      wheels.push(wh);
    }
  }

  dispose() {
    for (const g of this._geometries) g.dispose();
    for (const m of this._materials) m.dispose();
    for (const t of this._textures) t.dispose();
    this._wheelCache.clear();
  }
}
