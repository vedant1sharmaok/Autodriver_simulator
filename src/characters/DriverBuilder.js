import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';

/**
 * Realistic 6'0" (1.83 m) Slender Human Driver Reconstruction Builder.
 *
 * Dual-Tier Architecture:
 *  1. External Rigged GLB Tier: If `public/assets/models/driver/driver_protagonist.glb`
 *     (exported from Blender + MPFB2 + FaceBuilder / Mixamo) is loaded by AssetManager,
 *     auto-maps its skeleton bones to the standard `rig.bones` interface.
 *  2. Sculpted Anatomical Human Tier (Zero Primitive Placeholders):
 *     Constructs an anatomically proportioned 1.83 m slender male body using lofted
 *     muscle-contoured cross-sections, a 72x56 craniofacial landmark-sculpted head
 *     (brow ridge, orbital cavities, glossy eyeballs + irises + blinking eyelids,
 *     aquiline nasal bridge & nostrils, vermilion lips, tapered jawline, sculpted
 *     pinnae ears, sternocleidomastoid neck, 46 layered wavy hair locks), articulated
 *     5-finger hands, ribbed crew-neck t-shirt, slim dark trousers, and sneakers—
 *     mounted onto a genuine `THREE.Bone` skeletal hierarchy.
 */
export class DriverBuilder {
  constructor(assetManager, faceMapper) {
    this.assetManager = assetManager;
    this.faceMapper = faceMapper;
  }

  build() {
    const extGltf = this.assetManager?.getModel('driverProtagonist');
    if (extGltf) {
      return this._adaptExternalGLB(extGltf);
    }
    return this._buildSculptedAnatomicalDriver();
  }

  _adaptExternalGLB(gltf) {
    const root = new THREE.Group();
    root.name = 'DriverProtagonist_GLB';
    const model = gltf.scene.clone(true);

    // Normalize standing height to exact 1.83 m (6'0")
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.1) {
      const scale = CONFIG.DRIVER_SPEC.heightMeters / size.y;
      model.scale.setScalar(scale);
    }

    root.add(model);

    const bones = {};
    const nameMatchers = {
      hips: /hips|pelvis/i,
      spine: /spine($|1|_01)/i,
      chest: /spine2|chest|upperchest/i,
      neck: /neck/i,
      head: /^.*head$/i,
      leftShoulder: /leftshoulder|clavicle_l/i,
      leftUpperArm: /leftarm|upperarm_l/i,
      leftForearm: /leftforearm|lowerarm_l/i,
      leftHand: /lefthand|hand_l/i,
      rightShoulder: /rightshoulder|clavicle_r/i,
      rightUpperArm: /rightarm|upperarm_r/i,
      rightForearm: /rightforearm|lowerarm_r/i,
      rightHand: /righthand|hand_r/i,
      leftThigh: /leftupleg|thigh_l/i,
      leftShin: /leftleg|calf_l|shin_l/i,
      leftFoot: /leftfoot|foot_l/i,
      rightThigh: /rightupleg|thigh_r/i,
      rightShin: /rightleg|calf_r|shin_r/i,
      rightFoot: /rightfoot|foot_r/i
    };

    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
      if (obj.isBone) {
        for (const [key, regex] of Object.entries(nameMatchers)) {
          if (!bones[key] && regex.test(obj.name)) {
            bones[key] = obj;
          }
        }
      }
    });

    return {
      root,
      isExternalGLB: true,
      bones,
      eyelids: { leftUpper: null, rightUpper: null },
      eyes: { left: null, right: null },
      faceMaterial: null,
      materialsToDispose: [],
      geometriesToDispose: [],
      dispose: () => {}
    };
  }

  /**
   * Builds a smooth, organic lofted BufferGeometry from an ordered array of
   * anatomical cross-section rings. Supports asymmetric front/back offsets
   * and anatomical contour functions for realistic limbs, torso, and neck.
   */
  _createAnatomicalLoft(rings, radialSegments = 20, capEnds = true) {
    const positions = [];
    const uvs = [];
    const indices = [];
    const ringCount = rings.length;
    const stride = radialSegments + 1;

    for (let r = 0; r < ringCount; r++) {
      const ring = rings[r];
      const v = r / Math.max(1, ringCount - 1);
      const y = ring.y;
      const rx = ring.rx;
      const rz = ring.rz;
      const ox = ring.ox || 0;
      const oz = ring.oz || 0;
      const pinchFront = ring.pinchFront || 0;
      const pinchBack = ring.pinchBack || 0;

      for (let s = 0; s <= radialSegments; s++) {
        const u = s / radialSegments;
        const theta = u * Math.PI * 2;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        let localX = sinT * rx;
        let localZ = cosT * rz;

        // Subtle anatomical muscle flattening / crease modulation
        if (cosT > 0 && pinchFront !== 0) {
          localZ *= 1 - pinchFront * Math.pow(cosT, 3);
        } else if (cosT < 0 && pinchBack !== 0) {
          localZ *= 1 - pinchBack * Math.pow(-cosT, 3);
        }

        if (ring.contour) {
          const mod = ring.contour(theta, localX, localZ);
          localX += mod.dx || 0;
          localZ += mod.dz || 0;
        }

        positions.push(ox + localX, y, oz + localZ);
        uvs.push(u, v);
      }
    }

    for (let r = 0; r < ringCount - 1; r++) {
      for (let s = 0; s < radialSegments; s++) {
        const a = r * stride + s;
        const b = (r + 1) * stride + s;
        const c = (r + 1) * stride + (s + 1);
        const d = r * stride + (s + 1);
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }

    if (capEnds && ringCount >= 2) {
      const bottomCenterIdx = positions.length / 3;
      const first = rings[0];
      positions.push(first.ox || 0, first.y, first.oz || 0);
      uvs.push(0.5, 0);
      for (let s = 0; s < radialSegments; s++) {
        indices.push(bottomCenterIdx, s, s + 1);
      }

      const topCenterIdx = positions.length / 3;
      const last = rings[ringCount - 1];
      positions.push(last.ox || 0, last.y, last.oz || 0);
      uvs.push(0.5, 1);
      const topStart = (ringCount - 1) * stride;
      for (let s = 0; s < radialSegments; s++) {
        indices.push(topCenterIdx, topStart + s + 1, topStart + s);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  /**
   * Builds a high-density 72x56 craniofacial sculpted head geometry tailored to the
   * user's reference photos: narrow tapered oval skull, sloped forehead, prominent
   * straight-to-aquiline nasal bridge and defined alae, recessed eye orbits,
   * sculpted philtrum and vermilion lips, tapered jawline, and defined chin.
   */
  _createSculptedHeadGeometry() {
    const segU = 72;
    const segV = 56;
    const positions = [];
    const uvs = [];
    const indices = [];

    const headHeight = CONFIG.DRIVER_SPEC.headHeightMeters; // 0.225 m
    const headHalfY = headHeight * 0.5;
    const gauss = (a, b, sx, sy) => Math.exp(-((a * a) / (2 * sx * sx) + (b * b) / (2 * sy * sy)));

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = neck join, 1 = skull crown
      const phi = (1 - v) * Math.PI; // 0 at crown, PI at bottom

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        // u=0.5 -> theta=0 (+Z Front); u=0.75 -> +PI/2 (+X Left); u=0.25 -> -PI/2 (-X Right)
        const theta = (u - 0.5) * Math.PI * 2;
        const sinP = Math.sin(phi);
        const cosP = Math.cos(phi);
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        // Slender oval South Asian cranial base dimensions
        let rx = 0.0755; // Narrower bizygomatic/cranial width for slender 6ft build
        let ry = headHalfY;
        let rz = 0.098;

        // Taper lower third cleanly toward tapered jaw & chin
        if (v < 0.48) {
          const lowerT = (0.48 - v) / 0.48;
          rx *= 1 - lowerT * 0.26;
          rz *= 1 - lowerT * 0.14;
        }
        // Occipital fullness at back of skull (reference side & back profiles)
        if (cosT < -0.15 && v > 0.35 && v < 0.85) {
          rz += Math.pow(-cosT, 1.5) * 0.011 * Math.sin(((v - 0.35) / 0.5) * Math.PI);
        }

        let x = rx * sinP * sinT;
        let y = ry * cosP + 0.095; // Base pivot at top of neck (y ~ 0)
        let z = rz * sinP * cosT;

        // Taper bottom smoothly into neck column
        if (v < 0.16) {
          const neckBlend = (0.16 - v) / 0.16;
          const targetR = 0.052;
          x = THREE.MathUtils.lerp(x, sinT * targetR, neckBlend * 0.88);
          z = THREE.MathUtils.lerp(z, cosT * targetR - 0.012, neckBlend * 0.88);
          y -= neckBlend * 0.032;
        }

        // Front facial landmark sculpting (applied smoothly on forward hemisphere)
        const frontMask = THREE.MathUtils.smoothstep(cosT, -0.15, 0.35);
        if (frontMask > 0.001) {
          const du = u - 0.5;

          // 1. Forehead slope & subtle supraorbital brow ridge
          const browRidge =
            gauss(du, v - 0.61, 0.095, 0.028) * 0.0065 -
            gauss(du, v - 0.60, 0.018, 0.02) * 0.0018;
          z += browRidge * frontMask;

          // 2. Recessed eye sockets (orbits) left & right
          const leftOrbit = gauss(du - 0.054, v - 0.562, 0.028, 0.027);
          const rightOrbit = gauss(du + 0.054, v - 0.562, 0.028, 0.027);
          z -= (leftOrbit + rightOrbit) * 0.0135 * frontMask;

          // 3. Prominent straight-to-slightly-aquiline nose bridge, tip & nasal alae
          const noseBridge = gauss(du, v - 0.515, 0.013, 0.052) * 0.020;
          const noseDorsalHump = gauss(du, v - 0.505, 0.011, 0.022) * 0.0045;
          const noseTip = gauss(du, v - 0.455, 0.016, 0.022) * 0.023;
          const noseAlaL = gauss(du - 0.022, v - 0.452, 0.012, 0.015) * 0.0095;
          const noseAlaR = gauss(du + 0.022, v - 0.452, 0.012, 0.015) * 0.0095;
          const nostrilRecess =
            (gauss(du - 0.013, v - 0.437, 0.007, 0.008) +
              gauss(du + 0.013, v - 0.437, 0.007, 0.008)) *
            0.0055;
          z += (noseBridge + noseDorsalHump + noseTip + noseAlaL + noseAlaR - nostrilRecess) * frontMask;
          y -= noseTip * 0.12;

          // 4. Zygomatic cheekbones (slender sculpted contour)
          const cheekL = gauss(du - 0.095, v - 0.495, 0.036, 0.042);
          const cheekR = gauss(du + 0.095, v - 0.495, 0.036, 0.042);
          const cheekHollowL = gauss(du - 0.092, v - 0.39, 0.035, 0.048);
          const cheekHollowR = gauss(du + 0.092, v - 0.39, 0.035, 0.048);
          x += (cheekL - cheekR) * 0.0065;
          z += (cheekL + cheekR) * 0.0055 - (cheekHollowL + cheekHollowR) * 0.0045;

          // 5. Philtrum groove & sculpted upper/lower vermilion lips
          const philtrum = gauss(du, v - 0.422, 0.009, 0.016) * 0.0025;
          const upperLip =
            gauss(du, v - 0.398, 0.036, 0.012) * 0.0095 -
            gauss(du, v - 0.404, 0.009, 0.006) * 0.0018;
          const lipCrease = gauss(du, v - 0.386, 0.038, 0.0055) * 0.0048;
          const lowerLip = gauss(du, v - 0.371, 0.031, 0.013) * 0.009;
          const mentolabialFold = gauss(du, v - 0.344, 0.028, 0.012) * 0.0045;
          z += (upperLip + lowerLip - philtrum - lipCrease - mentolabialFold) * frontMask;

          // 6. Defined chin & slender jawline gonial definition
          const chin = gauss(du, v - 0.304, 0.028, 0.026) * 0.0115;
          const jawL = gauss(du - 0.145, v - 0.36, 0.038, 0.042) * 0.0055;
          const jawR = gauss(du + 0.145, v - 0.36, 0.038, 0.042) * 0.0055;
          z += chin * frontMask;
          x += (jawL - jawR);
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
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  /**
   * Builds a realistic sculpted ear (pinna helix, antihelix, and lobe).
   */
  _createSculptedEar(skinMat, sideSign) {
    const earGroup = new THREE.Group();

    // Outer helix C-curve using curved tube
    const helixCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.012, 0.008),
      new THREE.Vector3(sideSign * 0.006, 0.027, 0.002),
      new THREE.Vector3(sideSign * 0.014, 0.022, -0.012),
      new THREE.Vector3(sideSign * 0.013, 0.002, -0.015),
      new THREE.Vector3(sideSign * 0.008, -0.018, -0.008),
      new THREE.Vector3(sideSign * 0.002, -0.025, 0.002)
    ]);
    const helixGeom = new THREE.TubeGeometry(helixCurve, 16, 0.0046, 8, false);
    const helixMesh = new THREE.Mesh(helixGeom, skinMat);
    helixMesh.castShadow = true;
    earGroup.add(helixMesh);

    // Inner concha / ear cup backing
    const cupShape = new THREE.Shape();
    cupShape.moveTo(0, 0.022);
    cupShape.quadraticCurveTo(-0.015, 0.020, -0.014, -0.002);
    cupShape.quadraticCurveTo(-0.011, -0.024, 0.002, -0.023);
    cupShape.quadraticCurveTo(0.008, -0.004, 0, 0.022);

    const cupGeom = new THREE.ExtrudeGeometry(cupShape, {
      depth: 0.005,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 2
    });
    cupGeom.rotateY(sideSign > 0 ? Math.PI / 2 : -Math.PI / 2);
    const cupMesh = new THREE.Mesh(cupGeom, skinMat);
    cupMesh.position.set(sideSign * 0.003, 0, 0);
    earGroup.add(cupMesh);

    return { group: earGroup, geometries: [helixGeom, cupGeom] };
  }

  /**
   * Creates a realistic dark-brown South Asian eyeball texture (sclera with
   * faint capillaries, limbal ring, dark chestnut-brown iris, crisp pupil).
   */
  _createEyeTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#e7e1da';
    ctx.fillRect(0, 0, 256, 128);

    // Subtle scleral corner shading
    const scleraShade = ctx.createLinearGradient(0, 0, 256, 0);
    scleraShade.addColorStop(0, 'rgba(170, 128, 118, 0.35)');
    scleraShade.addColorStop(0.3, 'rgba(255, 255, 255, 0)');
    scleraShade.addColorStop(0.7, 'rgba(255, 255, 255, 0)');
    scleraShade.addColorStop(1, 'rgba(170, 128, 118, 0.35)');
    ctx.fillStyle = scleraShade;
    ctx.fillRect(0, 0, 256, 128);

    // Iris centered at u=0.5, v=0.5 (faces +Z on eye sphere)
    const cx = 128;
    const cy = 64;
    const irisR = 23;

    // Dark limbal ring
    ctx.fillStyle = '#140d0a';
    ctx.beginPath();
    ctx.arc(cx, cy, irisR + 2, 0, Math.PI * 2);
    ctx.fill();

    // Rich dark brown iris
    const irisGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, irisR);
    irisGrad.addColorStop(0, '#120a07');
    irisGrad.addColorStop(0.45, '#3b2214');
    irisGrad.addColorStop(0.85, '#2a160c');
    irisGrad.addColorStop(1, '#120a07');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#050404';
    ctx.beginPath();
    ctx.arc(cx, cy, 9.5, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Sculpts the driver's thick dark wavy upward-swept hair volume matching all
   * 4 reference photos (voluminous messy crown swept forward/up, tapered sides & nape).
   */
  _createSculptedHairGroup(hairMat) {
    const group = new THREE.Group();
    const geometries = [];

    // 1. Fitted hair cap volume over cranium
    const capRings = [
      { y: 0.070, rx: 0.072, rz: 0.095, oz: -0.016 },
      { y: 0.115, rx: 0.079, rz: 0.105, oz: -0.010 },
      { y: 0.158, rx: 0.082, rz: 0.106, oz: -0.004 },
      { y: 0.194, rx: 0.071, rz: 0.091, oz: 0.002 },
      { y: 0.214, rx: 0.042, rz: 0.056, oz: 0.004 }
    ];
    const capGeom = this._createAnatomicalLoft(capRings, 22, true);
    const capMesh = new THREE.Mesh(capGeom, hairMat);
    capMesh.castShadow = true;
    group.add(capMesh);
    geometries.push(capGeom);

    // 2. 46 sculpted wavy hair ribbon locks for organic messy upward-swept crown & feathered sides
    const addHairLock = (pts, radiusStart, radiusEnd) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubularSegs = 12;
      const radialSegs = 5;
      const geom = new THREE.TubeGeometry(curve, tubularSegs, radiusStart, radialSegs, false);

      // Taper ribbon width & flatten cross-section so it reads as hair locks, not pipes
      const pos = geom.attributes.position;
      const frames = curve.computeFrenetFrames(tubularSegs, false);
      const center = new THREE.Vector3();
      const offset = new THREE.Vector3();

      for (let i = 0; i <= tubularSegs; i++) {
        const t = i / tubularSegs;
        curve.getPointAt(t, center);
        const taper = THREE.MathUtils.lerp(1.0, radiusEnd / Math.max(0.001, radiusStart), Math.pow(t, 0.85));
        const normal = frames.normals[i];
        for (let j = 0; j <= radialSegs; j++) {
          const idx = i * (radialSegs + 1) + j;
          offset.fromBufferAttribute(pos, idx).sub(center);
          // Flatten slightly along normal to form ribbon-like hair clumps
          const nDot = offset.dot(normal);
          offset.addScaledVector(normal, -nDot * 0.42);
          offset.multiplyScalar(taper);
          offset.add(center);
          pos.setXYZ(idx, offset.x, offset.y, offset.z);
        }
      }
      geom.computeVertexNormals();
      const mesh = new THREE.Mesh(geom, hairMat);
      mesh.castShadow = true;
      group.add(mesh);
      geometries.push(geom);
    };

    // Upward & forward-swept messy crown locks (matches front & side reference silhouettes)
    for (let i = 0; i < 24; i++) {
      const f = i / 23;
      const angle = (f - 0.5) * Math.PI * 1.18;
      const seed = Math.sin(i * 19.73) * 0.5 + 0.5;
      const baseX = Math.sin(angle) * (0.048 + seed * 0.022);
      const baseZ = Math.cos(angle) * 0.068 - 0.014;
      const lift = 0.032 + seed * 0.028;
      const sweepX = baseX * 1.18 + (f < 0.45 ? -0.016 : 0.018);

      addHairLock(
        [
          new THREE.Vector3(baseX * 0.72, 0.165, baseZ - 0.035),
          new THREE.Vector3(baseX * 0.96, 0.205 + lift * 0.55, baseZ + 0.012),
          new THREE.Vector3(sweepX, 0.214 + lift, baseZ + 0.056),
          new THREE.Vector3(sweepX * 1.06, 0.198 + lift * 0.72, baseZ + 0.082)
        ],
        0.0155,
        0.0045
      );
    }

    // Layered wavy side & back nape locks (matches back reference image)
    for (let i = 0; i < 22; i++) {
      const f = i / 21;
      const azimuth = Math.PI * 0.46 + f * Math.PI * 1.08;
      const seed = Math.cos(i * 23.17) * 0.5 + 0.5;
      const sx = Math.sin(azimuth) * 0.078;
      const sz = Math.cos(azimuth) * 0.098 - 0.008;
      const yTop = 0.155 + seed * 0.038;
      const yBot = 0.072 + seed * 0.032;

      addHairLock(
        [
          new THREE.Vector3(sx * 0.92, yTop, sz * 0.92),
          new THREE.Vector3(sx * 1.08, (yTop + yBot) * 0.54, sz * 1.06),
          new THREE.Vector3(sx * 0.98 + (seed - 0.5) * 0.014, yBot, sz * 1.01)
        ],
        0.014,
        0.005
      );
    }

    return { group, geometries };
  }

  /**
   * Generates a subtle vertical-ribbed dark charcoal fabric texture matching the
   * driver's ribbed crew-neck t-shirt in all 4 reference photos.
   */
  _createRibbedShirtTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#3f444a';
    ctx.fillRect(0, 0, 256, 256);

    for (let x = 0; x < 256; x += 4) {
      ctx.fillStyle = 'rgba(20, 23, 27, 0.34)';
      ctx.fillRect(x, 0, 1.5, 256);
      ctx.fillStyle = 'rgba(130, 138, 148, 0.12)';
      ctx.fillRect(x + 2, 0, 1, 256);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 3);
    return tex;
  }

  /**
   * Builds an anatomically contoured palm + 5 individually sculpted fingers
   * (opposable thumb + 4 fingers) that naturally wrap around handlebar grips.
   */
  _createSculptedHand(skinMat, sideSign) {
    const handGroup = new THREE.Group();
    const geometries = [];

    // Sculpted palm loft
    const palmGeom = this._createAnatomicalLoft(
      [
        { y: 0.0, rx: 0.027, rz: 0.014 },
        { y: -0.042, rx: 0.036, rz: 0.015 },
        { y: -0.082, rx: 0.037, rz: 0.012 }
      ],
      14,
      true
    );
    const palmMesh = new THREE.Mesh(palmGeom, skinMat);
    palmMesh.castShadow = true;
    handGroup.add(palmMesh);
    geometries.push(palmGeom);

    const fingerGroup = new THREE.Group();
    fingerGroup.position.set(0, -0.080, 0);
    handGroup.add(fingerGroup);

    const fingerSpecs = [
      { x: sideSign * -0.025, len: 0.070, rad: 0.0072 }, // Index
      { x: sideSign * -0.008, len: 0.076, rad: 0.0074 }, // Middle
      { x: sideSign * 0.009, len: 0.071, rad: 0.0070 },  // Ring
      { x: sideSign * 0.025, len: 0.056, rad: 0.0061 }   // Pinky
    ];

    for (const f of fingerSpecs) {
      const fGeom = this._createAnatomicalLoft(
        [
          { y: 0, rx: f.rad, rz: f.rad * 0.95 },
          { y: -f.len * 0.52, rx: f.rad * 0.88, rz: f.rad * 0.85, oz: 0.006 },
          { y: -f.len, rx: f.rad * 0.68, rz: f.rad * 0.65, oz: 0.024 }
        ],
        8,
        true
      );
      const fMesh = new THREE.Mesh(fGeom, skinMat);
      fMesh.position.set(f.x, 0, 0);
      fMesh.castShadow = true;
      fingerGroup.add(fMesh);
      geometries.push(fGeom);
    }

    // Opposable thumb
    const thumbGeom = this._createAnatomicalLoft(
      [
        { y: 0, rx: 0.009, rz: 0.0085 },
        { y: -0.030, rx: 0.0082, rz: 0.0078, oz: 0.006 },
        { y: -0.054, rx: 0.0068, rz: 0.0065, oz: 0.012 }
      ],
      8,
      true
    );
    const thumbMesh = new THREE.Mesh(thumbGeom, skinMat);
    thumbMesh.position.set(sideSign * -0.035, -0.038, 0.012);
    thumbMesh.rotation.z = sideSign * 0.58;
    thumbMesh.rotation.x = -0.35;
    handGroup.add(thumbMesh);
    geometries.push(thumbGeom);

    return { handGroup, fingerGroup, geometries };
  }

  _buildSculptedAnatomicalDriver() {
    const root = new THREE.Group();
    root.name = 'DriverProtagonist_Sculpted';

    const geometriesToDispose = [];
    const materialsToDispose = [];
    const texturesToDispose = [];

    // Shared anatomically calibrated PBR materials
    const faceMaterial = new THREE.MeshStandardMaterial({
      map: this.faceMapper.albedoTexture,
      roughnessMap: this.faceMapper.roughnessTexture,
      bumpMap: this.faceMapper.bumpTexture,
      bumpScale: 0.0022,
      roughness: 0.66,
      metalness: 0.02
    });
    materialsToDispose.push(faceMaterial);

    const skinMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xb28561),
      roughness: 0.64,
      metalness: 0.02
    });
    materialsToDispose.push(skinMat);

    const hairMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x181412),
      roughness: 0.78,
      metalness: 0.06
    });
    materialsToDispose.push(hairMat);

    const shirtTex = this._createRibbedShirtTexture();
    texturesToDispose.push(shirtTex);
    const shirtMat = new THREE.MeshStandardMaterial({
      map: shirtTex,
      roughness: 0.86,
      metalness: 0.03
    });
    materialsToDispose.push(shirtMat);

    const trousersMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x232933), // Slim dark indigo-charcoal jeans
      roughness: 0.88,
      metalness: 0.04
    });
    materialsToDispose.push(trousersMat);

    const shoeUpperMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x282c32),
      roughness: 0.72,
      metalness: 0.05
    });
    const shoeSoleMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xd2cfc8),
      roughness: 0.85,
      metalness: 0.02
    });
    materialsToDispose.push(shoeUpperMat, shoeSoleMat);

    const eyeTex = this._createEyeTexture();
    texturesToDispose.push(eyeTex);
    const eyeMat = new THREE.MeshPhysicalMaterial({
      map: eyeTex,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05
    });
    materialsToDispose.push(eyeMat);

    // =========================================================================
    // SKELETAL BONE HIERARCHY (Exact 1.83m / 6'0" Slender Human Proportions)
    // Standing ground reference: feet soles at Y = 0.00 m, hips at Y = 0.97 m
    // =========================================================================
    const hips = new THREE.Bone();
    hips.name = 'Hips';
    hips.position.set(0, 0.97, 0);
    root.add(hips);

    const spine = new THREE.Bone();
    spine.name = 'Spine';
    spine.position.set(0, 0.11, 0);
    hips.add(spine);

    const chest = new THREE.Bone();
    chest.name = 'Chest';
    chest.position.set(0, 0.21, 0);
    spine.add(chest);

    const neck = new THREE.Bone();
    neck.name = 'Neck';
    neck.position.set(0, 0.24, 0.005);
    chest.add(neck);

    const head = new THREE.Bone();
    head.name = 'Head';
    head.position.set(0, 0.095, 0.006);
    neck.add(head);

    // --- PELVIS & SLENDER TORSO ---
    const pelvisGeom = this._createAnatomicalLoft(
      [
        { y: -0.095, rx: 0.145, rz: 0.098, oz: -0.005 },
        { y: 0.0, rx: 0.152, rz: 0.102, oz: -0.004 },
        { y: 0.115, rx: 0.140, rz: 0.094, oz: 0.0 }
      ],
      20,
      true
    );
    const pelvisMesh = new THREE.Mesh(pelvisGeom, trousersMat);
    pelvisMesh.castShadow = true;
    hips.add(pelvisMesh);
    geometriesToDispose.push(pelvisGeom);

    const lowerTorsoGeom = this._createAnatomicalLoft(
      [
        { y: -0.02, rx: 0.142, rz: 0.096 },
        { y: 0.09, rx: 0.144, rz: 0.098, pinchBack: 0.08 },
        { y: 0.22, rx: 0.164, rz: 0.106, pinchFront: 0.04 }
      ],
      22,
      true
    );
    const lowerTorsoMesh = new THREE.Mesh(lowerTorsoGeom, shirtMat);
    lowerTorsoMesh.castShadow = true;
    spine.add(lowerTorsoMesh);
    geometriesToDispose.push(lowerTorsoGeom);

    const upperTorsoGeom = this._createAnatomicalLoft(
      [
        { y: -0.01, rx: 0.162, rz: 0.106 },
        { y: 0.10, rx: 0.184, rz: 0.114, oz: 0.006 },
        { y: 0.20, rx: 0.194, rz: 0.098, oz: 0.002 }, // Slender 0.41m shoulder span
        { y: 0.245, rx: 0.088, rz: 0.072, oz: 0.004 } // Crew-neck collar rim
      ],
      24,
      true
    );
    const upperTorsoMesh = new THREE.Mesh(upperTorsoGeom, shirtMat);
    upperTorsoMesh.castShadow = true;
    chest.add(upperTorsoMesh);
    geometriesToDispose.push(upperTorsoGeom);

    // Ribbed crew-neck collar ring
    const collarGeom = new THREE.TorusGeometry(0.068, 0.011, 10, 24);
    collarGeom.rotateX(Math.PI / 2);
    const collarMesh = new THREE.Mesh(collarGeom, shirtMat);
    collarMesh.position.set(0, 0.236, 0.008);
    chest.add(collarMesh);
    geometriesToDispose.push(collarGeom);

    // --- ANATOMICAL ELONGATED NECK (Matches 6ft slender reference build) ---
    const neckGeom = this._createAnatomicalLoft(
      [
        { y: -0.015, rx: 0.062, rz: 0.062, oz: -0.004 },
        { y: 0.045, rx: 0.052, rz: 0.055, oz: 0.002 }, // Subtle sternocleidomastoid / larynx contour
        { y: 0.105, rx: 0.051, rz: 0.054, oz: -0.002 }
      ],
      18,
      true
    );
    const neckMesh = new THREE.Mesh(neckGeom, skinMat);
    neckMesh.castShadow = true;
    neck.add(neckMesh);
    geometriesToDispose.push(neckGeom);

    // --- SCULPTED HEAD, EYES, EYELIDS, EARS & WAVY HAIR ---
    const headGeom = this._createSculptedHeadGeometry();
    const headMesh = new THREE.Mesh(headGeom, faceMaterial);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    head.add(headMesh);
    geometriesToDispose.push(headGeom);

    // Glossy 3D Eyeballs + Blinking Eyelids
    const eyeGeom = new THREE.SphereGeometry(0.0118, 18, 14);
    eyeGeom.rotateY(-Math.PI / 2); // Align canvas u=0.5 iris toward +Z
    geometriesToDispose.push(eyeGeom);

    const eyelidGeom = new THREE.SphereGeometry(0.0132, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
    geometriesToDispose.push(eyelidGeom);

    const leftEye = new THREE.Mesh(eyeGeom, eyeMat);
    leftEye.position.set(0.029, 0.114, 0.075);
    head.add(leftEye);

    const rightEye = new THREE.Mesh(eyeGeom, eyeMat);
    rightEye.position.set(-0.029, 0.114, 0.075);
    head.add(rightEye);

    const leftUpperEyelid = new THREE.Mesh(eyelidGeom, skinMat);
    leftUpperEyelid.position.copy(leftEye.position);
    leftUpperEyelid.rotation.x = -0.52;
    head.add(leftUpperEyelid);

    const rightUpperEyelid = new THREE.Mesh(eyelidGeom, skinMat);
    rightUpperEyelid.position.copy(rightEye.position);
    rightUpperEyelid.rotation.x = -0.52;
    head.add(rightUpperEyelid);

    // Sculpted Ears (slightly angled outward matching back reference photo)
    const leftEar = this._createSculptedEar(skinMat, 1);
    leftEar.group.position.set(0.073, 0.102, -0.008);
    leftEar.group.rotation.y = 0.24;
    head.add(leftEar.group);
    geometriesToDispose.push(...leftEar.geometries);

    const rightEar = this._createSculptedEar(skinMat, -1);
    rightEar.group.position.set(-0.073, 0.102, -0.008);
    rightEar.group.rotation.y = -0.24;
    head.add(rightEar.group);
    geometriesToDispose.push(...rightEar.geometries);

    // Sculpted Upward-Swept Wavy Hair Volume
    const hairBuilt = this._createSculptedHairGroup(hairMat);
    head.add(hairBuilt.group);
    geometriesToDispose.push(...hairBuilt.geometries);

    // --- ARTICULATED ARMS (LEFT & RIGHT) ---
    const buildArm = (sideSign) => {
      const shoulder = new THREE.Bone();
      shoulder.name = sideSign > 0 ? 'LeftShoulder' : 'RightShoulder';
      shoulder.position.set(sideSign * 0.188, 0.188, 0.0);
      chest.add(shoulder);

      const upperArm = new THREE.Bone();
      upperArm.name = sideSign > 0 ? 'LeftUpperArm' : 'RightUpperArm';
      upperArm.position.set(sideSign * 0.022, -0.012, 0);
      shoulder.add(upperArm);

      // T-shirt short sleeve over deltoid/upper bicep
      const sleeveGeom = this._createAnatomicalLoft(
        [
          { y: 0.025, rx: 0.056, rz: 0.056 },
          { y: -0.065, rx: 0.053, rz: 0.054 },
          { y: -0.155, rx: 0.048, rz: 0.049 }
        ],
        16,
        true
      );
      const sleeveMesh = new THREE.Mesh(sleeveGeom, shirtMat);
      sleeveMesh.castShadow = true;
      upperArm.add(sleeveMesh);
      geometriesToDispose.push(sleeveGeom);

      // Slender exposed lower bicep/tricep down to elbow (length 0.31 m)
      const upperSkinGeom = this._createAnatomicalLoft(
        [
          { y: -0.135, rx: 0.041, rz: 0.042 },
          { y: -0.230, rx: 0.038, rz: 0.039 },
          { y: -0.310, rx: 0.035, rz: 0.036 }
        ],
        14,
        true
      );
      const upperSkinMesh = new THREE.Mesh(upperSkinGeom, skinMat);
      upperSkinMesh.castShadow = true;
      upperArm.add(upperSkinMesh);
      geometriesToDispose.push(upperSkinGeom);

      const forearm = new THREE.Bone();
      forearm.name = sideSign > 0 ? 'LeftForearm' : 'RightForearm';
      forearm.position.set(0, -0.310, 0);
      upperArm.add(forearm);

      // Slender anatomical forearm (length 0.275 m)
      const forearmGeom = this._createAnatomicalLoft(
        [
          { y: 0.010, rx: 0.035, rz: 0.036 },
          { y: -0.075, rx: 0.037, rz: 0.036 },
          { y: -0.185, rx: 0.029, rz: 0.027 },
          { y: -0.275, rx: 0.025, rz: 0.020 }
        ],
        14,
        true
      );
      const forearmMesh = new THREE.Mesh(forearmGeom, skinMat);
      forearmMesh.castShadow = true;
      forearm.add(forearmMesh);
      geometriesToDispose.push(forearmGeom);

      const hand = new THREE.Bone();
      hand.name = sideSign > 0 ? 'LeftHand' : 'RightHand';
      hand.position.set(0, -0.275, 0);
      forearm.add(hand);

      const builtHand = this._createSculptedHand(skinMat, sideSign);
      hand.add(builtHand.handGroup);
      geometriesToDispose.push(...builtHand.geometries);

      return { shoulder, upperArm, forearm, hand, fingers: builtHand.fingerGroup };
    };

    const leftArm = buildArm(1);
    const rightArm = buildArm(-1);

    // --- ARTICULATED LONG SLENDER LEGS (LEFT & RIGHT) ---
    const buildLeg = (sideSign) => {
      const thigh = new THREE.Bone();
      thigh.name = sideSign > 0 ? 'LeftThigh' : 'RightThigh';
      thigh.position.set(sideSign * 0.092, -0.045, 0.004);
      hips.add(thigh);

      // Slender long thigh (length 0.44 m)
      const thighGeom = this._createAnatomicalLoft(
        [
          { y: 0.025, rx: 0.076, rz: 0.082 },
          { y: -0.16, rx: 0.068, rz: 0.074, oz: 0.004 },
          { y: -0.34, rx: 0.057, rz: 0.060 },
          { y: -0.44, rx: 0.053, rz: 0.056 }
        ],
        16,
        true
      );
      const thighMesh = new THREE.Mesh(thighGeom, trousersMat);
      thighMesh.castShadow = true;
      thigh.add(thighMesh);
      geometriesToDispose.push(thighGeom);

      const shin = new THREE.Bone();
      shin.name = sideSign > 0 ? 'LeftShin' : 'RightShin';
      shin.position.set(0, -0.44, 0);
      thigh.add(shin);

      // Slender calf & trouser cuff (length 0.42 m)
      const shinGeom = this._createAnatomicalLoft(
        [
          { y: 0.015, rx: 0.053, rz: 0.055 },
          { y: -0.13, rx: 0.054, rz: 0.058, oz: -0.006 },
          { y: -0.31, rx: 0.044, rz: 0.046 },
          { y: -0.41, rx: 0.042, rz: 0.044 }
        ],
        16,
        true
      );
      const shinMesh = new THREE.Mesh(shinGeom, trousersMat);
      shinMesh.castShadow = true;
      shin.add(shinMesh);
      geometriesToDispose.push(shinGeom);

      const foot = new THREE.Bone();
      foot.name = sideSign > 0 ? 'LeftFoot' : 'RightFoot';
      foot.position.set(0, -0.42, 0.01);
      shin.add(foot);

      // Contoured casual Indian commuter sneaker (sole + upper)
      const shoeUpperGeom = this._createAnatomicalLoft(
        [
          { y: 0.015, rx: 0.042, rz: 0.054, oz: -0.012 },
          { y: -0.024, rx: 0.048, rz: 0.092, oz: 0.036 },
          { y: -0.052, rx: 0.050, rz: 0.132, oz: 0.064 }
        ],
        16,
        true
      );
      const shoeUpperMesh = new THREE.Mesh(shoeUpperGeom, shoeUpperMat);
      shoeUpperMesh.castShadow = true;
      foot.add(shoeUpperMesh);
      geometriesToDispose.push(shoeUpperGeom);

      const soleGeom = this._createAnatomicalLoft(
        [
          { y: -0.050, rx: 0.052, rz: 0.136, oz: 0.065 },
          { y: -0.068, rx: 0.051, rz: 0.134, oz: 0.065 }
        ],
        16,
        true
      );
      const soleMesh = new THREE.Mesh(soleGeom, shoeSoleMat);
      foot.add(soleMesh);
      geometriesToDispose.push(soleGeom);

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
      leftShoulder: leftArm.shoulder,
      leftUpperArm: leftArm.upperArm,
      leftForearm: leftArm.forearm,
      leftHand: leftArm.hand,
      leftFingers: leftArm.fingers,
      rightShoulder: rightArm.shoulder,
      rightUpperArm: rightArm.upperArm,
      rightForearm: rightArm.forearm,
      rightHand: rightArm.hand,
      rightFingers: rightArm.fingers,
      leftThigh: leftLeg.thigh,
      leftShin: leftLeg.shin,
      leftFoot: leftLeg.foot,
      rightThigh: rightLeg.thigh,
      rightShin: rightLeg.shin,
      rightFoot: rightLeg.foot
    };

    return {
      root,
      isExternalGLB: false,
      bones,
      eyelids: {
        leftUpper: leftUpperEyelid,
        rightUpper: rightUpperEyelid
      },
      eyes: {
        left: leftEye,
        right: rightEye
      },
      faceMaterial,
      armLengths: { upper: 0.310, lower: 0.275 },
      dispose: () => {
        for (const g of geometriesToDispose) g.dispose();
        for (const m of materialsToDispose) m.dispose();
        for (const t of texturesToDispose) t.dispose();
      }
    };
  }
}
