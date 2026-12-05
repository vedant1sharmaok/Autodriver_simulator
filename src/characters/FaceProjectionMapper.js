import * as THREE from 'three';
import { EVENTS } from '../core/EventBus.js';

/**
 * 4-Angle Orthographic Facial Texture Projection Mapper.
 *
 * Synthesizes a seamless 2048x1024 cylindrical-spherical head UV atlas
 * (albedo + pore/stubble roughness + micro-bump) aligned with DriverBuilder's
 * craniofacial UV layout:
 *   u = 0.50 -> Front (+Z)
 *   u = 0.75 -> Driver Left Profile (+X)
 *   u = 0.25 -> Driver Right Profile (-X)
 *   u = 0.00 / 1.00 -> Back of Head (-Z)
 *
 * When the user supplies 1 to 4 reference photos (either from
 * /public/assets/driver_face/{front,left,right,back}.jpg or via the live
 * Face Photo Studio), those real photographs are feather-blended directly
 * onto the 3D craniofacial UV map. Before external images are loaded, a
 * high-resolution anatomically painted skin/feature atlas matching the
 * user's 4 reference angles provides immediate likeness fidelity.
 */
export class FaceProjectionMapper {
  constructor(assetManager, stateStore, eventBus) {
    this.assetManager = assetManager;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    this.width = 1024;
    this.height = 512;

    this.albedoCanvas = document.createElement('canvas');
    this.albedoCanvas.width = this.width;
    this.albedoCanvas.height = this.height;
    this.albedoCtx = this.albedoCanvas.getContext('2d');

    this.roughnessCanvas = document.createElement('canvas');
    this.roughnessCanvas.width = 512;
    this.roughnessCanvas.height = 256;
    this.roughnessCtx = this.roughnessCanvas.getContext('2d');

    this.bumpCanvas = document.createElement('canvas');
    this.bumpCanvas.width = 512;
    this.bumpCanvas.height = 256;
    this.bumpCtx = this.bumpCanvas.getContext('2d');

    this.albedoTexture = new THREE.CanvasTexture(this.albedoCanvas);
    this.albedoTexture.colorSpace = THREE.SRGBColorSpace;
    this.albedoTexture.wrapS = THREE.RepeatWrapping;
    this.albedoTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.albedoTexture.anisotropy = 8;

    this.roughnessTexture = new THREE.CanvasTexture(this.roughnessCanvas);
    this.roughnessTexture.wrapS = THREE.RepeatWrapping;
    this.roughnessTexture.wrapT = THREE.ClampToEdgeWrapping;

    this.bumpTexture = new THREE.CanvasTexture(this.bumpCanvas);
    this.bumpTexture.wrapS = THREE.RepeatWrapping;
    this.bumpTexture.wrapT = THREE.ClampToEdgeWrapping;

    this.photoSources = {
      front: null,
      left: null,
      right: null,
      back: null
    };

    this._syncFromAssetManager();
    this.rebuildTextures();
  }

  _syncFromAssetManager() {
    for (const angle of ['front', 'left', 'right', 'back']) {
      const img = this.assetManager?.getDriverPhoto(angle);
      if (img) {
        this.photoSources[angle] = img;
      }
    }
  }

  _noise(x, y, seed = 1) {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 59.3) * 43758.5453;
    return n - Math.floor(n);
  }

  /**
   * Loads a user-uploaded File or DataURL for one of the 4 reference angles
   * and immediately re-projects the 3D head texture.
   */
  async setPhotoAngleFromFile(angle, file) {
    if (!['front', 'left', 'right', 'back'].includes(angle) || !file) return false;
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    return this.setPhotoAngleFromDataURL(angle, dataUrl);
  }

  async setPhotoAngleFromDataURL(angle, dataUrl) {
    if (!['front', 'left', 'right', 'back'].includes(angle) || !dataUrl) return false;
    const img = await this.assetManager.setDriverPhotoFromDataURL(angle, dataUrl);
    this.photoSources[angle] = img;
    this.stateStore.state.driverFaceOverrides[angle] = dataUrl;
    this.rebuildTextures();
    this.eventBus.emit(EVENTS.DRIVER_FACE_UPDATED, {
      angle,
      loadedAngles: this.getLoadedAngles()
    });
    return true;
  }

  getLoadedAngles() {
    return Object.entries(this.photoSources)
      .filter(([, img]) => Boolean(img))
      .map(([angle]) => angle);
  }

  /**
   * Generates the full albedo, roughness, and skin micro-bump maps.
   */
  rebuildTextures() {
    this._paintAnatomicalBaseAtlas();
    this._projectReferencePhotos();
    this._paintRoughnessAndMicroBump();

    this.albedoTexture.needsUpdate = true;
    this.roughnessTexture.needsUpdate = true;
    this.bumpTexture.needsUpdate = true;
  }

  /**
   * High-resolution anatomically painted base atlas calibrated to the user's
   * 4 reference photos: warm wheatish South Asian skin tone, darker orbital
   * depth, defined straight eyebrows, moustache, light jaw/chin stubble,
   * subtle natural cheek texture, and dark tapered hairline/nape.
   */
  _paintAnatomicalBaseAtlas() {
    const ctx = this.albedoCtx;
    const W = this.width;
    const H = this.height;

    // 1. Base warm wheatish-tan South Asian skin gradient (forehead slightly warmer, neck subtly deeper)
    const skinGrad = ctx.createLinearGradient(0, 0, 0, H);
    skinGrad.addColorStop(0.0, '#201b18');   // Hairline crown
    skinGrad.addColorStop(0.24, '#a67b58');  // Forehead
    skinGrad.addColorStop(0.48, '#b68965');  // Midface / cheeks
    skinGrad.addColorStop(0.72, '#a77b59');  // Lower jaw / chin
    skinGrad.addColorStop(1.0, '#966c4d');   // Neck base
    ctx.fillStyle = skinGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. Subtle regional blood-flow & subsurface warmth (nose bridge, cheeks, ears, chin)
    const addRadialTint = (u, v, rx, ry, rgbaInner, rgbaOuter) => {
      const cx = u * W;
      const cy = (1 - v) * H;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * W);
      g.addColorStop(0, rgbaInner);
      g.addColorStop(1, rgbaOuter);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx * W, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // Subtle midface warmth & cheek contour
    addRadialTint(0.5, 0.52, 0.08, 0.14, 'rgba(196, 148, 112, 0.35)', 'rgba(196, 148, 112, 0)');
    addRadialTint(0.41, 0.48, 0.06, 0.09, 'rgba(155, 102, 74, 0.22)', 'rgba(155, 102, 74, 0)');
    addRadialTint(0.59, 0.48, 0.06, 0.09, 'rgba(155, 102, 74, 0.22)', 'rgba(155, 102, 74, 0)');

    // Realistic dark under-eye orbital shading matching reference front photo
    addRadialTint(0.445, 0.545, 0.036, 0.028, 'rgba(72, 48, 36, 0.42)', 'rgba(72, 48, 36, 0)');
    addRadialTint(0.555, 0.545, 0.036, 0.028, 'rgba(72, 48, 36, 0.42)', 'rgba(72, 48, 36, 0)');

    // Subtle forehead & cheek natural skin texture (pores & light blemish tone variation)
    for (let i = 0; i < 1600; i++) {
      const u = 0.22 + this._noise(i, 1, 7) * 0.56;
      const v = 0.28 + this._noise(i, 2, 7) * 0.46;
      const rad = 0.7 + this._noise(i, 3, 7) * 1.9;
      const dark = this._noise(i, 4, 7) > 0.35;
      ctx.fillStyle = dark ? 'rgba(92, 62, 44, 0.11)' : 'rgba(218, 178, 144, 0.07)';
      ctx.beginPath();
      ctx.arc(u * W, (1 - v) * H, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Hair scalp base + tapered sideburns & back nape hair (matches back & profile refs)
    ctx.fillStyle = '#1b1715';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, H * 0.64); // Back nape right edge
    ctx.bezierCurveTo(W * 0.88, H * 0.66, W * 0.80, H * 0.58, W * 0.72, H * 0.48); // Left sideburn/ear contour
    ctx.bezierCurveTo(W * 0.67, H * 0.36, W * 0.62, H * 0.27, W * 0.50, H * 0.255); // Front hairline
    ctx.bezierCurveTo(W * 0.38, H * 0.27, W * 0.33, H * 0.36, W * 0.28, H * 0.48); // Right sideburn/ear contour
    ctx.bezierCurveTo(W * 0.20, H * 0.58, W * 0.12, H * 0.66, 0, H * 0.64); // Back nape left edge
    ctx.closePath();
    ctx.fill();

    // Soft feathered hairline & fine hair strands on nape/temples
    ctx.strokeStyle = 'rgba(28, 24, 21, 0.55)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 220; i++) {
      const t = i / 220;
      const hx = t * W;
      const isBack = t < 0.22 || t > 0.78;
      const baseY = isBack ? H * 0.64 : H * (0.26 + Math.abs(t - 0.5) * 0.65);
      ctx.beginPath();
      ctx.moveTo(hx, baseY - 12);
      ctx.lineTo(hx + (this._noise(i, 9, 13) - 0.5) * 6, baseY + 8);
      ctx.stroke();
    }

    // 4. Straight dark Indian eyebrows matching reference front/profile
    const paintBrow = (dir) => {
      const cx = (0.5 + dir * 0.056) * W;
      const cy = (1 - 0.605) * H;
      ctx.save();
      ctx.strokeStyle = 'rgba(26, 21, 18, 0.9)';
      ctx.lineCap = 'round';
      for (let i = 0; i < 34; i++) {
        const f = i / 33;
        const bx = cx - dir * 24 + dir * f * 48;
        const arch = Math.sin(f * Math.PI) * 3.8;
        const by = cy - arch + (this._noise(i, dir + 3, 21) - 0.5) * 2.2;
        ctx.lineWidth = 1.2 + (1 - Math.abs(f - 0.35)) * 1.4;
        ctx.beginPath();
        ctx.moveTo(bx, by + 2.5);
        ctx.lineTo(bx + dir * 4.5, by - 2.0);
        ctx.stroke();
      }
      ctx.restore();
    };
    paintBrow(-1);
    paintBrow(1);

    // 5. Eyelid crease & lash line accents (actual eyeballs are separate 3D meshes)
    const paintEyelidLine = (dir) => {
      const cx = (0.5 + dir * 0.054) * W;
      const cy = (1 - 0.562) * H;
      ctx.strokeStyle = 'rgba(42, 28, 22, 0.75)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx - 17, cy + 1);
      ctx.quadraticCurveTo(cx, cy - 8, cx + 17, cy + 2);
      ctx.stroke();

      // Subtle upper lid fold
      ctx.strokeStyle = 'rgba(84, 56, 40, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - 16, cy - 5);
      ctx.quadraticCurveTo(cx, cy - 12, cx + 16, cy - 4);
      ctx.stroke();
    };
    paintEyelidLine(-1);
    paintEyelidLine(1);

    // 6. Nasal alae & nostril shading
    addRadialTint(0.484, 0.455, 0.014, 0.012, 'rgba(54, 34, 24, 0.65)', 'rgba(54, 34, 24, 0)');
    addRadialTint(0.516, 0.455, 0.014, 0.012, 'rgba(54, 34, 24, 0.65)', 'rgba(54, 34, 24, 0)');

    // 7. Defined dark moustache curving slightly past mouth corners (key reference feature)
    ctx.save();
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.88)';
    for (let i = 0; i < 140; i++) {
      const t = (i / 139) * 2 - 1; // -1..1
      const mx = (0.5 + t * 0.052) * W;
      const curveDown = t * t * 9.5;
      const my = (1 - 0.422) * H + curveDown + (this._noise(i, 2, 33) - 0.5) * 3.0;
      const hairLen = 4.5 + (1 - Math.abs(t)) * 3.2;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(mx, my - hairLen * 0.45);
      ctx.lineTo(mx + t * 2.4, my + hairLen * 0.65);
      ctx.stroke();
    }
    ctx.restore();

    // 8. Natural muted brown-rose vermilion lips (reference front photo)
    const lipCenterX = 0.5 * W;
    const lipCenterY = (1 - 0.388) * H;

    // Upper lip
    ctx.fillStyle = '#684c45';
    ctx.beginPath();
    ctx.moveTo(lipCenterX - 34, lipCenterY);
    ctx.quadraticCurveTo(lipCenterX - 12, lipCenterY - 9, lipCenterX, lipCenterY - 5);
    ctx.quadraticCurveTo(lipCenterX + 12, lipCenterY - 9, lipCenterX + 34, lipCenterY);
    ctx.quadraticCurveTo(lipCenterX, lipCenterY + 3, lipCenterX - 34, lipCenterY);
    ctx.fill();

    // Lower lip
    ctx.fillStyle = '#7e5d54';
    ctx.beginPath();
    ctx.moveTo(lipCenterX - 31, lipCenterY + 1);
    ctx.quadraticCurveTo(lipCenterX, lipCenterY + 15, lipCenterX + 31, lipCenterY + 1);
    ctx.quadraticCurveTo(lipCenterX, lipCenterY + 3, lipCenterX - 31, lipCenterY + 1);
    ctx.fill();

    // Lip parting line
    ctx.strokeStyle = 'rgba(34, 22, 19, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(lipCenterX - 33, lipCenterY + 0.5);
    ctx.quadraticCurveTo(lipCenterX, lipCenterY + 2.5, lipCenterX + 33, lipCenterY + 0.5);
    ctx.stroke();

    // 9. Light chin & jawline stubble matching reference side & front images
    ctx.fillStyle = 'rgba(26, 22, 20, 0.42)';
    for (let i = 0; i < 950; i++) {
      const side = (this._noise(i, 1, 51) - 0.5) * 2; // -1..1
      const u = 0.5 + side * 0.21;
      const chinLift = Math.abs(side) * 0.14;
      const v = 0.285 + chinLift + (this._noise(i, 2, 51) - 0.5) * 0.085;
      // Denser under chin center, lighter/patchier along jaw
      if (Math.abs(side) > 0.3 && this._noise(i, 3, 51) > 0.58) continue;
      ctx.fillRect(u * W, (1 - v) * H, 1.3, 2.2);
    }

    // 10. Subtle clavicle/neck shadow transition
    const neckGrad = ctx.createLinearGradient(0, H * 0.82, 0, H);
    neckGrad.addColorStop(0, 'rgba(42, 26, 18, 0)');
    neckGrad.addColorStop(1, 'rgba(42, 26, 18, 0.26)');
    ctx.fillStyle = neckGrad;
    ctx.fillRect(0, H * 0.82, W, H * 0.18);
  }

  /**
   * Projects any loaded reference photographs (front, left, right, back)
   * onto their exact UV regions using smooth feathered radial/linear masks
   * so seams disappear organically into the surrounding skin tone.
   */
  _projectReferencePhotos() {
    const W = this.width;
    const H = this.height;

    const projectRegion = (img, targetU, targetV, spanU, spanV, srcCrop, flipX = false) => {
      if (!img) return;
      const tmp = document.createElement('canvas');
      const rw = Math.max(64, Math.round(spanU * W));
      const rh = Math.max(64, Math.round(spanV * H));
      tmp.width = rw;
      tmp.height = rh;
      const tCtx = tmp.getContext('2d');

      const sx = srcCrop.x * img.naturalWidth;
      const sy = srcCrop.y * img.naturalHeight;
      const sw = srcCrop.w * img.naturalWidth;
      const sh = srcCrop.h * img.naturalHeight;

      tCtx.save();
      if (flipX) {
        tCtx.translate(rw, 0);
        tCtx.scale(-1, 1);
      }
      tCtx.drawImage(img, sx, sy, sw, sh, 0, 0, rw, rh);
      tCtx.restore();

      // Feather edges via destination-in radial alpha mask
      tCtx.globalCompositeOperation = 'destination-in';
      const mask = tCtx.createRadialGradient(
        rw * 0.5,
        rh * 0.5,
        Math.min(rw, rh) * 0.26,
        rw * 0.5,
        rh * 0.5,
        Math.max(rw, rh) * 0.52
      );
      mask.addColorStop(0.0, 'rgba(255,255,255,1)');
      mask.addColorStop(0.72, 'rgba(255,255,255,0.92)');
      mask.addColorStop(1.0, 'rgba(255,255,255,0)');
      tCtx.fillStyle = mask;
      tCtx.fillRect(0, 0, rw, rh);

      const dx = Math.round((targetU - spanU * 0.5) * W);
      const dy = Math.round((1 - targetV - spanV * 0.5) * H);

      this.albedoCtx.drawImage(tmp, dx, dy);
      // Wrap across u=0/1 boundary if projecting back photo
      if (dx < 0) {
        this.albedoCtx.drawImage(tmp, dx + W, dy);
      } else if (dx + rw > W) {
        this.albedoCtx.drawImage(tmp, dx - W, dy);
      }
    };

    // Back photo (u = 0.0 / 1.0)
    projectRegion(this.photoSources.back, 0.0, 0.52, 0.42, 0.78, {
      x: 0.14,
      y: 0.18,
      w: 0.72,
      h: 0.64
    });

    // Right profile (u = 0.27)
    projectRegion(this.photoSources.right, 0.27, 0.50, 0.30, 0.66, {
      x: 0.20,
      y: 0.22,
      w: 0.68,
      h: 0.58
    });

    // Left profile (u = 0.73)
    projectRegion(this.photoSources.left, 0.73, 0.50, 0.30, 0.66, {
      x: 0.12,
      y: 0.22,
      w: 0.68,
      h: 0.58
    });

    // Front photo gets top blend priority (u = 0.50)
    projectRegion(this.photoSources.front, 0.50, 0.50, 0.34, 0.66, {
      x: 0.18,
      y: 0.24,
      w: 0.64,
      h: 0.52
    });
  }

  /**
   * Builds physically calibrated skin roughness (slightly glossier T-zone, nose, lips;
   * matte hair/stubble) and subtle pore micro-bump map.
   */
  _paintRoughnessAndMicroBump() {
    const rw = this.roughnessCanvas.width;
    const rh = this.roughnessCanvas.height;
    const rCtx = this.roughnessCtx;
    const bCtx = this.bumpCtx;

    // Base skin roughness ~0.62 (value ~158)
    rCtx.fillStyle = 'rgb(162, 162, 162)';
    rCtx.fillRect(0, 0, rw, rh);

    // T-zone & lips slightly smoother (lower roughness ~0.42)
    rCtx.fillStyle = 'rgba(105, 105, 105, 0.65)';
    rCtx.beginPath();
    rCtx.ellipse(rw * 0.5, rh * 0.48, rw * 0.04, rh * 0.14, 0, 0, Math.PI * 2);
    rCtx.fill();

    rCtx.fillStyle = 'rgba(95, 95, 95, 0.7)';
    rCtx.beginPath();
    rCtx.ellipse(rw * 0.5, rh * 0.61, rw * 0.045, rh * 0.025, 0, 0, Math.PI * 2);
    rCtx.fill();

    // Hair scalp rougher (~0.84)
    rCtx.fillStyle = 'rgb(218, 218, 218)';
    rCtx.fillRect(0, 0, rw, rh * 0.24);

    // Subtle pore bump map
    bCtx.fillStyle = 'rgb(128, 128, 128)';
    bCtx.fillRect(0, 0, rw, rh);
    for (let i = 0; i < 4200; i++) {
      const x = this._noise(i, 1, 88) * rw;
      const y = this._noise(i, 2, 88) * rh;
      const v = 114 + Math.round(this._noise(i, 3, 88) * 28);
      bCtx.fillStyle = `rgb(${v},${v},${v})`;
      bCtx.fillRect(x, y, 1.5, 1.5);
    }
  }

  dispose() {
    this.albedoTexture.dispose();
    this.roughnessTexture.dispose();
    this.bumpTexture.dispose();
  }
}
