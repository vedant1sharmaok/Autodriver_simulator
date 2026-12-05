import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';

/**
 * Realistic Indian Bajaj RE Compact CNG Auto-Rickshaw 3D Model (Delhi Yellow-Green Livery).
 *
 * Coordinate Convention (SI meters):
 *   +Z = Forward (Front Nose)
 *   +Y = Up (Ground plane at Y = 0 when wheels touch road)
 *   +X = Driver Left | -X = Driver Right
 *
 * Dual-Tier Support:
 *  - Loads optional Blender/Sketchfab GLB from `public/assets/models/vehicles/bajaj_re_cng_delhi.glb`
 *  - Otherwise builds a multi-panel sculpted Delhi auto-rickshaw with curved extruded
 *    bodywork, split framed windscreen + wiper, folding dark canvas canopy over tubular
 *    steel roof bows, authentic Delhi DL-1R plates & Hindi rear artwork, glowing digital
 *    fare meter, live steering handlebar with grip sockets for DriverAnimator 2-bone IK,
 *    sculpted passenger bench + driver seat, working halogen headlights/brake/indicator lights,
 *    and zone-tagged deformable mesh panels ready for CHUNK 010 DamageSystem.
 */
export class AutoRickshawModel {
  constructor(assetManager) {
    this.assetManager = assetManager;

    this.root = new THREE.Group();
    this.root.name = 'BajajRE_DelhiAuto';

    this.chassisGroup = new THREE.Group();
    this.chassisGroup.name = 'AutoChassis';
    this.root.add(this.chassisGroup);

    // Live animated sub-assemblies
    this.frontForkGroup = new THREE.Group();
    this.steeringColumnGroup = new THREE.Group();
    this.leftGripSocket = new THREE.Object3D();
    this.rightGripSocket = new THREE.Object3D();
    this.driverSeatSocket = new THREE.Object3D();
    this.passengerSeatSockets = []; // [left, center, right]
    this.wiperPivot = new THREE.Group();

    // 3 Wheel assemblies: [0 = Front, 1 = Rear Left, 2 = Rear Right]
    this.wheelGroups = [];
    this.wheelSpinMeshes = [];

    // Lighting references
    this.headlightSpot = null;
    this.headlightLensMat = null;
    this.brakeLightMat = null;
    this.leftIndicatorMat = null;
    this.rightIndicatorMat = null;
    this.cabinDomeLight = null;

    // Damageable panel registry for CHUNK 010 DamageSystem
    /** @type {Record<string, THREE.Mesh[]>} */
    this.deformableZones = {
      front: [],
      rear: [],
      left: [],
      right: [],
      roof: []
    };
    this.windscreenGlassMesh = null;
    this.windscreenCrackMesh = null;

    // Dynamic cockpit fare meter canvas
    this._meterCanvas = null;
    this._meterCtx = null;
    this._meterTex = null;

    this._geometries = [];
    this._materials = [];
    this._textures = [];

    this._build();
  }

  _trackGeom(g) {
    this._geometries.push(g);
    return g;
  }

  _trackMat(m) {
    this._materials.push(m);
    return m;
  }

  _trackTex(t) {
    this._textures.push(t);
    return t;
  }

  /**
   * Registers a mesh as permanently deformable by CHUNK 010 DamageSystem,
   * snapshotting its clean rest vertices so repairs can smoothly restore it.
   */
  _registerDeformable(mesh, zone) {
    if (!mesh || !mesh.geometry?.attributes?.position) return;
    const pos = mesh.geometry.attributes.position;
    mesh.userData.damageZone = zone;
    mesh.userData.restPositions = new Float32Array(pos.array);
    if (!this.deformableZones[zone]) {
      this.deformableZones[zone] = [];
    }
    this.deformableZones[zone].push(mesh);
  }

  _build() {
    const extGltf = this.assetManager?.getModel('autoRickshawBajajRE');
    if (extGltf) {
      this._mountExternalGLB(extGltf);
      return;
    }
    this._buildDetailedBajajRE();
  }

  _mountExternalGLB(gltf) {
    const model = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.z > 0.1) {
      const scale = CONFIG.AUTO_SPEC.lengthMeters / size.z;
      model.scale.setScalar(scale);
    }
    model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    this.chassisGroup.add(model);
    this._setupStandardSocketsAndLights();
  }

  // ===========================================================================
  // AUTHENTIC DELHI TEXTURES (Number Plates, Rear Hindi Art, Dashboard, Meter)
  // ===========================================================================

  _createNumberPlateTexture(plateText) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d');

    // Commercial Indian yellow HSRP plate
    ctx.fillStyle = '#e4b31c';
    ctx.fillRect(0, 0, 512, 128);

    // Metallic border
    ctx.strokeStyle = '#181818';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);

    // Blue IND hologram strip on left
    ctx.fillStyle = '#1b4794';
    ctx.fillRect(14, 14, 52, 100);
    ctx.fillStyle = '#e8eef8';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('IND', 40, 96);
    ctx.strokeStyle = '#9ac0f5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(40, 44, 11, 0, Math.PI * 2);
    ctx.stroke();

    // Registration Number
    ctx.fillStyle = '#141414';
    ctx.font = 'bold 58px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(plateText, 286, 68);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this._trackTex(tex);
  }

  _createRearBumperArtTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');

    // Delhi auto green painted sheet metal with subtle grime
    ctx.fillStyle = '#165a34';
    ctx.fillRect(0, 0, 512, 256);

    // Yellow top divider stripe
    ctx.fillStyle = '#dba51b';
    ctx.fillRect(0, 0, 512, 34);

    // Red-white reflective safety hazard strip at bottom
    for (let x = 0; x < 512; x += 32) {
      ctx.fillStyle = (x / 32) % 2 === 0 ? '#c9332b' : '#e8e4da';
      ctx.fillRect(x, 224, 32, 20);
    }

    // Authentic Delhi CNG auto markings
    ctx.fillStyle = '#f2c230';
    ctx.font = 'bold 28px "Noto Sans Devanagari", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('हॉर्न ओके प्लीज़', 256, 78);

    ctx.fillStyle = '#eef2ee';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('HORN OK PLEASE  •  CNG', 256, 118);

    ctx.fillStyle = '#d9e3d8';
    ctx.font = '18px monospace';
    ctx.fillText('DELHI TRAFFIC HELPLINE: 1095', 256, 206);

    // Subtle lower road dust gradient
    const grime = ctx.createLinearGradient(0, 150, 0, 256);
    grime.addColorStop(0, 'rgba(64, 52, 38, 0)');
    grime.addColorStop(1, 'rgba(58, 46, 34, 0.34)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, 150, 512, 106);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this._trackTex(tex);
  }

  _createSideLiveryTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');

    // Upper Delhi yellow band, lower Delhi CNG green skirt
    ctx.fillStyle = '#dba51b';
    ctx.fillRect(0, 0, 512, 72);
    ctx.fillStyle = '#155832';
    ctx.fillRect(0, 72, 512, 184);

    // Thin black trim line
    ctx.fillStyle = '#14171a';
    ctx.fillRect(0, 68, 512, 7);

    // Official Delhi green-white CNG badge
    ctx.fillStyle = '#f2f4f0';
    ctx.beginPath();
    ctx.roundRect(356, 102, 118, 52, 8);
    ctx.fill();
    ctx.strokeStyle = '#155832';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#155832';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CNG', 415, 138);

    // Subtle weathered lower splash grime
    const dirt = ctx.createLinearGradient(0, 185, 0, 256);
    dirt.addColorStop(0, 'rgba(52,44,34,0)');
    dirt.addColorStop(1, 'rgba(52,44,34,0.38)');
    ctx.fillStyle = dirt;
    ctx.fillRect(0, 185, 512, 71);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this._trackTex(tex);
  }

  _createDashboardGaugeTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#161a1e';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#9aa3ad';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(128, 128, 108, 0, Math.PI * 2);
    ctx.stroke();

    // Speed ticks 0..80 km/h
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * 0.78 + (i / 8) * Math.PI * 1.44;
      const x1 = 128 + Math.cos(a) * 86;
      const y1 = 128 + Math.sin(a) * 86;
      const x2 = 128 + Math.cos(a) * 100;
      const y2 = 128 + Math.sin(a) * 100;
      ctx.strokeStyle = i >= 6 ? '#d9483b' : '#e6ebf0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.fillStyle = '#dce2e8';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i * 10), 128 + Math.cos(a) * 68, 128 + Math.sin(a) * 68);
    }

    ctx.fillStyle = '#43b572';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('BAJAJ RE', 128, 168);
    ctx.fillStyle = '#9aa3ad';
    ctx.font = '12px monospace';
    ctx.fillText('km/h', 128, 188);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this._trackTex(tex);
  }

  _initFareMeterTexture() {
    this._meterCanvas = document.createElement('canvas');
    this._meterCanvas.width = 256;
    this._meterCanvas.height = 128;
    this._meterCtx = this._meterCanvas.getContext('2d');
    this._meterTex = this._trackTex(new THREE.CanvasTexture(this._meterCanvas));
    this._meterTex.colorSpace = THREE.SRGBColorSpace;
    this.updateFareMeter(30, 'FOR HIRE');
    return this._meterTex;
  }

  /**
   * Updates the 3D glowing red LED Delhi auto fare meter mounted beside the windscreen.
   */
  updateFareMeter(fareINR, statusLabel = 'HIRED') {
    if (!this._meterCtx || !this._meterTex) return;
    const ctx = this._meterCtx;
    ctx.fillStyle = '#121518';
    ctx.fillRect(0, 0, 256, 128);

    ctx.strokeStyle = '#404850';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 120);

    // Status LED
    ctx.fillStyle = statusLabel === 'HIRED' ? '#e04238' : '#32c76b';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(statusLabel, 16, 30);

    ctx.fillStyle = '#8b95a0';
    ctx.font = '13px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('DELHI METER', 240, 28);

    // Digital Red 7-Segment-style Fare Readout
    ctx.fillStyle = '#ff3b2f';
    ctx.font = 'bold 54px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`₹${Math.round(fareINR).toString().padStart(3, '0')}`, 128, 92);

    this._meterTex.needsUpdate = true;
  }

  _createTireTreadBumpTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgb(110,110,110)';
    ctx.fillRect(0, 0, 256, 128);

    ctx.fillStyle = 'rgb(215,215,215)';
    for (let x = 0; x < 256; x += 16) {
      ctx.fillRect(x + 2, 12, 10, 42);
      ctx.fillRect(x + 6, 72, 10, 42);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 1);
    return this._trackTex(tex);
  }

  // ===========================================================================
  // SCULPTED WHEEL BUILDER (3x 4.00-8 Indian Auto-Rickshaw Tires)
  // ===========================================================================

  _createWheelAssembly(tireMat, rimMat, hubMat, radius) {
    const wheelGroup = new THREE.Group();
    const spinGroup = new THREE.Group();
    wheelGroup.add(spinGroup);

    // Sculpted tire cross-section via LatheGeometry (rotates around Y -> rotated to X axle)
    const widthHalf = 0.062;
    const rimR = radius * 0.54;
    const profilePts = [
      new THREE.Vector2(rimR, -widthHalf * 0.82),
      new THREE.Vector2(radius * 0.78, -widthHalf),
      new THREE.Vector2(radius * 0.96, -widthHalf * 0.88),
      new THREE.Vector2(radius, -widthHalf * 0.45),
      new THREE.Vector2(radius, widthHalf * 0.45),
      new THREE.Vector2(radius * 0.96, widthHalf * 0.88),
      new THREE.Vector2(radius * 0.78, widthHalf),
      new THREE.Vector2(rimR, widthHalf * 0.82)
    ];
    const tireGeom = this._trackGeom(new THREE.LatheGeometry(profilePts, 24));
    tireGeom.rotateZ(Math.PI / 2);
    const tireMesh = new THREE.Mesh(tireGeom, tireMat);
    tireMesh.castShadow = true;
    tireMesh.receiveShadow = true;
    spinGroup.add(tireMesh);

    // Stamped steel rim dish
    const rimGeom = this._trackGeom(new THREE.CylinderGeometry(rimR * 1.03, rimR * 1.03, widthHalf * 1.55, 18));
    rimGeom.rotateZ(Math.PI / 2);
    const rimMesh = new THREE.Mesh(rimGeom, rimMat);
    spinGroup.add(rimMesh);

    // Center hubcap + 4 lug bolts
    const hubGeom = this._trackGeom(new THREE.CylinderGeometry(0.036, 0.042, widthHalf * 1.75, 12));
    hubGeom.rotateZ(Math.PI / 2);
    const hubMesh = new THREE.Mesh(hubGeom, hubMat);
    spinGroup.add(hubMesh);

    const boltGeom = this._trackGeom(new THREE.CylinderGeometry(0.008, 0.008, widthHalf * 1.66, 6));
    boltGeom.rotateZ(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const bolt = new THREE.Mesh(boltGeom, hubMat);
      bolt.position.set(0, Math.cos(a) * 0.068, Math.sin(a) * 0.068);
      spinGroup.add(bolt);
    }

    return { wheelGroup, spinGroup };
  }

  // ===========================================================================
  // DETAILED BAJAJ RE DELHI AUTO-RICKSHAW CONSTRUCTION
  // ===========================================================================

  _buildDetailedBajajRE() {
    // Realistic physically-based materials
    const greenPaintMat = this._trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x165c35, // Authentic Delhi CNG Auto Green
        roughness: 0.34,
        metalness: 0.22,
        clearcoat: 0.65,
        clearcoatRoughness: 0.22
      })
    );

    const yellowPaintMat = this._trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xdca41c, // Authentic Delhi Auto Yellow
        roughness: 0.32,
        metalness: 0.18,
        clearcoat: 0.62,
        clearcoatRoughness: 0.24
      })
    );

    const sideLiveryMat = this._trackMat(
      new THREE.MeshPhysicalMaterial({
        map: this._createSideLiveryTexture(),
        roughness: 0.36,
        metalness: 0.18,
        clearcoat: 0.55,
        clearcoatRoughness: 0.28
      })
    );

    const rearArtMat = this._trackMat(
      new THREE.MeshPhysicalMaterial({
        map: this._createRearBumperArtTexture(),
        roughness: 0.42,
        metalness: 0.16,
        clearcoat: 0.45
      })
    );

    const canopyCanvasMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d2226, // Weathered black-charcoal tarpaulin/rexine roof
        roughness: 0.88,
        metalness: 0.04,
        side: THREE.DoubleSide
      })
    );

    const frameSteelMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1a1e22,
        roughness: 0.48,
        metalness: 0.72
      })
    );

    const chromeMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd5dce2,
        roughness: 0.16,
        metalness: 0.94
      })
    );

    const rubberMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x191b1d,
        roughness: 0.92,
        metalness: 0.02
      })
    );

    const tireMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1a1c1f,
        bumpMap: this._createTireTreadBumpTexture(),
        bumpScale: 0.015,
        roughness: 0.88,
        metalness: 0.04
      })
    );

    const rimMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xadb5bd,
        roughness: 0.42,
        metalness: 0.75
      })
    );

    const seatRexineMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x261d1a, // Quilted dark brown-black auto rexine upholstery
        roughness: 0.68,
        metalness: 0.05
      })
    );

    const floorMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x222629,
        roughness: 0.90,
        metalness: 0.25
      })
    );

    const glassMat = this._trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd9e8e4,
        roughness: 0.06,
        metalness: 0.0,
        transmission: 0.82,
        transparent: true,
        opacity: 0.36,
        ior: 1.5,
        clearcoat: 1.0
      })
    );

    const mirrorGlassMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdce6ee,
        roughness: 0.05,
        metalness: 0.98
      })
    );

    const plateMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        map: this._createNumberPlateTexture(CONFIG.AUTO_SPEC.delhiNumberPlate),
        roughness: 0.45,
        metalness: 0.15
      })
    );

    // -------------------------------------------------------------------------
    // 1. UNDERBODY CHASSIS FLOOR PAN & TUBULAR SUBFRAME
    // -------------------------------------------------------------------------
    const floorGeom = this._trackGeom(new THREE.BoxGeometry(1.16, 0.06, 2.18, 4, 1, 6));
    const floorMesh = new THREE.Mesh(floorGeom, floorMat);
    floorMesh.position.set(0, 0.27, -0.04);
    floorMesh.castShadow = true;
    floorMesh.receiveShadow = true;
    this.chassisGroup.add(floorMesh);

    // Side footstep sills (yellow-black steel lip)
    for (const side of [-1, 1]) {
      const sillGeom = this._trackGeom(new THREE.BoxGeometry(0.08, 0.05, 1.38));
      const sill = new THREE.Mesh(sillGeom, frameSteelMat);
      sill.position.set(side * 0.60, 0.26, -0.14);
      this.chassisGroup.add(sill);
    }

    // -------------------------------------------------------------------------
    // 2. CURVED FRONT COWL / NOSE APRON (Iconic Bajaj RE Silhouette)
    // -------------------------------------------------------------------------
    const cowlShape = new THREE.Shape();
    // Side profile (X in shape = Z forward, Y in shape = Y up)
    cowlShape.moveTo(0.56, 0.28);
    cowlShape.lineTo(1.22, 0.36);
    cowlShape.quadraticCurveTo(1.34, 0.56, 1.24, 0.86);
    cowlShape.quadraticCurveTo(1.15, 1.04, 0.86, 1.09);
    cowlShape.lineTo(0.58, 1.04);
    cowlShape.lineTo(0.56, 0.28);

    const cowlGeom = this._trackGeom(
      new THREE.ExtrudeGeometry(cowlShape, {
        depth: 1.06,
        bevelEnabled: true,
        bevelThickness: 0.07,
        bevelSize: 0.055,
        bevelSegments: 4,
        curveSegments: 14
      })
    );
    // Align extrusion X->Z, Z->X centered
    cowlGeom.rotateY(-Math.PI / 2);
    cowlGeom.translate(0.53, 0, 0);

    const frontCowlMesh = new THREE.Mesh(cowlGeom, greenPaintMat);
    frontCowlMesh.castShadow = true;
    frontCowlMesh.receiveShadow = true;
    this.chassisGroup.add(frontCowlMesh);
    this._registerDeformable(frontCowlMesh, 'front');

    // Upper yellow fascia trim collar right beneath windscreen
    const upperFrontTrimGeom = this._trackGeom(new THREE.BoxGeometry(1.16, 0.14, 0.30, 6, 2, 2));
    const upperFrontTrim = new THREE.Mesh(upperFrontTrimGeom, yellowPaintMat);
    upperFrontTrim.position.set(0, 1.02, 0.96);
    upperFrontTrim.rotation.x = 0.22;
    upperFrontTrim.castShadow = true;
    this.chassisGroup.add(upperFrontTrim);
    this._registerDeformable(upperFrontTrim, 'front');

    // Steel tubular front crash-guard bumper (signature Delhi auto bullbar)
    const bumperCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.62, 0.39, 0.88),
      new THREE.Vector3(-0.56, 0.39, 1.29),
      new THREE.Vector3(0, 0.40, 1.38),
      new THREE.Vector3(0.56, 0.39, 1.29),
      new THREE.Vector3(0.62, 0.39, 0.88)
    ]);
    const frontBumperGeom = this._trackGeom(new THREE.TubeGeometry(bumperCurve, 28, 0.022, 10, false));
    const frontBumperMesh = new THREE.Mesh(frontBumperGeom, chromeMat);
    frontBumperMesh.castShadow = true;
    this.chassisGroup.add(frontBumperMesh);
    this._registerDeformable(frontBumperMesh, 'front');

    // Front HSRP yellow number plate
    const frontPlateGeom = this._trackGeom(new THREE.BoxGeometry(0.30, 0.075, 0.012));
    const frontPlate = new THREE.Mesh(frontPlateGeom, plateMat);
    frontPlate.position.set(0, 0.51, 1.32);
    frontPlate.rotation.x = -0.14;
    this.chassisGroup.add(frontPlate);

    // -------------------------------------------------------------------------
    // 3. WINDSCREEN FRAME, TINTED GLASS, WIPER & CRACK OVERLAY (for CHUNK 010)
    // -------------------------------------------------------------------------
    const wsGroup = new THREE.Group();
    wsGroup.position.set(0, 1.33, 0.88);
    wsGroup.rotation.x = -0.24; // Authentic raked Bajaj windscreen angle
    this.chassisGroup.add(wsGroup);

    // Yellow steel perimeter surround
    const wsTopGeom = this._trackGeom(new THREE.BoxGeometry(1.18, 0.055, 0.045));
    const wsTop = new THREE.Mesh(wsTopGeom, yellowPaintMat);
    wsTop.position.set(0, 0.28, 0);
    wsGroup.add(wsTop);

    const wsBot = new THREE.Mesh(wsTopGeom, yellowPaintMat);
    wsBot.position.set(0, -0.27, 0);
    wsGroup.add(wsBot);

    const wsSideGeom = this._trackGeom(new THREE.BoxGeometry(0.055, 0.58, 0.045));
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(wsSideGeom, yellowPaintMat);
      pillar.position.set(side * 0.565, 0, 0);
      pillar.castShadow = true;
      wsGroup.add(pillar);
    }

    // Main curved/flat tempered safety windscreen glass
    const wsGlassGeom = this._trackGeom(new THREE.PlaneGeometry(1.08, 0.51, 8, 4));
    this.windscreenGlassMesh = new THREE.Mesh(wsGlassGeom, glassMat);
    wsGroup.add(this.windscreenGlassMesh);

    // Crack overlay plane (hidden until collision cracks glass in CHUNK 010)
    const crackMat = this._trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    this.windscreenCrackMesh = new THREE.Mesh(wsGlassGeom, crackMat);
    this.windscreenCrackMesh.position.z = 0.004;
    wsGroup.add(this.windscreenCrackMesh);

    // Single center windshield wiper blade (animated during Monsoon rain)
    this.wiperPivot.position.set(0, -0.23, 0.03);
    wsGroup.add(this.wiperPivot);
    const wiperArmGeom = this._trackGeom(new THREE.BoxGeometry(0.014, 0.36, 0.014));
    const wiperArm = new THREE.Mesh(wiperArmGeom, frameSteelMat);
    wiperArm.position.set(0, 0.18, 0);
    this.wiperPivot.add(wiperArm);

    // Wing mirrors on chrome stalks
    const mirrorHousingGeom = this._trackGeom(new THREE.BoxGeometry(0.13, 0.085, 0.032));
    const mirrorFaceGeom = this._trackGeom(new THREE.PlaneGeometry(0.115, 0.072));
    const stalkGeom = this._trackGeom(new THREE.CylinderGeometry(0.007, 0.007, 0.16, 8));
    for (const side of [-1, 1]) {
      const stalk = new THREE.Mesh(stalkGeom, chromeMat);
      stalk.position.set(side * 0.62, 1.15, 0.90);
      stalk.rotation.z = side * -0.78;
      this.chassisGroup.add(stalk);

      const mGroup = new THREE.Group();
      mGroup.position.set(side * 0.69, 1.21, 0.89);
      mGroup.rotation.y = side * -0.26;
      const housing = new THREE.Mesh(mirrorHousingGeom, frameSteelMat);
      const face = new THREE.Mesh(mirrorFaceGeom, mirrorGlassMat);
      face.position.z = -0.018;
      face.rotation.y = Math.PI;
      mGroup.add(housing, face);
      this.chassisGroup.add(mGroup);
    }

    // -------------------------------------------------------------------------
    // 4. REAR BODYWORK, SIDE PASSENGER SKIRTS, WHEEL ARCHES & ENGINE COWL
    // -------------------------------------------------------------------------
    const sidePanelGeom = this._trackGeom(new THREE.BoxGeometry(0.055, 0.56, 1.04, 2, 4, 6));
    const leftSidePanel = new THREE.Mesh(sidePanelGeom, sideLiveryMat);
    leftSidePanel.position.set(0.60, 0.56, -0.68);
    leftSidePanel.castShadow = true;
    leftSidePanel.receiveShadow = true;
    this.chassisGroup.add(leftSidePanel);
    this._registerDeformable(leftSidePanel, 'left');

    const rightSidePanel = new THREE.Mesh(sidePanelGeom, sideLiveryMat);
    rightSidePanel.position.set(-0.60, 0.56, -0.68);
    rightSidePanel.castShadow = true;
    rightSidePanel.receiveShadow = true;
    this.chassisGroup.add(rightSidePanel);
    this._registerDeformable(rightSidePanel, 'right');

    // Rear curved engine cowl & luggage bulkhead
    const rearPanelGeom = this._trackGeom(new THREE.BoxGeometry(1.24, 0.68, 0.24, 6, 4, 2));
    const rearPanel = new THREE.Mesh(rearPanelGeom, rearArtMat);
    rearPanel.position.set(0, 0.64, -1.16);
    rearPanel.castShadow = true;
    rearPanel.receiveShadow = true;
    this.chassisGroup.add(rearPanel);
    this._registerDeformable(rearPanel, 'rear');

    // Rear lower steel bumper bar
    const rearBumperGeom = this._trackGeom(new THREE.BoxGeometry(1.28, 0.075, 0.08, 6, 1, 1));
    const rearBumper = new THREE.Mesh(rearBumperGeom, frameSteelMat);
    rearBumper.position.set(0, 0.30, -1.30);
    rearBumper.castShadow = true;
    this.chassisGroup.add(rearBumper);
    this._registerDeformable(rearBumper, 'rear');

    // Rear HSRP yellow number plate
    const rearPlate = new THREE.Mesh(frontPlateGeom, plateMat);
    rearPlate.position.set(0, 0.54, -1.29);
    rearPlate.rotation.y = Math.PI;
    this.chassisGroup.add(rearPlate);

    // Exhaust muffler pipe tucked beneath rear-right engine bay
    const exhaustGeom = this._trackGeom(new THREE.CylinderGeometry(0.022, 0.026, 0.36, 10));
    exhaustGeom.rotateX(Math.PI / 2);
    const exhaust = new THREE.Mesh(exhaustGeom, frameSteelMat);
    exhaust.position.set(-0.34, 0.25, -1.20);
    this.chassisGroup.add(exhaust);

    // -------------------------------------------------------------------------
    // 5. TUBULAR ROOF FRAME & ARCHED BLACK CANVAS CANOPY WITH YELLOW SIDE VALANCE
    // -------------------------------------------------------------------------
    const addTube = (p1, p2, r = 0.016, mat = frameSteelMat) => {
      const curve = new THREE.LineCurve3(p1, p2);
      const g = this._trackGeom(new THREE.TubeGeometry(curve, 4, r, 8, false));
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true;
      this.chassisGroup.add(m);
      return m;
    };

    // Vertical rear & center cabin pillars + passenger boarding grab handles
    for (const side of [-1, 1]) {
      const x = side * 0.57;
      // Front-to-rear roof rail
      addTube(new THREE.Vector3(x, 1.60, 0.80), new THREE.Vector3(x, 1.62, -1.12), 0.017, yellowPaintMat);
      // B-pillar behind driver
      addTube(new THREE.Vector3(x, 0.82, -0.02), new THREE.Vector3(x, 1.61, -0.06), 0.015, frameSteelMat);
      // Rear C-pillar
      addTube(new THREE.Vector3(x, 0.84, -1.16), new THREE.Vector3(x, 1.61, -1.12), 0.016, frameSteelMat);
      // Side entry safety bar (right side barred per Delhi traffic rules; left open for passenger entry)
      if (side === -1) {
        addTube(new THREE.Vector3(x, 0.72, 0.42), new THREE.Vector3(x, 0.72, -0.18), 0.014, chromeMat);
      }
      // Interior passenger overhead grab rail
      addTube(new THREE.Vector3(x * 0.86, 1.54, -0.18), new THREE.Vector3(x * 0.86, 1.54, -0.95), 0.012, chromeMat);
    }

    // Arched canvas roof skin (curved across width + slight rain-shedding crown)
    const canopyGeom = this._trackGeom(new THREE.PlaneGeometry(1.22, 1.98, 12, 12));
    canopyGeom.rotateX(-Math.PI / 2);
    const cPos = canopyGeom.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const vx = cPos.getX(i);
      const vz = cPos.getZ(i);
      const arch = (1 - Math.pow(vx / 0.62, 2)) * 0.095;
      const rearDrop = vz < -0.75 ? -Math.pow((vz + 0.75) / 0.28, 2) * 0.05 : 0;
      cPos.setY(i, arch + rearDrop);
    }
    canopyGeom.computeVertexNormals();
    const canopyMesh = new THREE.Mesh(canopyGeom, canopyCanvasMat);
    canopyMesh.position.set(0, 1.61, -0.16);
    canopyMesh.castShadow = true;
    canopyMesh.receiveShadow = true;
    this.chassisGroup.add(canopyMesh);
    this._registerDeformable(canopyMesh, 'roof');

    // Rear canvas curtain with clear plastic back window
    const backCurtainGeom = this._trackGeom(new THREE.PlaneGeometry(1.16, 0.70, 6, 4));
    const backCurtain = new THREE.Mesh(backCurtainGeom, canopyCanvasMat);
    backCurtain.position.set(0, 1.28, -1.16);
    backCurtain.rotation.x = 0.08;
    this.chassisGroup.add(backCurtain);

    const rearWinGeom = this._trackGeom(new THREE.PlaneGeometry(0.64, 0.28));
    const rearWin = new THREE.Mesh(rearWinGeom, glassMat);
    rearWin.position.set(0, 1.32, -1.17);
    rearWin.rotation.x = 0.08;
    this.chassisGroup.add(rearWin);

    // -------------------------------------------------------------------------
    // 6. COCKPIT DASHBOARD, DIGITAL FARE METER, DRIVER SEAT & PASSENGER BENCH
    // -------------------------------------------------------------------------
    // Interior dashboard shelf
    const dashGeom = this._trackGeom(new THREE.BoxGeometry(1.06, 0.14, 0.34));
    const dash = new THREE.Mesh(dashGeom, frameSteelMat);
    dash.position.set(0, 0.96, 0.74);
    this.chassisGroup.add(dash);

    // Analog Speedometer cluster
    const speedoGeom = this._trackGeom(new THREE.CircleGeometry(0.062, 20));
    const speedoMat = this._trackMat(
      new THREE.MeshBasicMaterial({ map: this._createDashboardGaugeTexture() })
    );
    const speedo = new THREE.Mesh(speedoGeom, speedoMat);
    speedo.position.set(0, 1.03, 0.568);
    speedo.rotation.y = Math.PI;
    speedo.rotation.x = 0.22;
    this.chassisGroup.add(speedo);

    // Glowing Red LED Delhi Fare Meter mounted on right side of dashboard
    const meterBoxGeom = this._trackGeom(new THREE.BoxGeometry(0.18, 0.10, 0.09));
    const meterBox = new THREE.Mesh(meterBoxGeom, frameSteelMat);
    meterBox.position.set(-0.36, 1.09, 0.66);
    meterBox.rotation.y = 0.22;
    this.chassisGroup.add(meterBox);

    const meterScreenGeom = this._trackGeom(new THREE.PlaneGeometry(0.16, 0.08));
    const meterScreenMat = this._trackMat(
      new THREE.MeshBasicMaterial({ map: this._initFareMeterTexture() })
    );
    const meterScreen = new THREE.Mesh(meterScreenGeom, meterScreenMat);
    meterScreen.position.set(0, 0, -0.047);
    meterScreen.rotation.y = Math.PI;
    meterBox.add(meterScreen);

    // Sculpted Driver Seat + Padded Backrest (positioned for 6ft slender driver)
    const dSeatBaseGeom = this._trackGeom(new THREE.BoxGeometry(0.46, 0.10, 0.42));
    const dSeatBase = new THREE.Mesh(dSeatBaseGeom, seatRexineMat);
    dSeatBase.position.set(0, 0.60, 0.09);
    dSeatBase.castShadow = true;
    this.chassisGroup.add(dSeatBase);

    const dSeatBackGeom = this._trackGeom(new THREE.BoxGeometry(0.44, 0.44, 0.09));
    const dSeatBack = new THREE.Mesh(dSeatBackGeom, seatRexineMat);
    dSeatBack.position.set(0, 0.85, -0.10);
    dSeatBack.rotation.x = -0.14;
    dSeatBack.castShadow = true;
    this.chassisGroup.add(dSeatBack);

    // Driver steel seat pedestal & rear passenger partition bar
    const dPedestalGeom = this._trackGeom(new THREE.BoxGeometry(0.38, 0.30, 0.34));
    const dPedestal = new THREE.Mesh(dPedestalGeom, frameSteelMat);
    dPedestal.position.set(0, 0.42, 0.08);
    this.chassisGroup.add(dPedestal);

    // Rear Passenger Bench Cushion + Tall Backrest (seats up to 3 Delhi passengers)
    const pBenchGeom = this._trackGeom(new THREE.BoxGeometry(1.10, 0.13, 0.46));
    const pBench = new THREE.Mesh(pBenchGeom, seatRexineMat);
    pBench.position.set(0, 0.64, -0.68);
    pBench.castShadow = true;
    this.chassisGroup.add(pBench);

    const pBackGeom = this._trackGeom(new THREE.BoxGeometry(1.10, 0.54, 0.11));
    const pBack = new THREE.Mesh(pBackGeom, seatRexineMat);
    pBack.position.set(0, 0.94, -0.92);
    pBack.rotation.x = -0.16;
    pBack.castShadow = true;
    this.chassisGroup.add(pBack);

    // Visible green CNG cylinder tank nestled beneath the passenger bench
    const cngTankGeom = this._trackGeom(new THREE.CylinderGeometry(0.11, 0.11, 0.78, 14));
    cngTankGeom.rotateZ(Math.PI / 2);
    const cngTank = new THREE.Mesh(cngTankGeom, greenPaintMat);
    cngTank.position.set(0, 0.44, -0.68);
    this.chassisGroup.add(cngTank);

    // Floor foot-brake pedal on right side of steering column
    const brakePedalGeom = this._trackGeom(new THREE.BoxGeometry(0.08, 0.02, 0.12));
    const brakePedal = new THREE.Mesh(brakePedalGeom, rubberMat);
    brakePedal.position.set(-0.18, 0.34, 0.58);
    brakePedal.rotation.x = -0.35;
    this.chassisGroup.add(brakePedal);

    // -------------------------------------------------------------------------
    // 7. STEERING HANDLEBAR ASSEMBLY + FRONT FORK + MUDGUARD + 3 WHEELS
    // -------------------------------------------------------------------------
    this.steeringColumnGroup.position.set(0, 0.96, 0.64);
    this.steeringColumnGroup.rotation.x = -0.22; // Natural scooter-style steering column rake
    this.chassisGroup.add(this.steeringColumnGroup);

    const colStemGeom = this._trackGeom(new THREE.CylinderGeometry(0.024, 0.028, 0.66, 12));
    const colStem = new THREE.Mesh(colStemGeom, frameSteelMat);
    colStem.position.set(0, -0.30, 0);
    this.steeringColumnGroup.add(colStem);

    // Curved motorcycle-style handlebar tube
    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.29, 0.05, -0.05),
      new THREE.Vector3(-0.14, 0.07, 0.01),
      new THREE.Vector3(0, 0.06, 0.02),
      new THREE.Vector3(0.14, 0.07, 0.01),
      new THREE.Vector3(0.29, 0.05, -0.05)
    ]);
    const barGeom = this._trackGeom(new THREE.TubeGeometry(barCurve, 20, 0.014, 8, false));
    const barMesh = new THREE.Mesh(barGeom, chromeMat);
    this.steeringColumnGroup.add(barMesh);

    // Left (gear twist) & Right (throttle twist) rubber handlebar grips + IK sockets
    const gripGeom = this._trackGeom(new THREE.CylinderGeometry(0.019, 0.019, 0.115, 10));
    gripGeom.rotateZ(Math.PI / 2);

    const leftGrip = new THREE.Mesh(gripGeom, rubberMat);
    leftGrip.position.set(0.245, 0.054, -0.036);
    leftGrip.rotation.y = 0.24;
    this.steeringColumnGroup.add(leftGrip);

    this.leftGripSocket.position.set(0.245, 0.054, -0.036);
    this.steeringColumnGroup.add(this.leftGripSocket);

    const rightGrip = new THREE.Mesh(gripGeom, rubberMat);
    rightGrip.position.set(-0.245, 0.054, -0.036);
    rightGrip.rotation.y = -0.24;
    this.steeringColumnGroup.add(rightGrip);

    this.rightGripSocket.position.set(-0.245, 0.054, -0.036);
    this.steeringColumnGroup.add(this.rightGripSocket);

    // Front wheel fork & curved mudguard fender
    this.frontForkGroup.position.set(0, 0.215, 1.02);
    this.chassisGroup.add(this.frontForkGroup);

    const fenderGeom = this._trackGeom(
      new THREE.CylinderGeometry(0.255, 0.255, 0.16, 16, 1, true, -Math.PI * 0.45, Math.PI * 0.85)
    );
    fenderGeom.rotateZ(Math.PI / 2);
    const fender = new THREE.Mesh(fenderGeom, greenPaintMat);
    fender.position.set(0, 0.03, 0);
    fender.castShadow = true;
    this.frontForkGroup.add(fender);

    // Build all 3 Wheels (0: Front Center, 1: Rear Left, 2: Rear Right)
    const wheelRadius = CONFIG.AUTO_SPEC.wheelRadiusMeters;
    const wheelOffsets = [
      new THREE.Vector3(0, wheelRadius, 1.02),
      new THREE.Vector3(CONFIG.AUTO_SPEC.rearTrackMeters * 0.5, wheelRadius, -0.98),
      new THREE.Vector3(-CONFIG.AUTO_SPEC.rearTrackMeters * 0.5, wheelRadius, -0.98)
    ];

    for (let i = 0; i < 3; i++) {
      const built = this._createWheelAssembly(tireMat, rimMat, frameSteelMat, wheelRadius);
      built.wheelGroup.position.copy(wheelOffsets[i]);
      this.root.add(built.wheelGroup);
      this.wheelGroups.push(built.wheelGroup);
      this.wheelSpinMeshes.push(built.spinGroup);
    }

    // -------------------------------------------------------------------------
    // 8. HEADLIGHTS, INDICATORS, BRAKE LIGHTS & SEATING SOCKETS
    // -------------------------------------------------------------------------
    this._setupStandardSocketsAndLights();
  }

  _setupStandardSocketsAndLights() {
    // Driver seat socket aligned so 6ft driver feet sit on floor & hands reach grips naturally
    this.driverSeatSocket.position.set(0, 0.16, 0.08);
    this.chassisGroup.add(this.driverSeatSocket);

    // 3 Rear Passenger Seat Sockets (Left, Center, Right)
    const seatXs = [0.34, 0.0, -0.34];
    this.passengerSeatSockets = seatXs.map((sx, idx) => {
      const sock = new THREE.Object3D();
      sock.name = `PassengerSeat_${idx}`;
      sock.position.set(sx, 0.20, -0.66);
      this.chassisGroup.add(sock);
      return sock;
    });

    // Twin round front halogen headlights (modern BS6 Bajaj RE)
    this.headlightLensMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff7e2,
        emissive: 0xffe4a8,
        emissiveIntensity: 0.35,
        roughness: 0.15,
        metalness: 0.1
      })
    );
    const hlGeom = this._trackGeom(new THREE.CylinderGeometry(0.072, 0.076, 0.04, 18));
    hlGeom.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(hlGeom, this.headlightLensMat);
      hl.position.set(side * 0.34, 0.69, 1.29);
      this.chassisGroup.add(hl);
    }

    // Real Spotlight beam for Delhi night & monsoon driving
    this.headlightSpot = new THREE.SpotLight(0xffe8ba, 0, 52, Math.PI * 0.34, 0.45, 1.4);
    this.headlightSpot.position.set(0, 0.72, 1.32);
    this.headlightSpot.target.position.set(0, 0.15, 16.0);
    this.chassisGroup.add(this.headlightSpot);
    this.chassisGroup.add(this.headlightSpot.target);

    // Amber Turn Indicators (Front & Rear)
    this.leftIndicatorMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd98314,
        emissive: 0xff8c00,
        emissiveIntensity: 0.08,
        roughness: 0.3
      })
    );
    this.rightIndicatorMat = this.leftIndicatorMat.clone();
    this._trackMat(this.rightIndicatorMat);

    const indGeom = this._trackGeom(new THREE.BoxGeometry(0.09, 0.048, 0.03));
    const frontIndL = new THREE.Mesh(indGeom, this.leftIndicatorMat);
    frontIndL.position.set(0.49, 0.80, 1.23);
    this.chassisGroup.add(frontIndL);

    const frontIndR = new THREE.Mesh(indGeom, this.rightIndicatorMat);
    frontIndR.position.set(-0.49, 0.80, 1.23);
    this.chassisGroup.add(frontIndR);

    // Rear Red Tail & Brake Lights
    this.brakeLightMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x991818,
        emissive: 0xff1e1e,
        emissiveIntensity: 0.25,
        roughness: 0.25
      })
    );
    const tailGeom = this._trackGeom(new THREE.BoxGeometry(0.14, 0.065, 0.032));
    for (const side of [-1, 1]) {
      const tail = new THREE.Mesh(tailGeom, this.brakeLightMat);
      tail.position.set(side * 0.45, 0.55, -1.29);
      this.chassisGroup.add(tail);

      const rearInd = new THREE.Mesh(
        indGeom,
        side > 0 ? this.leftIndicatorMat : this.rightIndicatorMat
      );
      rearInd.position.set(side * 0.56, 0.55, -1.29);
      this.chassisGroup.add(rearInd);
    }

    // Subtle warm interior passenger cabin LED dome light for night trips
    this.cabinDomeLight = new THREE.PointLight(0xffdca8, 0, 2.8, 1.8);
    this.cabinDomeLight.position.set(0, 1.48, -0.35);
    this.chassisGroup.add(this.cabinDomeLight);
  }

  /**
   * Synchronizes visual wheel spin, suspension drop, steering handlebar angle,
   * brake lights, night headlights, and monsoon wiper sweep.
   */
  updateVisuals({
    steerAngleRad = 0,
    wheelSpinDelta = 0,
    wheelOffsetsY = [0.215, 0.215, 0.215],
    isBraking = false,
    headlightsOn = false,
    wipersActive = false,
    dt = 0.016,
    clockSec = 0
  }) {
    // Rotate handlebar & front fork smoothly
    this.steeringColumnGroup.rotation.y = steerAngleRad;
    this.frontForkGroup.rotation.y = steerAngleRad;

    if (this.wheelGroups[0]) {
      this.wheelGroups[0].rotation.y = steerAngleRad;
    }

    for (let i = 0; i < this.wheelGroups.length; i++) {
      this.wheelGroups[i].position.y = wheelOffsetsY[i];
      if (this.wheelSpinMeshes[i]) {
        this.wheelSpinMeshes[i].rotation.x += wheelSpinDelta;
      }
    }

    // Brake light brightness
    if (this.brakeLightMat) {
      this.brakeLightMat.emissiveIntensity = isBraking ? 2.4 : headlightsOn ? 0.55 : 0.12;
    }

    // Headlight & interior cabin light at dusk/night/rain
    if (this.headlightSpot && this.headlightLensMat) {
      this.headlightSpot.intensity = headlightsOn ? 32.0 : 0.0;
      this.headlightLensMat.emissiveIntensity = headlightsOn ? 2.8 : 0.22;
    }
    if (this.cabinDomeLight) {
      this.cabinDomeLight.intensity = headlightsOn ? 1.4 : 0.0;
    }

    // Monsoon windscreen wiper sweep
    if (wipersActive) {
      this.wiperPivot.rotation.z = Math.sin(clockSec * 5.2) * 0.95;
    } else {
      this.wiperPivot.rotation.z = THREE.MathUtils.lerp(this.wiperPivot.rotation.z, -0.82, Math.min(1, dt * 6));
    }
  }

  dispose() {
    for (const g of this._geometries) g.dispose();
    for (const m of this._materials) m.dispose();
    for (const t of this._textures) t.dispose();
  }
}
