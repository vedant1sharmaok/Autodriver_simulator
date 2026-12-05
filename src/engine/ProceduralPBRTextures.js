import * as THREE from 'three';

/**
 * Generates realistic, tileable PBR texture sets (albedo, roughness, bump)
 * on offscreen HTML5 canvases whenever external Poly Haven JPG packs are not
 * mounted in /public/assets/textures/polyhaven/.
 *
 * All textures follow muted, physically plausible Delhi material reflectance
 * values to avoid cartoon saturation.
 */
export class ProceduralPBRTextures {
  constructor(assetManager) {
    this.assetManager = assetManager;
    /** @type {Map<string, { map: THREE.Texture, roughnessMap?: THREE.Texture, bumpMap?: THREE.Texture, normalMap?: THREE.Texture }>} */
    this.sets = new Map();
  }

  _seededNoise(x, y, seed) {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  _createCanvas(size) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    return canvas;
  }

  _wrapTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 8;
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Weathered Delhi bitumen asphalt with aggregate speckle, tire wear tracks,
   * fine micro-cracks, and corresponding roughness/bump maps for wet-road rain response.
   */
  getAsphaltSet(repeatX = 1, repeatY = 1) {
    const key = `asphalt_${repeatX}_${repeatY}`;
    if (this.sets.has(key)) return this.sets.get(key);

    const extMap = this.assetManager?.getTexture('asphaltColor');
    const extNormal = this.assetManager?.getTexture('asphaltNormal');
    if (extMap) {
      const map = extMap.clone();
      map.repeat.set(repeatX, repeatY);
      map.needsUpdate = true;
      const set = { map };
      if (extNormal) {
        const normalMap = extNormal.clone();
        normalMap.repeat.set(repeatX, repeatY);
        normalMap.needsUpdate = true;
        set.normalMap = normalMap;
      }
      this.sets.set(key, set);
      return set;
    }

    const size = 512;
    const colorCanvas = this._createCanvas(size);
    const roughCanvas = this._createCanvas(size);
    const bumpCanvas = this._createCanvas(size);

    const cCtx = colorCanvas.getContext('2d');
    const rCtx = roughCanvas.getContext('2d');
    const bCtx = bumpCanvas.getContext('2d');

    const cImg = cCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      // Subtle longitudinal tire polishing bands
      const laneBand =
        Math.exp(-Math.pow((y / size - 0.28) * 9, 2)) +
        Math.exp(-Math.pow((y / size - 0.72) * 9, 2));

      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const fine = this._seededNoise(x, y, 11);
        const med = this._seededNoise(Math.floor(x / 4), Math.floor(y / 4), 23);
        const dusty = this._seededNoise(Math.floor(x / 16), Math.floor(y / 16), 37);

        // Realistic dark grey bitumen with warm Delhi roadside dust
        const base = 44 + fine * 20 + med * 12 + dusty * 10 - laneBand * 7;
        const dustWarmth = dusty * 7;

        cImg.data[idx] = Math.min(255, Math.max(20, base + dustWarmth));
        cImg.data[idx + 1] = Math.min(255, Math.max(20, base + dustWarmth * 0.65));
        cImg.data[idx + 2] = Math.min(255, Math.max(20, base + 2));
        cImg.data[idx + 3] = 255;

        // Roughness: tire tracks slightly smoother (darker), aggregate rougher (lighter)
        const roughVal = Math.min(255, Math.max(90, 215 - laneBand * 35 + (fine - 0.5) * 40));
        rImg.data[idx] = roughVal;
        rImg.data[idx + 1] = roughVal;
        rImg.data[idx + 2] = roughVal;
        rImg.data[idx + 3] = 255;

        const bumpVal = Math.min(255, Math.max(0, 110 + fine * 95 + med * 40));
        bImg.data[idx] = bumpVal;
        bImg.data[idx + 1] = bumpVal;
        bImg.data[idx + 2] = bumpVal;
        bImg.data[idx + 3] = 255;
      }
    }

    cCtx.putImageData(cImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);

    // Subtle tar repair seams
    cCtx.strokeStyle = 'rgba(22, 22, 24, 0.55)';
    cCtx.lineWidth = 2;
    rCtx.strokeStyle = 'rgb(110, 110, 110)';
    rCtx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const startX = this._seededNoise(i, 1, 91) * size;
      const startY = this._seededNoise(i, 2, 91) * size;
      cCtx.beginPath();
      rCtx.beginPath();
      cCtx.moveTo(startX, startY);
      rCtx.moveTo(startX, startY);
      let cx = startX;
      let cy = startY;
      for (let s = 0; s < 5; s++) {
        cx += (this._seededNoise(i, s + 5, 99) - 0.5) * 70;
        cy += (this._seededNoise(i, s + 15, 99) - 0.5) * 70;
        cCtx.lineTo(cx, cy);
        rCtx.lineTo(cx, cy);
      }
      cCtx.stroke();
      rCtx.stroke();
    }

    const set = {
      map: this._wrapTexture(colorCanvas, repeatX, repeatY, true),
      roughnessMap: this._wrapTexture(roughCanvas, repeatX, repeatY, false),
      bumpMap: this._wrapTexture(bumpCanvas, repeatX, repeatY, false)
    };
    this.sets.set(key, set);
    return set;
  }

  /**
   * Agra / Dholpur Red & Buff Sandstone (Red Fort, India Gate, Lutyens' Delhi).
   */
  getSandstoneSet(variant = 'red', repeatX = 2, repeatY = 2) {
    const key = `sandstone_${variant}_${repeatX}_${repeatY}`;
    if (this.sets.has(key)) return this.sets.get(key);

    if (variant === 'red') {
      const ext = this.assetManager?.getTexture('sandstoneColor');
      if (ext) {
        const map = ext.clone();
        map.repeat.set(repeatX, repeatY);
        map.needsUpdate = true;
        const set = { map };
        this.sets.set(key, set);
        return set;
      }
    }

    const size = 512;
    const colorCanvas = this._createCanvas(size);
    const bumpCanvas = this._createCanvas(size);
    const cCtx = colorCanvas.getContext('2d');
    const bCtx = bumpCanvas.getContext('2d');

    const baseRGB = variant === 'buff' ? [194, 165, 126] : [148, 76, 58];
    cCtx.fillStyle = `rgb(${baseRGB[0]}, ${baseRGB[1]}, ${baseRGB[2]})`;
    cCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = 'rgb(140, 140, 140)';
    bCtx.fillRect(0, 0, size, size);

    // Ashlar masonry courses
    const rows = 8;
    const cols = 4;
    const rowH = size / rows;
    const colW = size / cols;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const bx = c * colW + offset;
        const by = r * rowH;
        const n = this._seededNoise(c + 10, r + 20, variant === 'buff' ? 5 : 19);
        const shade = (n - 0.5) * 24;
        cCtx.fillStyle = `rgb(${Math.round(baseRGB[0] + shade)}, ${Math.round(baseRGB[1] + shade * 0.85)}, ${Math.round(baseRGB[2] + shade * 0.75)})`;
        cCtx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);

        bCtx.fillStyle = `rgb(${Math.round(150 + shade)}, ${Math.round(150 + shade)}, ${Math.round(150 + shade)})`;
        bCtx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);
      }
    }

    // Subtle sedimentary grain & monsoon weathering streaks
    for (let i = 0; i < 3200; i++) {
      const gx = this._seededNoise(i, 1, 41) * size;
      const gy = this._seededNoise(i, 2, 41) * size;
      const alpha = 0.04 + this._seededNoise(i, 3, 41) * 0.08;
      cCtx.fillStyle = i % 3 === 0 ? `rgba(45, 28, 22, ${alpha})` : `rgba(235, 215, 190, ${alpha * 0.6})`;
      cCtx.fillRect(gx, gy, 3, 2);
    }

    const set = {
      map: this._wrapTexture(colorCanvas, repeatX, repeatY, true),
      bumpMap: this._wrapTexture(bumpCanvas, repeatX, repeatY, false)
    };
    this.sets.set(key, set);
    return set;
  }

  /**
   * Weathered Delhi plaster/stucco for Connaught Place colonnades, Paharganj,
   * Chandni Chowk havelis, and residential DDA colonies.
   */
  getPlasterSet(tintHex = '#ddd6c8', repeatX = 2, repeatY = 2) {
    const key = `plaster_${tintHex}_${repeatX}_${repeatY}`;
    if (this.sets.has(key)) return this.sets.get(key);

    const size = 256;
    const colorCanvas = this._createCanvas(size);
    const bumpCanvas = this._createCanvas(size);
    const cCtx = colorCanvas.getContext('2d');
    const bCtx = bumpCanvas.getContext('2d');

    cCtx.fillStyle = tintHex;
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(128,128,128)';
    bCtx.fillRect(0, 0, size, size);

    // Stucco mottling & monsoon dampness gradient near base
    const dampGrad = cCtx.createLinearGradient(0, size * 0.68, 0, size);
    dampGrad.addColorStop(0, 'rgba(62, 56, 48, 0)');
    dampGrad.addColorStop(1, 'rgba(58, 52, 44, 0.24)');
    cCtx.fillStyle = dampGrad;
    cCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1800; i++) {
      const px = this._seededNoise(i, 4, 67) * size;
      const py = this._seededNoise(i, 8, 67) * size;
      const rad = 1 + this._seededNoise(i, 12, 67) * 3;
      cCtx.fillStyle = i % 2 === 0 ? 'rgba(60, 54, 46, 0.045)' : 'rgba(255, 252, 245, 0.04)';
      cCtx.fillRect(px, py, rad, rad);

      const bv = i % 2 === 0 ? 115 : 142;
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(px, py, rad, rad);
    }

    const set = {
      map: this._wrapTexture(colorCanvas, repeatX, repeatY, true),
      bumpMap: this._wrapTexture(bumpCanvas, repeatX, repeatY, false)
    };
    this.sets.set(key, set);
    return set;
  }

  /**
   * Interlocking concrete footpath tiles & Delhi yellow-black painted roadside kerbs.
   */
  getFootpathSet(repeatX = 4, repeatY = 4) {
    const key = `footpath_${repeatX}_${repeatY}`;
    if (this.sets.has(key)) return this.sets.get(key);

    const size = 256;
    const colorCanvas = this._createCanvas(size);
    const bumpCanvas = this._createCanvas(size);
    const cCtx = colorCanvas.getContext('2d');
    const bCtx = bumpCanvas.getContext('2d');

    cCtx.fillStyle = '#9a958b';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(110,110,110)';
    bCtx.fillRect(0, 0, size, size);

    const tile = 32;
    for (let y = 0; y < size; y += tile) {
      for (let x = 0; x < size; x += tile) {
        const n = this._seededNoise(x, y, 107);
        const shade = Math.round(138 + n * 24);
        cCtx.fillStyle = `rgb(${shade + 5}, ${shade + 2}, ${shade - 4})`;
        cCtx.fillRect(x + 2, y + 2, tile - 4, tile - 4);

        bCtx.fillStyle = 'rgb(165,165,165)';
        bCtx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      }
    }

    const set = {
      map: this._wrapTexture(colorCanvas, repeatX, repeatY, true),
      bumpMap: this._wrapTexture(bumpCanvas, repeatX, repeatY, false)
    };
    this.sets.set(key, set);
    return set;
  }

  dispose() {
    for (const set of this.sets.values()) {
      set.map?.dispose();
      set.roughnessMap?.dispose();
      set.bumpMap?.dispose();
      set.normalMap?.dispose();
    }
    this.sets.clear();
  }
}
