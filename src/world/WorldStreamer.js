import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { DELHI_LANDMARKS, DELHI_SERVICES } from './DelhiGeoData.js';

/**
 * Modular Spatial Chunk Streamer for Delhi Open World.
 *
 * Divides Delhi into 450m × 450m chunks and streams neighborhood buildings,
 * Indian shopfronts with Hindi/English signboards, roadside fruit/chai stalls,
 * Delhi Neem/Ashoka boulevard trees, parked roadside scooters/cars, overhead
 * electricity poles/wires, construction barriers, and Rapier3D building colliders
 * strictly within `activeChunkRadius` around the player.
 *
 * Automatically ingests real OpenStreetMap building footprints from
 * `public/assets/geo/delhi_central_osm.json` if generated via `npm run fetch:delhi-osm`,
 * and seamlessly fills remaining street frontages with deterministic district-accurate
 * Delhi architecture so the city always feels alive and dense.
 */
export class WorldStreamer {
  constructor({ scene, physicsWorld, roadNetwork, pbrTextures, assetManager, cameraRig }) {
    this.scene = scene;
    this.physics = physicsWorld;
    this.roadNetwork = roadNetwork;
    this.pbrTextures = pbrTextures;
    this.assetManager = assetManager;
    this.cameraRig = cameraRig;

    this.chunkSize = CONFIG.WORLD_GEO.chunkSizeMeters;
    this.activeRadius = CONFIG.WORLD_GEO.activeChunkRadius;

    this.root = new THREE.Group();
    this.root.name = 'DelhiWorldChunks';
    this.scene.add(this.root);

    /** @type {Map<string, { group: THREE.Group, colliders: any[], camMeshes: THREE.Object3D[], geometries: THREE.BufferGeometry[] }>} */
    this.activeChunks = new Map();
    this._lastChunkKey = '';

    // Optional external OpenStreetMap footprints indexed by chunk key
    /** @type {Map<string, Array<any>>} */
    this.osmBuildingsByChunk = new Map();
    this._indexExternalOSMBuildings();

    this._sharedMaterials = [];
    this._sharedTextures = [];
    this._sharedGeoms = {};
    this._initSharedResources();
  }

  _hash2D(a, b, seed = 1) {
    const n = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  _chunkCoords(x, z) {
    return {
      cx: Math.floor(x / this.chunkSize),
      cz: Math.floor(z / this.chunkSize)
    };
  }

  _indexExternalOSMBuildings() {
    const osm = this.assetManager?.jsonCache?.get('delhiOsm');
    if (!osm || !Array.isArray(osm.buildings)) return;
    for (const b of osm.buildings) {
      const { cx, cz } = this._chunkCoords(b.x, b.z);
      const key = `${cx},${cz}`;
      if (!this.osmBuildingsByChunk.has(key)) {
        this.osmBuildingsByChunk.set(key, []);
      }
      this.osmBuildingsByChunk.get(key).push(b);
    }
  }

  _createFacadeTexture(baseHex, accentHex, shopTitle, isBazaar = false) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext('2d');

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 512);

    // Subtle monsoon damp weathering & concrete joints
    for (let y = 0; y < 512; y += 84) {
      ctx.fillStyle = 'rgba(42, 36, 30, 0.14)';
      ctx.fillRect(0, y, 256, 4);
    }

    // Upper floor realistic Indian recessed windows with sunshades (chhajjas) & AC outdoor units
    for (let floor = 0; floor < 4; floor++) {
      const fy = 26 + floor * 92;
      for (let col = 0; col < 3; col++) {
        const fx = 22 + col * 78;
        // Concrete sunshade lintel
        ctx.fillStyle = 'rgba(48, 44, 40, 0.42)';
        ctx.fillRect(fx - 4, fy - 7, 56, 7);
        // Window glass
        ctx.fillStyle = '#25313d';
        ctx.fillRect(fx, fy, 48, 48);
        // Window grille bars
        ctx.strokeStyle = 'rgba(210, 210, 200, 0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(fx, fy, 48, 48);
        ctx.beginPath();
        ctx.moveTo(fx + 24, fy);
        ctx.lineTo(fx + 24, fy + 48);
        ctx.stroke();

        // Occasional white Split-AC outdoor unit
        if ((floor + col) % 3 === 0) {
          ctx.fillStyle = '#d8dad5';
          ctx.fillRect(fx + 32, fy + 52, 22, 14);
          ctx.fillStyle = '#40454a';
          ctx.beginPath();
          ctx.arc(fx + 40, fy + 59, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Ground floor Indian shopfront shutter & vibrant Hindi/English signboard
    ctx.fillStyle = accentHex;
    ctx.fillRect(8, 396, 240, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px "Noto Sans Devanagari", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(shopTitle, 128, 423);

    // Rolled metal shop shutter or open market storefront
    ctx.fillStyle = isBazaar ? '#3a2d24' : '#57606a';
    ctx.fillRect(16, 444, 224, 66);
    ctx.strokeStyle = 'rgba(20, 22, 25, 0.45)';
    for (let sy = 450; sy < 510; sy += 7) {
      ctx.beginPath();
      ctx.moveTo(16, sy);
      ctx.lineTo(240, sy);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this._sharedTextures.push(tex);
    return tex;
  }

  _initSharedResources() {
    const shopSignVariants = [
      { bg: '#d7ccb8', acc: '#a62626', title: 'शर्मा स्वीट्स & चाट', bazaar: true },
      { bg: '#cfc4b4', acc: '#1d4f8c', title: 'गुप्ता मेडिकल स्टोर', bazaar: false },
      { bg: '#dfd6c5', acc: '#1d6e3f', title: 'दिल्ली चाय & स्नैक्स', bazaar: true },
      { bg: '#c8b8a4', acc: '#8c3b1e', title: 'अग्रवाल इलेक्ट्रॉनिक्स', bazaar: false },
      { bg: '#dad2c4', acc: '#2b476b', title: 'राजू मोबाइल रिपेयर', bazaar: true },
      { bg: '#d2c2ac', acc: '#7a2548', title: 'चांदनी साड़ी एम्पोरियम', bazaar: true }
    ];

    this.buildingMaterials = shopSignVariants.map((s) => {
      const m = new THREE.MeshStandardMaterial({
        map: this._createFacadeTexture(s.bg, s.acc, s.title, s.bazaar),
        roughness: 0.86,
        metalness: 0.04
      });
      this._sharedMaterials.push(m);
      return m;
    });

    this.roofMat = new THREE.MeshStandardMaterial({ color: 0x7b756a, roughness: 0.92 });
    this.waterTankMat = new THREE.MeshStandardMaterial({ color: 0x1e2429, roughness: 0.6 });
    this.trunkMat = new THREE.MeshStandardMaterial({ color: 0x523f30, roughness: 0.95 });
    this.foliageMat = new THREE.MeshStandardMaterial({ color: 0x35542c, roughness: 0.88 });
    this.tarpBlueMat = new THREE.MeshStandardMaterial({ color: 0x1f5c99, roughness: 0.82, side: THREE.DoubleSide });
    this.tarpOrangeMat = new THREE.MeshStandardMaterial({ color: 0xc96224, roughness: 0.82, side: THREE.DoubleSide });
    this.barrierMat = new THREE.MeshStandardMaterial({ color: 0xd9a11e, roughness: 0.55 });
    this.wireMat = new THREE.LineBasicMaterial({ color: 0x1a1c1e, transparent: true, opacity: 0.65 });

    this._sharedMaterials.push(
      this.roofMat,
      this.waterTankMat,
      this.trunkMat,
      this.foliageMat,
      this.tarpBlueMat,
      this.tarpOrangeMat,
      this.barrierMat,
      this.wireMat
    );

    this._sharedGeoms = {
      unitBox: new THREE.BoxGeometry(1, 1, 1),
      waterTank: new THREE.CylinderGeometry(0.65, 0.65, 1.35, 10),
      trunk: new THREE.CylinderGeometry(0.18, 0.34, 4.2, 8),
      canopyA: new THREE.DodecahedronGeometry(2.6, 1),
      canopyB: new THREE.DodecahedronGeometry(1.9, 1),
      stallBase: new THREE.BoxGeometry(2.6, 0.95, 1.4),
      stallRoof: new THREE.PlaneGeometry(3.0, 2.0),
      barrier: new THREE.BoxGeometry(2.2, 0.95, 0.32)
    };
  }

  /**
   * Checks whether a candidate building coordinate clears all roads, landmarks,
   * and CNG/garage service pads.
   */
  _isClearOfProtectedZones(x, z, halfExtent) {
    // 1. Keep clear of all Delhi landmarks
    for (const lm of DELHI_LANDMARKS) {
      if (Math.hypot(x - lm.x, z - lm.z) < lm.radius + halfExtent + 8) {
        return false;
      }
    }
    // 2. Keep clear of CNG pumps & repair garages
    for (const svc of DELHI_SERVICES) {
      if (Math.hypot(x - svc.x, z - svc.z) < 20 + halfExtent) {
        return false;
      }
    }
    // 3. Keep clear of all road asphalt & footpaths
    const nearRoad = this.roadNetwork.getNearestRoadPoint(x, z);
    if (nearRoad && nearRoad.dist < nearRoad.edge.width * 0.5 + 4.8 + halfExtent) {
      return false;
    }
    return true;
  }

  _buildChunk(cx, cz) {
    const key = `${cx},${cz}`;
    const group = new THREE.Group();
    group.name = `DelhiChunk_${key}`;

    const colliders = [];
    const camMeshes = [];
    const geometries = [];

    const minX = cx * this.chunkSize;
    const minZ = cz * this.chunkSize;
    const maxX = minX + this.chunkSize;
    const maxZ = minZ + this.chunkSize;

    const district = this.roadNetwork.getDistrictAt(minX + this.chunkSize * 0.5, minZ + this.chunkSize * 0.5);
    const placedBuildings = [];

    // 1. Place any loaded OpenStreetMap real building footprints for this chunk first
    const osmList = this.osmBuildingsByChunk.get(key) || [];
    for (const b of osmList) {
      if (placedBuildings.length >= 42) break;
      const half = Math.max(b.w, b.d) * 0.5;
      if (!this._isClearOfProtectedZones(b.x, b.z, half)) continue;
      placedBuildings.push({ x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, yaw: 0 });
    }

    // 2. Fill roadside urban frontages deterministically along Delhi streets inside this chunk
    const step = district.style === 'OLD_DELHI_BAZAAR' || district.style === 'BAZAAR_STATION' ? 24 : 32;
    const treePositions = [];
    const stallPositions = [];
    const wireAnchors = [];

    for (const edge of this.roadNetwork.edges) {
      const segCount = Math.floor(edge.length / step);
      for (let i = 1; i < segCount; i++) {
        const dist = i * step;
        const rx = edge.ax + edge.dirX * dist;
        const rz = edge.az + edge.dirZ * dist;
        if (rx < minX || rx >= maxX || rz < minZ || rz >= maxZ) continue;

        for (const side of [-1, 1]) {
          const seed = this._hash2D(Math.round(rx), Math.round(rz), side + 5);
          const perpX = edge.dirZ * side;
          const perpZ = -edge.dirX * side;

          // Delhi Neem / Ashoka tree along boulevard footpath
          if (seed > 0.36 && treePositions.length < 55) {
            const tx = rx + perpX * (edge.width * 0.5 + 2.4);
            const tz = rz + perpZ * (edge.width * 0.5 + 2.4);
            treePositions.push({ x: tx, z: tz, scale: 0.78 + seed * 0.55 });
          }

          // Roadside Indian chai / fruit / snack vendor stall in market/bazaar streets
          if (
            (edge.type === 'BAZAAR' || district.density > 0.75) &&
            seed < 0.24 &&
            stallPositions.length < 18
          ) {
            const sx = rx + perpX * (edge.width * 0.5 + 2.8);
            const sz = rz + perpZ * (edge.width * 0.5 + 2.8);
            stallPositions.push({ x: sx, z: sz, yaw: edge.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2), orange: seed < 0.12 });
          }

          // Overhead Old Delhi electrical wires between street poles
          if (edge.type === 'BAZAAR' && side === 1 && wireAnchors.length < 24) {
            wireAnchors.push(
              new THREE.Vector3(rx + perpX * (edge.width * 0.5 + 1.1), 6.9, rz + perpZ * (edge.width * 0.5 + 1.1))
            );
          }

          // Multi-storey Delhi building behind footpath
          if (placedBuildings.length >= 44) continue;
          if (seed > district.density) continue;

          const w = 10 + this._hash2D(rx, rz, 11 + side) * 11;
          const d = 10 + this._hash2D(rx, rz, 17 + side) * 10;
          const baseFloors = district.style === 'SOUTH_DELHI_MODERN' ? 5 : district.style === 'LUTYENS_HERITAGE' ? 2 : 3;
          const floors = baseFloors + Math.floor(this._hash2D(rx, rz, 23 + side) * 3);
          const h = floors * 3.45;

          const bx = rx + perpX * (edge.width * 0.5 + 5.2 + d * 0.5);
          const bz = rz + perpZ * (edge.width * 0.5 + 5.2 + d * 0.5);

          if (!this._isClearOfProtectedZones(bx, bz, Math.max(w, d) * 0.5)) continue;

          // Avoid overlapping previously placed buildings in this chunk
          let overlaps = false;
          for (const prev of placedBuildings) {
            if (Math.hypot(bx - prev.x, bz - prev.z) < (Math.max(w, d) + Math.max(prev.w, prev.d)) * 0.52) {
              overlaps = true;
              break;
            }
          }
          if (overlaps) continue;

          placedBuildings.push({ x: bx, z: bz, w, d, h, yaw: edge.yaw });
        }
      }
    }

    // 3. Instantiate Building Meshes + Rooftop Sintex Water Tanks + Rapier3D Colliders
    for (let i = 0; i < placedBuildings.length; i++) {
      const b = placedBuildings[i];
      const matIdx = Math.floor(this._hash2D(b.x, b.z, 41) * this.buildingMaterials.length);
      const bMesh = new THREE.Mesh(this._sharedGeoms.unitBox, this.buildingMaterials[matIdx]);
      bMesh.position.set(b.x, b.h * 0.5, b.z);
      bMesh.scale.set(b.w, b.h, b.d);
      bMesh.rotation.y = b.yaw;
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      group.add(bMesh);
      camMeshes.push(bMesh);
      this.cameraRig?.addCollisionMesh(bMesh);

      // Parapet roof slab + quintessential Delhi black rooftop Sintex water tank
      const roof = new THREE.Mesh(this._sharedGeoms.unitBox, this.roofMat);
      roof.position.set(b.x, b.h + 0.3, b.z);
      roof.scale.set(b.w + 0.3, 0.6, b.d + 0.3);
      roof.rotation.y = b.yaw;
      group.add(roof);

      if (i % 2 === 0) {
        const tank = new THREE.Mesh(this._sharedGeoms.waterTank, this.waterTankMat);
        tank.position.set(b.x + 1.4, b.h + 1.25, b.z - 1.1);
        group.add(tank);
      }

      colliders.push(
        this.physics.createStaticBox(b.x, b.h * 0.5, b.z, b.w * 0.5, b.h * 0.5, b.d * 0.5, {
          yawRad: b.yaw,
          type: 'building',
          label: `${district.name} Building`
        })
      );
    }

    // 4. Instanced Delhi Neem/Ashoka Trees (3 draw calls per chunk)
    if (treePositions.length > 0) {
      const instTrunks = new THREE.InstancedMesh(this._sharedGeoms.trunk, this.trunkMat, treePositions.length);
      const instCanopyA = new THREE.InstancedMesh(this._sharedGeoms.canopyA, this.foliageMat, treePositions.length);
      const instCanopyB = new THREE.InstancedMesh(this._sharedGeoms.canopyB, this.foliageMat, treePositions.length);
      const d = new THREE.Object3D();

      for (let i = 0; i < treePositions.length; i++) {
        const tp = treePositions[i];
        d.position.set(tp.x, 2.1 * tp.scale, tp.z);
        d.scale.setScalar(tp.scale);
        d.rotation.set(0, i * 0.9, 0);
        d.updateMatrix();
        instTrunks.setMatrixAt(i, d.matrix);

        d.position.set(tp.x, 4.9 * tp.scale, tp.z);
        d.scale.set(tp.scale * 1.1, tp.scale * 0.85, tp.scale * 1.1);
        d.updateMatrix();
        instCanopyA.setMatrixAt(i, d.matrix);

        d.position.set(tp.x + 0.9 * tp.scale, 5.7 * tp.scale, tp.z - 0.6 * tp.scale);
        d.scale.setScalar(tp.scale * 0.85);
        d.updateMatrix();
        instCanopyB.setMatrixAt(i, d.matrix);
      }
      instTrunks.castShadow = true;
      instCanopyA.castShadow = true;
      group.add(instTrunks, instCanopyA, instCanopyB);
    }

    // 5. Roadside Indian Vendor Stalls (Tarpaulin awnings)
    for (const st of stallPositions) {
      const sGroup = new THREE.Group();
      sGroup.position.set(st.x, 0, st.z);
      sGroup.rotation.y = st.yaw;

      const base = new THREE.Mesh(this._sharedGeoms.stallBase, this.roofMat);
      base.position.y = 0.55;
      base.castShadow = true;
      sGroup.add(base);

      const canopy = new THREE.Mesh(this._sharedGeoms.stallRoof, st.orange ? this.tarpOrangeMat : this.tarpBlueMat);
      canopy.position.set(0, 2.35, 0);
      canopy.rotation.x = -Math.PI / 2 + 0.16;
      sGroup.add(canopy);
      group.add(sGroup);
    }

    // 6. Sagging Overhead Old Delhi Electrical Cables
    if (wireAnchors.length >= 2) {
      const wirePts = [];
      for (let i = 0; i < wireAnchors.length - 1; i++) {
        const a = wireAnchors[i];
        const b = wireAnchors[i + 1];
        if (a.distanceTo(b) > 42) continue;
        const mid = a.clone().lerp(b, 0.5);
        mid.y -= 0.75; // Realistic catenary sag
        wirePts.push(a, mid, mid, b);
      }
      if (wirePts.length > 0) {
        const wGeom = new THREE.BufferGeometry().setFromPoints(wirePts);
        geometries.push(wGeom);
        group.add(new THREE.LineSegments(wGeom, this.wireMat));
      }
    }

    // 7. Occasional Delhi Metro / PWD Construction Barrier beside arterial roads
    if ((Math.abs(cx + cz) % 3) === 1 && placedBuildings.length > 0) {
      const ref = placedBuildings[0];
      const bar = new THREE.Mesh(this._sharedGeoms.barrier, this.barrierMat);
      bar.position.set(ref.x * 0.96, 0.48, ref.z * 0.96);
      bar.castShadow = true;
      group.add(bar);
    }

    this.root.add(group);
    this.activeChunks.set(key, { group, colliders, camMeshes, geometries });
  }

  _unloadChunk(key) {
    const chunk = this.activeChunks.get(key);
    if (!chunk) return;
    for (const c of chunk.colliders) this.physics.removeCollider(c);
    for (const m of chunk.camMeshes) this.cameraRig?.removeCollisionMesh(m);
    for (const g of chunk.geometries) g.dispose();
    this.root.remove(chunk.group);
    this.activeChunks.delete(key);
  }

  update(_dt, focusPos) {
    if (!focusPos) return;
    const { cx, cz } = this._chunkCoords(focusPos.x, focusPos.z);
    const centerKey = `${cx},${cz}`;
    if (centerKey === this._lastChunkKey && this.activeChunks.size > 0) return;
    this._lastChunkKey = centerKey;

    const needed = new Set();
    for (let dx = -this.activeRadius; dx <= this.activeRadius; dx++) {
      for (let dz = -this.activeRadius; dz <= this.activeRadius; dz++) {
        const key = `${cx + dx},${cz + dz}`;
        needed.add(key);
        if (!this.activeChunks.has(key)) {
          this._buildChunk(cx + dx, cz + dz);
        }
      }
    }

    for (const key of Array.from(this.activeChunks.keys())) {
      if (!needed.has(key)) {
        this._unloadChunk(key);
      }
    }
  }

  dispose() {
    for (const key of Array.from(this.activeChunks.keys())) {
      this._unloadChunk(key);
    }
    for (const g of Object.values(this._sharedGeoms)) g.dispose();
    for (const m of this._sharedMaterials) m.dispose();
    for (const t of this._sharedTextures) t.dispose();
    this.scene.remove(this.root);
  }
}
