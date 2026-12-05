import * as THREE from 'three';

/**
 * Anatomically Proportioned Sculpted Indian NPC Character Builder.
 *
 * Dual-Tier Support:
 *  1. External Rigged GLB Override: If a legally licensed Sketchfab/BlenderKit/Mixamo
 *     GLB is placed at the path registered in `AssetManifest.js` for that NPC category,
 *     scales it cleanly to the individual's target height and auto-maps its skeleton.
 *  2. Zero-Primitive Sculpted Anatomical Human Builder:
 *     Constructs realistic Indian humans using lofted anatomical cross-sections for
 *     pelvis, torso, bust/shoulders, tapered arms, forearms, hands, thighs, calves,
 *     feet, sculpted craniofacial heads (nose bridge, jaw, brows, ears), unique
 *     individual face textures (varied eyes, eyebrows, facial hair, bindi, age lines,
 *     glasses), authentic Indian garments (draped saree + diagonal pallu, kurta/kameez
 *     tunic skirt, collared shirts, Delhi Traffic Police uniform & peaked cap, hi-vis
 *     vests, Sikh dastar turban, braids/buns), and role accessories (delivery box pack,
 *     school bag, handbags, walking cane, safety hard hat, neck gamcha).
 *
 * Shared base geometries are cached across instances to keep GPU memory tight on
 * Android mobile devices while preserving distinct visual identity per NPC.
 */
export class IndianNPCBuilder {
  constructor(assetManager) {
    this.assetManager = assetManager;

    // Reusable base anatomical geometries (normalized to 1.72m reference rig, scaled per NPC)
    this._sharedGeoms = this._initSharedAnatomicalGeometries();
    this._faceTextureCache = new Map();
    this._materialPool = new Map();
  }

  _createLoft(rings, radialSegs = 14) {
    const positions = [];
    const uvs = [];
    const indices = [];
    const stride = radialSegs + 1;

    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const v = r / Math.max(1, rings.length - 1);
      const ox = ring.ox || 0;
      const oz = ring.oz || 0;
      for (let s = 0; s <= radialSegs; s++) {
        const u = s / radialSegs;
        const th = u * Math.PI * 2;
        positions.push(ox + Math.sin(th) * ring.rx, ring.y, oz + Math.cos(th) * ring.rz);
        uvs.push(u, v);
      }
    }

    for (let r = 0; r < rings.length - 1; r++) {
      for (let s = 0; s < radialSegs; s++) {
        const a = r * stride + s;
        const b = (r + 1) * stride + s;
        const c = (r + 1) * stride + (s + 1);
        const d = r * stride + (s + 1);
        indices.push(a, d, b, b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  _createSculptedNPCHeadGeometry() {
    const segU = 34;
    const segV = 26;
    const positions = [];
    const uvs = [];
    const indices = [];
    const gauss = (a, b, sx, sy) => Math.exp(-((a * a) / (2 * sx * sx) + (b * b) / (2 * sy * sy)));

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const phi = (1 - v) * Math.PI;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const theta = (u - 0.5) * Math.PI * 2;
        const sinP = Math.sin(phi);
        const cosP = Math.cos(phi);
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        let rx = 0.078;
        const ry = 0.108;
        let rz = 0.095;
        if (v < 0.45) {
          const lt = (0.45 - v) / 0.45;
          rx *= 1 - lt * 0.24;
          rz *= 1 - lt * 0.12;
        }

        let x = rx * sinP * sinT;
        let y = ry * cosP + 0.092;
        let z = rz * sinP * cosT;

        const front = THREE.MathUtils.smoothstep(cosT, -0.1, 0.35);
        if (front > 0.001) {
          const du = u - 0.5;
          const brow = gauss(du, v - 0.60, 0.09, 0.03) * 0.006;
          const orbits =
            (gauss(du - 0.055, v - 0.555, 0.028, 0.026) +
              gauss(du + 0.055, v - 0.555, 0.028, 0.026)) *
            0.011;
          const nose =
            gauss(du, v - 0.49, 0.015, 0.048) * 0.018 +
            gauss(du, v - 0.45, 0.018, 0.022) * 0.018;
          const lips =
            gauss(du, v - 0.388, 0.036, 0.018) * 0.008 -
            gauss(du, v - 0.384, 0.036, 0.006) * 0.004;
          const chin = gauss(du, v - 0.305, 0.03, 0.028) * 0.010;
          z += (brow - orbits + nose + lips + chin) * front;
        }

        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }

    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = (iv + 1) * stride + iu;
        const c = (iv + 1) * stride + (iu + 1);
        const d = iv * stride + (iu + 1);
        indices.push(a, d, b, b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  _initSharedAnatomicalGeometries() {
    return {
      head: this._createSculptedNPCHeadGeometry(),
      neck: this._createLoft(
        [
          { y: -0.01, rx: 0.056, rz: 0.056 },
          { y: 0.09, rx: 0.049, rz: 0.051 }
        ],
        12
      ),
      pelvis: this._createLoft(
        [
          { y: -0.09, rx: 0.148, rz: 0.102 },
          { y: 0.01, rx: 0.155, rz: 0.106 },
          { y: 0.11, rx: 0.142, rz: 0.098 }
        ],
        14
      ),
      maleTorso: this._createLoft(
        [
          { y: -0.02, rx: 0.142, rz: 0.098 },
          { y: 0.16, rx: 0.162, rz: 0.108, oz: 0.005 },
          { y: 0.34, rx: 0.194, rz: 0.112, oz: 0.004 },
          { y: 0.43, rx: 0.184, rz: 0.092 },
          { y: 0.46, rx: 0.082, rz: 0.068 }
        ],
        16
      ),
      femaleTorso: this._createLoft(
        [
          { y: -0.02, rx: 0.148, rz: 0.102 },
          { y: 0.13, rx: 0.128, rz: 0.092 },
          { y: 0.28, rx: 0.158, rz: 0.116, oz: 0.016 },
          { y: 0.39, rx: 0.166, rz: 0.092 },
          { y: 0.44, rx: 0.072, rz: 0.062 }
        ],
        16
      ),
      kurtaSkirt: this._createLoft(
        [
          { y: -0.34, rx: 0.185, rz: 0.142 },
          { y: -0.15, rx: 0.168, rz: 0.122 },
          { y: 0.04, rx: 0.152, rz: 0.108 }
        ],
        16
      ),
      sareeLowerDrape: this._createLoft(
        [
          { y: -0.84, rx: 0.195, rz: 0.165 },
          { y: -0.52, rx: 0.182, rz: 0.145 },
          { y: -0.22, rx: 0.172, rz: 0.128 },
          { y: 0.04, rx: 0.152, rz: 0.108 }
        ],
        16
      ),
      upperArm: this._createLoft(
        [
          { y: 0.02, rx: 0.052, rz: 0.052 },
          { y: -0.14, rx: 0.044, rz: 0.045 },
          { y: -0.28, rx: 0.037, rz: 0.038 }
        ],
        10
      ),
      forearm: this._createLoft(
        [
          { y: 0.01, rx: 0.036, rz: 0.037 },
          { y: -0.13, rx: 0.031, rz: 0.029 },
          { y: -0.25, rx: 0.024, rz: 0.021 }
        ],
        10
      ),
      hand: this._createLoft(
        [
          { y: 0.0, rx: 0.025, rz: 0.015 },
          { y: -0.07, rx: 0.030, rz: 0.014 },
          { y: -0.13, rx: 0.020, rz: 0.010 }
        ],
        8
      ),
      thigh: this._createLoft(
        [
          { y: 0.02, rx: 0.078, rz: 0.082 },
          { y: -0.21, rx: 0.064, rz: 0.068 },
          { y: -0.41, rx: 0.053, rz: 0.055 }
        ],
        12
      ),
      shin: this._createLoft(
        [
          { y: 0.01, rx: 0.052, rz: 0.054 },
          { y: -0.14, rx: 0.054, rz: 0.058, oz: -0.005 },
          { y: -0.39, rx: 0.041, rz: 0.043 }
        ],
        12
      ),
      shoe: this._createLoft(
        [
          { y: 0.01, rx: 0.040, rz: 0.052, oz: -0.01 },
          { y: -0.05, rx: 0.048, rz: 0.125, oz: 0.055 }
        ],
        10
      ),
      hairCap: this._createLoft(
        [
          { y: 0.075, rx: 0.076, rz: 0.095, oz: -0.012 },
          { y: 0.135, rx: 0.084, rz: 0.104, oz: -0.006 },
          { y: 0.192, rx: 0.072, rz: 0.088, oz: 0.0 },
          { y: 0.212, rx: 0.036, rz: 0.046, oz: 0.0 }
        ],
        14
      ),
      hairBun: new THREE.SphereGeometry(0.054, 12, 10),
      hairBraid: this._createLoft(
        [
          { y: 0.0, rx: 0.028, rz: 0.024 },
          { y: -0.14, rx: 0.024, rz: 0.020, oz: -0.02 },
          { y: -0.29, rx: 0.013, rz: 0.012, oz: -0.03 }
        ],
        8
      ),
      turban: this._createLoft(
        [
          { y: 0.12, rx: 0.092, rz: 0.112, oz: -0.004 },
          { y: 0.175, rx: 0.098, rz: 0.118, oz: 0.004 },
          { y: 0.232, rx: 0.082, rz: 0.096, oz: 0.006 },
          { y: 0.258, rx: 0.042, rz: 0.052, oz: 0.0 }
        ],
        14
      ),
      policeCapCrown: new THREE.CylinderGeometry(0.098, 0.084, 0.062, 14),
      policeCapVisor: new THREE.BoxGeometry(0.135, 0.012, 0.075),
      helmet: new THREE.SphereGeometry(0.116, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65),
      deliveryBox: new THREE.BoxGeometry(0.36, 0.42, 0.30),
      schoolBag: new THREE.BoxGeometry(0.24, 0.30, 0.13),
      handbag: new THREE.BoxGeometry(0.08, 0.22, 0.28),
      cane: new THREE.CylinderGeometry(0.011, 0.010, 0.88, 8),
      glassesFrame: new THREE.TorusGeometry(0.018, 0.0028, 6, 12),
      ear: new THREE.SphereGeometry(0.016, 8, 6)
    };
  }

  _getMat(key, factory) {
    if (!this._materialPool.has(key)) {
      this._materialPool.set(key, factory());
    }
    return this._materialPool.get(key);
  }

  /**
   * Generates a unique individual Indian facial texture (cached by visual signature
   * across ~24-36 distinct faces so NPCs look authentically diverse without burning VRAM).
   */
  _getIndividualFaceTexture(profile) {
    const faceBucket = profile.seed % 28;
    const key = `${profile.skinHex}_${profile.gender}_${profile.ageGroup}_${profile.facialHair}_${profile.hasBindi}_${faceBucket}`;
    if (this._faceTextureCache.has(key)) {
      return this._faceTextureCache.get(key);
    }

    const W = 256;
    const H = 128;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    ctx.fillStyle = profile.skinHex;
    ctx.fillRect(0, 0, W, H);

    // Hair scalp & back nape shading
    ctx.fillStyle = profile.hairColorHex;
    ctx.fillRect(0, 0, W, H * 0.26);
    ctx.fillRect(0, H * 0.24, W * 0.22, H * 0.40);
    ctx.fillRect(W * 0.78, H * 0.24, W * 0.22, H * 0.40);

    // Subtle cheek & orbital depth
    ctx.fillStyle = 'rgba(55, 34, 22, 0.18)';
    ctx.beginPath();
    ctx.ellipse(W * 0.445, H * 0.45, 10, 6, 0, 0, Math.PI * 2);
    ctx.ellipse(W * 0.555, H * 0.45, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyebrows (varied thickness & slight arch)
    ctx.strokeStyle = profile.hairColorHex;
    ctx.lineWidth = profile.gender === 'female' ? 2.1 : 2.9;
    ctx.beginPath();
    ctx.moveTo(W * 0.415, H * 0.39);
    ctx.quadraticCurveTo(W * 0.445, H * 0.37, W * 0.475, H * 0.395);
    ctx.moveTo(W * 0.525, H * 0.395);
    ctx.quadraticCurveTo(W * 0.555, H * 0.37, W * 0.585, H * 0.39);
    ctx.stroke();

    // Eyes (sclera + dark brown iris + pupil)
    for (const ex of [W * 0.445, W * 0.555]) {
      ctx.fillStyle = '#e5ded6';
      ctx.beginPath();
      ctx.ellipse(ex, H * 0.445, 7.2, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#24140c';
      ctx.beginPath();
      ctx.arc(ex, H * 0.445, 3.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(24, 16, 12, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ex - 7.5, H * 0.445);
      ctx.quadraticCurveTo(ex, H * 0.412, ex + 7.5, H * 0.445);
      ctx.stroke();
    }

    // Traditional Indian forehead bindi (women)
    if (profile.hasBindi) {
      ctx.fillStyle = faceBucket % 2 === 0 ? '#a81c24' : '#6e1620';
      ctx.beginPath();
      ctx.arc(W * 0.50, H * 0.375, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Elderly age lines (forehead creases & nasolabial folds)
    if (profile.ageGroup === 'elderly') {
      ctx.strokeStyle = 'rgba(54, 34, 24, 0.34)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(W * 0.43, H * 0.33);
      ctx.lineTo(W * 0.57, H * 0.33);
      ctx.moveTo(W * 0.455, H * 0.54);
      ctx.quadraticCurveTo(W * 0.44, H * 0.61, W * 0.46, H * 0.65);
      ctx.moveTo(W * 0.545, H * 0.54);
      ctx.quadraticCurveTo(W * 0.56, H * 0.61, W * 0.54, H * 0.65);
      ctx.stroke();
    }

    // Nostril shading
    ctx.fillStyle = 'rgba(42, 24, 16, 0.48)';
    ctx.beginPath();
    ctx.arc(W * 0.486, H * 0.54, 2.1, 0, Math.PI * 2);
    ctx.arc(W * 0.514, H * 0.54, 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Lips
    ctx.fillStyle = profile.gender === 'female' ? '#8c4b4e' : '#734f46';
    ctx.beginPath();
    ctx.ellipse(W * 0.50, H * 0.615, 9.5, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 20, 16, 0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W * 0.462, H * 0.615);
    ctx.lineTo(W * 0.538, H * 0.615);
    ctx.stroke();

    // Indian Male Facial Hair Variations
    if (profile.facialHair === 'MOUSTACHE' || profile.facialHair === 'FULL_BEARD') {
      ctx.strokeStyle = profile.hairColorHex;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(W * 0.455, H * 0.592);
      ctx.quadraticCurveTo(W * 0.50, H * 0.568, W * 0.545, H * 0.592);
      ctx.stroke();
    }
    if (profile.facialHair === 'FULL_BEARD') {
      ctx.fillStyle = profile.hairColorHex;
      ctx.globalAlpha = 0.86;
      ctx.beginPath();
      ctx.moveTo(W * 0.36, H * 0.55);
      ctx.quadraticCurveTo(W * 0.50, H * 0.78, W * 0.64, H * 0.55);
      ctx.lineTo(W * 0.62, H * 0.74);
      ctx.quadraticCurveTo(W * 0.50, H * 0.84, W * 0.38, H * 0.74);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1.0;
    } else if (profile.facialHair === 'STUBBLE') {
      ctx.fillStyle = 'rgba(26, 22, 20, 0.28)';
      ctx.beginPath();
      ctx.ellipse(W * 0.50, H * 0.68, 28, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    this._faceTextureCache.set(key, tex);
    return tex;
  }

  /**
   * Builds a complete, rigged Indian NPC matching the provided unique profile.
   */
  build(profile) {
    // 1. Check for legally licensed external GLB asset override first
    const extGltf = this.assetManager?.getModel(profile.categoryMeta.externalGLBKey);
    if (extGltf) {
      return this._adaptExternalGLB(extGltf, profile);
    }
    return this._buildSculptedIndianNPC(profile);
  }

  _adaptExternalGLB(gltf, profile) {
    const root = new THREE.Group();
    root.name = profile.id;
    const clone = gltf.scene.clone(true);

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.1) {
      clone.scale.setScalar(profile.height / size.y);
    }

    const bones = {};
    const matchers = {
      hips: /hips|pelvis/i,
      spine: /spine($|1)/i,
      chest: /spine2|chest/i,
      neck: /neck/i,
      head: /head/i,
      leftUpperArm: /leftarm|upperarm_l/i,
      leftForearm: /leftforearm|lowerarm_l/i,
      rightUpperArm: /rightarm|upperarm_r/i,
      rightForearm: /rightforearm|lowerarm_r/i,
      leftThigh: /leftupleg|thigh_l/i,
      leftShin: /leftleg|calf_l/i,
      rightThigh: /rightupleg|thigh_r/i,
      rightShin: /rightleg|calf_r/i
    };

    clone.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
      if (obj.isBone) {
        for (const [k, rx] of Object.entries(matchers)) {
          if (!bones[k] && rx.test(obj.name)) bones[k] = obj;
        }
      }
    });

    root.add(clone);
    return { root, profile, bones, isExternalGLB: true, dispose: () => {} };
  }

  _buildSculptedIndianNPC(profile) {
    const root = new THREE.Group();
    root.name = profile.id;

    // Height & body build proportions applied cleanly to the rig
    const heightScale = profile.height / 1.72;
    const widthScale = profile.buildScale * (profile.gender === 'female' ? 0.92 : 1.0);
    root.scale.set(heightScale * widthScale, heightScale, heightScale * widthScale);

    const g = this._sharedGeoms;
    const c = profile.colors;
    const isSaree = profile.attire === 'SAREE' || profile.attire === 'ELDERLY_SAREE';
    const isKurtaOrKameez = [
      'KURTA_PAJAMA',
      'ELDERLY_KURTA',
      'VENDOR_KURTA',
      'SALWAR_KAMEEZ',
      'MODERN_KURTI'
    ].includes(profile.attire);

    // Materials (pooled by color/type to minimize shader compilations)
    const skinMat = this._getMat(`skin_${profile.skinHex}`, () =>
      new THREE.MeshStandardMaterial({ color: profile.skinHex, roughness: 0.68, metalness: 0.02 })
    );
    const faceTex = this._getIndividualFaceTexture(profile);
    const faceMat = this._getMat(`face_${faceTex.uuid}`, () =>
      new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.66, metalness: 0.02 })
    );
    const hairMat = this._getMat(`hair_${profile.hairColorHex}`, () =>
      new THREE.MeshStandardMaterial({ color: profile.hairColorHex, roughness: 0.80, metalness: 0.05 })
    );

    const topHex = isSaree ? c.blouse : c.top;
    const bottomHex = isSaree ? c.primary : c.bottom;

    const topMat = this._getMat(`cloth_${topHex}`, () =>
      new THREE.MeshStandardMaterial({ color: topHex, roughness: 0.86, metalness: 0.03 })
    );
    const bottomMat = this._getMat(`cloth_${bottomHex}`, () =>
      new THREE.MeshStandardMaterial({ color: bottomHex, roughness: 0.88, metalness: 0.03 })
    );
    const accentHex = c.border || c.dupatta || c.vest || c.pack || '#3b424a';
    const accentMat = this._getMat(`cloth_${accentHex}`, () =>
      new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.72, metalness: 0.06 })
    );
    const shoeMat = this._getMat('npc_shoe_dark', () =>
      new THREE.MeshStandardMaterial({ color: 0x242629, roughness: 0.78 })
    );
    const darkMetalMat = this._getMat('npc_dark_metal', () =>
      new THREE.MeshStandardMaterial({ color: 0x202428, roughness: 0.42, metalness: 0.7 })
    );

    // =========================================================================
    // SKELETAL HIERARCHY (Reference standing ground at Y = 0.0)
    // =========================================================================
    const hips = new THREE.Bone();
    hips.position.set(0, 0.90, 0);
    root.add(hips);

    const spine = new THREE.Bone();
    spine.position.set(0, 0.10, 0);
    hips.add(spine);

    const chest = new THREE.Bone();
    chest.position.set(0, 0.22, 0);
    spine.add(chest);

    const neck = new THREE.Bone();
    neck.position.set(0, 0.23, 0.005);
    chest.add(neck);

    const head = new THREE.Bone();
    head.position.set(0, 0.085, 0.004);
    neck.add(head);

    // Pelvis + Skirt/Kurta/Saree drape
    const pelvisMesh = new THREE.Mesh(g.pelvis, bottomMat);
    pelvisMesh.castShadow = true;
    hips.add(pelvisMesh);

    if (isSaree) {
      const sareeDrape = new THREE.Mesh(g.sareeLowerDrape, bottomMat);
      sareeDrape.castShadow = true;
      hips.add(sareeDrape);
    } else if (isKurtaOrKameez) {
      const kurtaHem = new THREE.Mesh(g.kurtaSkirt, topMat);
      kurtaHem.castShadow = true;
      hips.add(kurtaHem);
    }

    // Torso (anatomically differentiated male vs female)
    const torsoGeom = profile.gender === 'female' ? g.femaleTorso : g.maleTorso;
    const torsoMesh = new THREE.Mesh(torsoGeom, topMat);
    torsoMesh.castShadow = true;
    spine.add(torsoMesh);

    // Saree diagonal draped pallu / Salwar dupatta sash across chest & left shoulder
    if (isSaree || profile.attire === 'SALWAR_KAMEEZ') {
      const palluGeom = new THREE.BoxGeometry(0.11, 0.44, 0.24);
      const pallu = new THREE.Mesh(palluGeom, isSaree ? bottomMat : accentMat);
      pallu.position.set(0.03, 0.25, 0.005);
      pallu.rotation.z = 0.42;
      spine.add(pallu);
      // Decorative zari hem border on saree pallu
      if (isSaree) {
        const border = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.45, 0.246), accentMat);
        border.position.set(0.06, 0.25, 0.005);
        border.rotation.z = 0.42;
        spine.add(border);
      }
    }

    // Reflective Traffic Police / PWD Worker Hi-Vis Vest
    if (profile.attire === 'DELHI_TRAFFIC_POLICE' || profile.attire === 'WORKER_HIVIS') {
      const vestMesh = new THREE.Mesh(torsoGeom, accentMat);
      vestMesh.scale.set(1.045, 0.86, 1.045);
      vestMesh.position.y = 0.03;
      spine.add(vestMesh);
    }

    // Neck gamcha towel (classic Delhi auto driver / vendor / roadside worker detail)
    if (profile.accessory === 'neck_gamcha') {
      const gamchaMat = this._getMat('gamcha_red', () =>
        new THREE.MeshStandardMaterial({ color: 0xa6322b, roughness: 0.92 })
      );
      const gamcha = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.024, 8, 16), gamchaMat);
      gamcha.rotation.x = Math.PI / 2 + 0.12;
      gamcha.position.set(0, 0.21, 0.01);
      chest.add(gamcha);
    }

    // Neck & Sculpted Head
    const neckMesh = new THREE.Mesh(g.neck, skinMat);
    neck.add(neckMesh);

    const headMesh = new THREE.Mesh(g.head, faceMat);
    headMesh.castShadow = true;
    head.add(headMesh);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(g.ear, skinMat);
      ear.scale.set(0.55, 1.35, 0.85);
      ear.position.set(side * 0.076, 0.095, -0.006);
      head.add(ear);
    }

    // Hairstyle / Headwear (Turbans, Buns, Braids, Police Peaked Cap, Helmet, Hard Hat)
    if (profile.accessory === 'police_peaked_cap') {
      const cap = new THREE.Mesh(g.policeCapCrown, topMat);
      cap.position.set(0, 0.195, 0.0);
      const visor = new THREE.Mesh(g.policeCapVisor, darkMetalMat);
      visor.position.set(0, 0.166, 0.088);
      visor.rotation.x = 0.18;
      head.add(cap, visor);
    } else if (profile.accessory === 'rider_helmet') {
      const helmetMat = this._getMat('rider_helmet_mat', () =>
        new THREE.MeshPhysicalMaterial({ color: 0x1d2228, roughness: 0.22, clearcoat: 0.8 })
      );
      const helmet = new THREE.Mesh(g.helmet, helmetMat);
      helmet.position.set(0, 0.115, 0.0);
      head.add(helmet);
    } else if (profile.accessory === 'hard_hat') {
      const hatMat = this._getMat('worker_hardhat_yellow', () =>
        new THREE.MeshStandardMaterial({ color: 0xe3b422, roughness: 0.35 })
      );
      const hat = new THREE.Mesh(g.helmet, hatMat);
      hat.scale.set(1.02, 0.88, 1.05);
      hat.position.set(0, 0.135, 0.0);
      head.add(hat);
    } else if (profile.hairStyle === 'SIKH_TURBAN') {
      const turbanMat = this._getMat(`turban_${profile.turbanHex}`, () =>
        new THREE.MeshStandardMaterial({ color: profile.turbanHex, roughness: 0.86 })
      );
      const turban = new THREE.Mesh(g.turban, turbanMat);
      head.add(turban);
    } else {
      const hairCap = new THREE.Mesh(g.hairCap, hairMat);
      hairCap.castShadow = true;
      head.add(hairCap);
      if (profile.hairStyle === 'LOW_BUN') {
        const bun = new THREE.Mesh(g.hairBun, hairMat);
        bun.position.set(0, 0.085, -0.105);
        head.add(bun);
      } else if (profile.hairStyle === 'LONG_BRAID') {
        const braid = new THREE.Mesh(g.hairBraid, hairMat);
        braid.position.set(0, 0.075, -0.095);
        head.add(braid);
      }
    }

    // Eyeglasses if worn
    if (profile.hasGlasses) {
      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(g.glassesFrame, darkMetalMat);
        rim.position.set(side * 0.030, 0.106, 0.092);
        head.add(rim);
      }
    }

    // Backpacks (Delivery thermal box or School backpack)
    if (profile.accessory === 'delivery_backpack') {
      const box = new THREE.Mesh(g.deliveryBox, accentMat);
      box.position.set(0, 0.06, -0.24);
      box.castShadow = true;
      chest.add(box);
    } else if (profile.accessory === 'school_backpack') {
      const bag = new THREE.Mesh(g.schoolBag, accentMat);
      bag.position.set(0, 0.05, -0.16);
      bag.castShadow = true;
      chest.add(bag);
    }

    // Arms (Left & Right)
    const buildArm = (sideSign) => {
      const upperArm = new THREE.Bone();
      upperArm.position.set(sideSign * (profile.gender === 'female' ? 0.175 : 0.205), 0.18, 0);
      chest.add(upperArm);

      const sleeveMat = profile.attire === 'SAREE' ? skinMat : topMat;
      const upperMesh = new THREE.Mesh(g.upperArm, sleeveMat);
      upperMesh.castShadow = true;
      upperArm.add(upperMesh);

      const forearm = new THREE.Bone();
      forearm.position.set(0, -0.28, 0);
      upperArm.add(forearm);

      const isLongSleeve = ['OFFICE_FORMAL', 'KURTA_PAJAMA', 'ELDERLY_KURTA', 'DELHI_TRAFFIC_POLICE'].includes(
        profile.attire
      );
      const forearmMesh = new THREE.Mesh(g.forearm, isLongSleeve ? topMat : skinMat);
      forearmMesh.castShadow = true;
      forearm.add(forearmMesh);

      const hand = new THREE.Bone();
      hand.position.set(0, -0.25, 0);
      forearm.add(hand);

      const handMesh = new THREE.Mesh(g.hand, skinMat);
      hand.add(handMesh);

      // Hand-carried accessories (Handbag, Office bag, Walking cane)
      if (sideSign === -1 && (profile.accessory === 'handbag' || profile.accessory === 'office_bag' || profile.accessory === 'shopping_bag')) {
        const bag = new THREE.Mesh(g.handbag, darkMetalMat);
        bag.position.set(-0.04, -0.18, 0.02);
        hand.add(bag);
      } else if (sideSign === -1 && profile.accessory === 'walking_cane') {
        const caneMat = this._getMat('cane_wood', () =>
          new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.78 })
        );
        const cane = new THREE.Mesh(g.cane, caneMat);
        cane.position.set(0, -0.44, 0.06);
        hand.add(cane);
      }

      return { upperArm, forearm, hand };
    };

    const leftArm = buildArm(1);
    const rightArm = buildArm(-1);

    // Legs (Left & Right)
    const buildLeg = (sideSign) => {
      const thigh = new THREE.Bone();
      thigh.position.set(sideSign * 0.088, -0.05, 0);
      hips.add(thigh);

      if (!isSaree) {
        const thighMesh = new THREE.Mesh(g.thigh, bottomMat);
        thighMesh.castShadow = true;
        thigh.add(thighMesh);
      }

      const shin = new THREE.Bone();
      shin.position.set(0, -0.41, 0);
      thigh.add(shin);

      if (!isSaree) {
        const shinMesh = new THREE.Mesh(g.shin, bottomMat);
        shinMesh.castShadow = true;
        shin.add(shinMesh);
      }

      const foot = new THREE.Bone();
      foot.position.set(0, -0.39, 0.01);
      shin.add(foot);

      const shoeMesh = new THREE.Mesh(g.shoe, shoeMat);
      shoeMesh.castShadow = true;
      foot.add(shoeMesh);

      return { thigh, shin, foot };
    };

    const leftLeg = buildLeg(1);
    const rightLeg = buildLeg(-1);

    const bones = {
      hips,
      spine,
      chest,
      neck,
      head,
      leftUpperArm: leftArm.upperArm,
      leftForearm: leftArm.forearm,
      leftHand: leftArm.hand,
      rightUpperArm: rightArm.upperArm,
      rightForearm: rightArm.forearm,
      rightHand: rightArm.hand,
      leftThigh: leftLeg.thigh,
      leftShin: leftLeg.shin,
      leftFoot: leftLeg.foot,
      rightThigh: rightLeg.thigh,
      rightShin: rightLeg.shin,
      rightFoot: rightLeg.foot
    };

    return {
      root,
      profile,
      bones,
      isExternalGLB: false,
      dispose: () => {
        // Shared geometries/materials are disposed at builder shutdown
      }
    };
  }

  dispose() {
    for (const g of Object.values(this._sharedGeoms)) g.dispose();
    for (const m of this._materialPool.values()) m.dispose();
    for (const t of this._faceTextureCache.values()) t.dispose();
    this._materialPool.clear();
    this._faceTextureCache.clear();
  }
}
