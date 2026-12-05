import * as THREE from 'three';
import { EVENTS } from '../core/EventBus.js';

/**
 * Persistent Structural Vehicle Damage & Deformation System.
 *
 * Implements real, lasting visual and mechanical damage on the Bajaj RE CNG Auto-Rickshaw:
 *  - Vertex-level 3D mesh crumpling & denting localized to the exact impacted zone
 *    (`front`, `rear`, `left`, `right`, `roof`) with recomputed PBR normals
 *  - Zone-isolated paint scuffing, scratch darkening & clearcoat roughness wear
 *  - Multi-stage procedural spiderweb windscreen crack textures (Levels 1–3)
 *  - Rear engine bay overheating smoke/steam plumes when engine health drops below 50%
 *  - Mechanical handling degradation (steering alignment pull & chassis vibration when bent)
 *  - Full persistence across reloads via `StateStore` until repaired at a Delhi Bajaj Garage
 */
export class DamageSystem {
  constructor({ scene, autoModel, vehiclePhysics, stateStore, eventBus }) {
    this.scene = scene;
    this.autoModel = autoModel;
    this.vehiclePhysics = vehiclePhysics;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    // Clone per-zone materials so scratches & clearcoat wear stay localized to hit panels
    /** @type {Record<string, Array<{ mat: THREE.Material, baseColor: THREE.Color, baseRoughness: number, baseClearcoat: number }>>} */
    this.zoneMaterialRecords = {
      front: [],
      rear: [],
      left: [],
      right: [],
      roof: []
    };

    // Cached spiderweb crack textures for levels 1..3
    this._crackTextures = new Map();
    this._currentCrackLevel = 0;

    // Rear engine bay smoke particles (active when engineHealth < 50%)
    this._smokeParticles = [];
    this._smokeGroup = new THREE.Group();
    this._smokeGroup.name = 'AutoDamageSmoke';
    this.scene.add(this._smokeGroup);
    this._smokeSpawnTimer = 0;

    // Mechanical alignment bias (-1..+1) from bent front fork / side frame
    this.alignmentDrift = 0;
    this._vibrationTimer = 0;
    this._vibrationStrength = 0;

    // Scratch vectors
    this._vLocalImpact = new THREE.Vector3();
    this._vVert = new THREE.Vector3();
    this._vRest = new THREE.Vector3();
    this._vWorldSmokePos = new THREE.Vector3();

    this._isolateZoneMaterials();
    this._initSmokePool();
    this.restoreFromSavedState();
  }

  _isolateZoneMaterials() {
    const zones = this.autoModel.deformableZones || {};
    for (const [zone, meshes] of Object.entries(zones)) {
      if (!this.zoneMaterialRecords[zone]) {
        this.zoneMaterialRecords[zone] = [];
      }
      for (const mesh of meshes) {
        if (!mesh.material || Array.isArray(mesh.material)) continue;
        const cloned = mesh.material.clone();
        mesh.material = cloned;
        this.zoneMaterialRecords[zone].push({
          mat: cloned,
          baseColor: cloned.color ? cloned.color.clone() : new THREE.Color(0xffffff),
          baseRoughness: cloned.roughness ?? 0.4,
          baseClearcoat: cloned.clearcoat ?? 0.5
        });
      }
    }
  }

  _initSmokePool() {
    // Soft radial smoke puff texture
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(210, 212, 216, 0.72)');
    grad.addColorStop(0.55, 'rgba(130, 134, 140, 0.35)');
    grad.addColorStop(1, 'rgba(80, 82, 86, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    this._smokeTex = new THREE.CanvasTexture(c);
    this._smokeMatBase = new THREE.SpriteMaterial({
      map: this._smokeTex,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });

    for (let i = 0; i < 18; i++) {
      const mat = this._smokeMatBase.clone();
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this._smokeGroup.add(sprite);
      this._smokeParticles.push({
        sprite,
        mat,
        vel: new THREE.Vector3(),
        age: 0,
        life: 1.0,
        active: false
      });
    }
  }

  /**
   * Generates a realistic spiderweb tempered-glass windscreen fracture canvas
   * calibrated by severity level (1 = corner star crack, 2 = spreading spiderweb,
   * 3 = heavy shattered safety-glass network).
   */
  _getWindscreenCrackTexture(level) {
    const clamped = Math.min(3, Math.max(1, Math.round(level)));
    if (this._crackTextures.has(clamped)) {
      return this._crackTextures.get(clamped);
    }

    const W = 512;
    const H = 256;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    // Deterministic seeded helper so cracks look razor-sharp and repeatable
    const rand = (seed) => {
      const n = Math.sin(seed * 97.31 + clamped * 43.17) * 43758.5453;
      return n - Math.floor(n);
    };

    const drawImpactCluster = (cx, cy, maxRadius, rays, rings, seedOffset) => {
      // Frosted white stress epicenter
      const epic = ctx.createRadialGradient(cx, cy, 1, cx, cy, maxRadius * 0.24);
      epic.addColorStop(0, 'rgba(245, 250, 255, 0.85)');
      epic.addColorStop(0.45, 'rgba(220, 232, 240, 0.32)');
      epic.addColorStop(1, 'rgba(220, 232, 240, 0)');
      ctx.fillStyle = epic;
      ctx.beginPath();
      ctx.arc(cx, cy, maxRadius * 0.24, 0, Math.PI * 2);
      ctx.fill();

      const rayAngles = [];
      for (let i = 0; i < rays; i++) {
        const angle = (i / rays) * Math.PI * 2 + (rand(seedOffset + i) - 0.5) * 0.24;
        rayAngles.push(angle);
        const len = maxRadius * (0.58 + rand(seedOffset + i + 50) * 0.45);

        ctx.strokeStyle = 'rgba(242, 248, 255, 0.82)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        let px = cx;
        let py = cy;
        const steps = 6;
        for (let s = 1; s <= steps; s++) {
          const frac = s / steps;
          const jitter = (rand(seedOffset + i * 11 + s) - 0.5) * 14 * frac;
          px = cx + Math.cos(angle) * len * frac - Math.sin(angle) * jitter;
          py = cy + Math.sin(angle) * len * frac + Math.cos(angle) * jitter;
          ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Dark refractive glass edge next to bright crack line
        ctx.strokeStyle = 'rgba(30, 42, 52, 0.45)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(cx + 1, cy + 1);
        ctx.lineTo(px + 1, py + 1);
        ctx.stroke();
      }

      // Concentric cobweb stress rings bridging adjacent radial fractures
      ctx.strokeStyle = 'rgba(235, 244, 252, 0.62)';
      ctx.lineWidth = 1.0;
      for (let r = 1; r <= rings; r++) {
        const ringRad = maxRadius * (r / (rings + 1)) * 0.72;
        ctx.beginPath();
        for (let i = 0; i <= rayAngles.length; i++) {
          const a = rayAngles[i % rayAngles.length];
          const radVar = ringRad * (0.86 + rand(seedOffset + r * 31 + i) * 0.28);
          const rx = cx + Math.cos(a) * radVar;
          const ry = cy + Math.sin(a) * radVar;
          if (i === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.stroke();
      }
    };

    // Level 1: Single right-side spiderweb impact
    drawImpactCluster(W * 0.64, H * 0.56, 86, 11, 3, 10);

    // Level 2: Larger primary crack + secondary upper-left fracture
    if (clamped >= 2) {
      drawImpactCluster(W * 0.34, H * 0.44, 118, 15, 4, 200);
    }

    // Level 3: Heavy center-wide tempered safety glass shattering
    if (clamped >= 3) {
      drawImpactCluster(W * 0.52, H * 0.52, 165, 22, 6, 500);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this._crackTextures.set(clamped, tex);
    return tex;
  }

  _applyWindscreenCrackVisual(level) {
    const crackMesh = this.autoModel.windscreenCrackMesh;
    if (!crackMesh || !crackMesh.material) return;
    this._currentCrackLevel = level;

    if (level <= 0) {
      crackMesh.material.opacity = 0.0;
      crackMesh.material.map = null;
      crackMesh.material.needsUpdate = true;
      return;
    }

    crackMesh.material.map = this._getWindscreenCrackTexture(level);
    crackMesh.material.opacity = level === 1 ? 0.62 : level === 2 ? 0.78 : 0.92;
    crackMesh.material.needsUpdate = true;
  }

  /**
   * Computes an approximate impact anchor point in AutoChassis local coordinates
   * for a given zone + impulse direction.
   */
  _computeLocalImpactAnchor(zone, localImpulseX = 0, localImpulseZ = 0) {
    switch (zone) {
      case 'front':
        return this._vLocalImpact.set(
          THREE.MathUtils.clamp(-localImpulseX * 0.52, -0.52, 0.52),
          0.62,
          1.26
        );
      case 'rear':
        return this._vLocalImpact.set(
          THREE.MathUtils.clamp(-localImpulseX * 0.52, -0.52, 0.52),
          0.56,
          -1.26
        );
      case 'left':
        return this._vLocalImpact.set(
          0.60,
          0.58,
          THREE.MathUtils.clamp(-localImpulseZ * 0.65, -1.0, 0.7)
        );
      case 'right':
        return this._vLocalImpact.set(
          -0.60,
          0.58,
          THREE.MathUtils.clamp(-localImpulseZ * 0.65, -1.0, 0.7)
        );
      case 'roof':
        return this._vLocalImpact.set(
          THREE.MathUtils.clamp(-localImpulseX * 0.35, -0.45, 0.45),
          1.66,
          -0.16
        );
      default:
        return this._vLocalImpact.set(0, 0.62, 1.24);
    }
  }

  /**
   * Permanently deforms vertices on all registered meshes belonging to `zone`,
   * pushing vertices inward toward the chassis core with organic crumple noise
   * while clamping maximum displacement to preserve clean automotive topology.
   */
  _deformZoneMeshes(zone, severity01, localImpactAnchor, seed = 1) {
    const meshes = this.autoModel.deformableZones?.[zone] || [];
    if (meshes.length === 0) return;

    // Max inward dent depth per hit (meters), capped cumulatively at 0.14m from rest
    const hitDepth = THREE.MathUtils.clamp(severity01 * 0.085, 0.014, 0.085);
    const radius = 0.42 + severity01 * 0.36;
    const maxCumulativeDisp = 0.14;

    // Inward push vector in chassis space
    const inward = new THREE.Vector3();
    if (zone === 'front') inward.set(0, -0.08, -1);
    else if (zone === 'rear') inward.set(0, 0.05, 1);
    else if (zone === 'left') inward.set(-1, -0.05, 0);
    else if (zone === 'right') inward.set(1, -0.05, 0);
    else inward.set(0, -1, 0);
    inward.normalize();

    for (const mesh of meshes) {
      const posAttr = mesh.geometry?.attributes?.position;
      const rest = mesh.userData?.restPositions;
      if (!posAttr || !rest) continue;

      // Convert chassis-local impact anchor into this specific mesh's local space
      const localAnchor = localImpactAnchor.clone().sub(mesh.position);

      let modified = false;
      for (let i = 0; i < posAttr.count; i++) {
        this._vVert.fromBufferAttribute(posAttr, i);
        const dist = this._vVert.distanceTo(localAnchor);
        if (dist > radius) continue;

        const falloff = Math.pow(1 - dist / radius, 1.65);
        // Subtle metallic crease ripple
        const ripple = 0.72 + 0.56 * Math.abs(Math.sin(i * 17.3 + seed * 3.1));
        const dispMag = hitDepth * falloff * ripple;

        this._vVert.addScaledVector(inward, dispMag);

        // Clamp total displacement from clean rest geometry so panels dent realistically without inverting
        this._vRest.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]);
        const totalOffset = this._vVert.clone().sub(this._vRest);
        if (totalOffset.length() > maxCumulativeDisp) {
          totalOffset.setLength(maxCumulativeDisp);
          this._vVert.copy(this._vRest).add(totalOffset);
        }

        posAttr.setXYZ(i, this._vVert.x, this._vVert.y, this._vVert.z);
        modified = true;
      }

      if (modified) {
        posAttr.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
      }
    }
  }

  /**
   * Darkens paint & increases surface roughness (scuffed primer / scratched clearcoat)
   * proportionally to accumulated zone damage (0..100).
   */
  _updateZonePaintScratches(zone, zoneDamagePct) {
    const records = this.zoneMaterialRecords[zone];
    if (!records || records.length === 0) return;

    const wear = THREE.MathUtils.clamp(zoneDamagePct / 100, 0, 1);
    const scratchTint = new THREE.Color(0x3a3733);

    for (const rec of records) {
      if (rec.mat.color) {
        rec.mat.color.copy(rec.baseColor).lerp(scratchTint, wear * 0.42);
      }
      if (typeof rec.mat.roughness === 'number') {
        rec.mat.roughness = THREE.MathUtils.lerp(rec.baseRoughness, 0.88, wear * 0.75);
      }
      if (typeof rec.mat.clearcoat === 'number') {
        rec.mat.clearcoat = THREE.MathUtils.lerp(rec.baseClearcoat, 0.05, wear);
      }
    }
  }

  /**
   * Applies structural, visual, and mechanical damage from a verified collision impact.
   */
  applyImpact({
    zone = 'front',
    severity01 = 0.25,
    localImpulseX = 0,
    localImpulseZ = 0,
    speedKmh = 20,
    otherType = 'world'
  }) {
    const vState = this.stateStore.state.vehicle;
    const validZone = ['front', 'rear', 'left', 'right', 'roof'].includes(zone) ? zone : 'front';

    // Scale damage points realistically by collision severity & speed
    const speedFactor = THREE.MathUtils.clamp(0.55 + speedKmh / 45, 0.55, 1.55);
    const damageDelta = Math.min(42, severity01 * 28 * speedFactor);

    vState.zoneDamage[validZone] = Math.min(100, (vState.zoneDamage[validZone] || 0) + damageDelta);

    // Engine is rear-mounted in Bajaj RE -> rear & severe front impacts harm engine health
    const engineMultiplier = validZone === 'rear' ? 0.95 : validZone === 'front' ? 0.45 : 0.25;
    vState.engineHealth = Math.max(15, vState.engineHealth - damageDelta * engineMultiplier);

    // Overall structural integrity is weighted average across all 5 body zones
    const zd = vState.zoneDamage;
    const weightedLoss =
      zd.front * 0.30 + zd.rear * 0.28 + zd.left * 0.16 + zd.right * 0.16 + zd.roof * 0.10;
    vState.integrity = Math.max(0, Math.round(100 - weightedLoss));

    // Windscreen cracking triggered by front or roof impacts
    if (validZone === 'front' || validZone === 'roof') {
      const fDmg = zd.front;
      const nextCrack = fDmg >= 68 ? 3 : fDmg >= 40 ? 2 : fDmg >= 18 ? 1 : vState.windscreenCrackLevel;
      if (nextCrack > vState.windscreenCrackLevel) {
        vState.windscreenCrackLevel = nextCrack;
        this._applyWindscreenCrackVisual(nextCrack);
      }
    }

    // Apply physical 3D vertex crumple + paint wear
    const anchor = this._computeLocalImpactAnchor(validZone, localImpulseX, localImpulseZ);
    this._deformZoneMeshes(validZone, severity01, anchor, performance.now() * 0.01);
    this._updateZonePaintScratches(validZone, zd[validZone]);

    // Update mechanical alignment pull & immediate post-impact rattle vibration
    this._recomputeMechanicalDrift();
    this._vibrationTimer = 0.65 + severity01 * 0.7;
    this._vibrationStrength = severity01;

    this.stateStore.save();

    this.eventBus.emit(EVENTS.VEHICLE_DAMAGED, {
      zone: validZone,
      severity01,
      damageDelta,
      integrity: vState.integrity,
      engineHealth: Math.round(vState.engineHealth),
      windscreenCrackLevel: vState.windscreenCrackLevel,
      zoneDamage: { ...vState.zoneDamage },
      otherType
    });
  }

  _recomputeMechanicalDrift() {
    const zd = this.stateStore.state.vehicle.zoneDamage;
    // Asymmetric side/front bending introduces subtle steering alignment pull
    const asym = (zd.left - zd.right) / 100;
    const frontFactor = zd.front > 45 ? ((zd.front - 45) / 55) * 0.45 : 0;
    this.alignmentDrift = THREE.MathUtils.clamp(asym * 0.55 + frontFactor, -0.7, 0.7);
  }

  /**
   * Re-applies persisted damage from LocalStorage on game boot so visible dents,
   * scratches, and cracked glass survive session restarts until repaired at a garage.
   */
  restoreFromSavedState() {
    const vState = this.stateStore.state.vehicle;
    if (!vState?.zoneDamage) return;

    for (const [zone, pct] of Object.entries(vState.zoneDamage)) {
      if (pct > 4) {
        const sev = THREE.MathUtils.clamp(pct / 75, 0.15, 0.95);
        const anchor = this._computeLocalImpactAnchor(zone, 0.15, 0.1);
        this._deformZoneMeshes(zone, sev, anchor, 42);
        this._updateZonePaintScratches(zone, pct);
      }
    }

    this._applyWindscreenCrackVisual(vState.windscreenCrackLevel || 0);
    this._recomputeMechanicalDrift();
  }

  /**
   * Calculates realistic Delhi auto-garage repair bill in INR based on structural wear.
   */
  getRepairCostINR() {
    const vState = this.stateStore.state.vehicle;
    const missingIntegrity = Math.max(0, 100 - vState.integrity);
    const missingEngine = Math.max(0, 100 - vState.engineHealth);
    const glassCost = (vState.windscreenCrackLevel || 0) * 65;
    if (missingIntegrity < 2 && missingEngine < 2 && glassCost === 0) return 0;
    return Math.max(40, Math.round(missingIntegrity * 2.8 + missingEngine * 1.6 + glassCost));
  }

  /**
   * Restores every deformed panel back to factory vertex rest coordinates,
   * cleans scratches, replaces cracked windscreen glass, and restores engine health.
   */
  repairAll() {
    const zones = this.autoModel.deformableZones || {};
    for (const [zone, meshes] of Object.entries(zones)) {
      for (const mesh of meshes) {
        const posAttr = mesh.geometry?.attributes?.position;
        const rest = mesh.userData?.restPositions;
        if (!posAttr || !rest) continue;
        posAttr.array.set(rest);
        posAttr.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
      }
      this._updateZonePaintScratches(zone, 0);
    }

    this._applyWindscreenCrackVisual(0);

    const vState = this.stateStore.state.vehicle;
    vState.integrity = 100;
    vState.engineHealth = 100;
    vState.windscreenCrackLevel = 0;
    vState.zoneDamage = { front: 0, rear: 0, left: 0, right: 0, roof: 0 };
    this.alignmentDrift = 0;
    this._vibrationTimer = 0;

    // Clear active smoke
    for (const p of this._smokeParticles) {
      p.active = false;
      p.sprite.visible = false;
    }

    this.stateStore.save();
    this.eventBus.emit(EVENTS.VEHICLE_REPAIRED, {
      integrity: 100,
      engineHealth: 100
    });
  }

  _spawnSmokePuff() {
    const slot = this._smokeParticles.find((p) => !p.active);
    if (!slot) return;

    // Emit from rear Bajaj RE engine compartment
    this._vWorldSmokePos
      .set((Math.random() - 0.5) * 0.45, 0.72, -1.18)
      .applyMatrix4(this.autoModel.root.matrixWorld);

    slot.active = true;
    slot.age = 0;
    slot.life = 1.1 + Math.random() * 0.7;
    slot.sprite.position.copy(this._vWorldSmokePos);
    slot.sprite.scale.setScalar(0.32);
    slot.sprite.visible = true;
    slot.vel.set((Math.random() - 0.5) * 0.4, 0.95 + Math.random() * 0.55, (Math.random() - 0.5) * 0.4);
  }

  fixedUpdate(dt) {
    if (!this.vehiclePhysics?.rigidBody) return;

    const speedKmh = this.vehiclePhysics.getSpeedKmh();
    // 1. Subtle mechanical alignment pull on moving vehicle if front/side frame is bent
    if (Math.abs(this.alignmentDrift) > 0.08 && speedKmh > 14) {
      const pull = this.alignmentDrift * Math.min(1, speedKmh / 45) * 14.0 * dt;
      this.vehiclePhysics.rigidBody.applyTorqueImpulse({ x: 0, y: pull, z: 0 }, true);
    }

    // 2. Post-impact metallic shudder vibration
    if (this._vibrationTimer > 0) {
      this._vibrationTimer = Math.max(0, this._vibrationTimer - dt);
      const vib = this._vibrationStrength * (this._vibrationTimer / 1.2) * 18.0 * dt;
      this.vehiclePhysics.rigidBody.applyTorqueImpulse(
        {
          x: (Math.random() - 0.5) * vib,
          y: 0,
          z: (Math.random() - 0.5) * vib
        },
        true
      );
    }
  }

  update(dt) {
    const engineHealth = this.stateStore.state.vehicle.engineHealth ?? 100;

    // Spawn overheating smoke/steam when engine health falls below 55%
    if (engineHealth < 55) {
      const severity = THREE.MathUtils.clamp((55 - engineHealth) / 40, 0.15, 1.0);
      this._smokeSpawnTimer -= dt;
      if (this._smokeSpawnTimer <= 0) {
        this._spawnSmokePuff();
        this._smokeSpawnTimer = THREE.MathUtils.lerp(0.28, 0.075, severity);
      }
    }

    // Animate active smoke particles
    const darkTint = engineHealth < 30 ? 0x35373b : 0xb8bdc4;
    for (let i = 0; i < this._smokeParticles.length; i++) {
      const p = this._smokeParticles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const t = p.age / p.life;
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.scale.setScalar(0.32 + t * 1.15);
      p.mat.color.setHex(darkTint);
      p.mat.opacity = Math.sin(t * Math.PI) * 0.45;
    }
  }

  dispose() {
    for (const tex of this._crackTextures.values()) tex.dispose();
    this._crackTextures.clear();
    for (const p of this._smokeParticles) p.mat.dispose();
    this._smokeMatBase?.dispose();
    this._smokeTex?.dispose();
    this.scene.remove(this._smokeGroup);
  }
}
