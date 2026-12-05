import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { EVENTS } from '../core/EventBus.js';
import { DELHI_SERVICES } from '../world/DelhiGeoData.js';

/**
 * Collision Effects, Sparks/Debris Particles & Delhi Garage/CNG Service Handler.
 *
 * Bridges raw Rapier3D `VEHICLE_COLLISION` events to:
 *  - `DamageSystem.applyImpact(...)` for permanent dents, cracks, and mechanical wear
 *  - Metallic impact spark & road dust particle bursts at the exact world hit zone
 *  - Realistic traffic vehicle emergency stop when player collides with a traffic car
 *  - Interactive Delhi Civic Services (`[G]` key or mobile interact trigger):
 *      - **IGL CNG Pumps**: Refills CNG tank (`₹85/kg` realistic Delhi CNG rate)
 *      - **Bajaj Repair Garages**: Restores all bent panels, scratches & cracked glass
 */
export class CollisionHandler {
  constructor({ scene, vehiclePhysics, damageSystem, trafficManager, stateStore, eventBus }) {
    this.scene = scene;
    this.vehiclePhysics = vehiclePhysics;
    this.damageSystem = damageSystem;
    this.trafficManager = trafficManager;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    this._sparkGroup = new THREE.Group();
    this._sparkGroup.name = 'CollisionSparks';
    this.scene.add(this._sparkGroup);
    this._sparks = [];

    this._nearbyService = null;
    this._playerPos = new THREE.Vector3();
    this._serviceScanTimer = 0;

    this._initSparkPool();
    this._bindEvents();
  }

  _initSparkPool() {
    this._sparkGeom = new THREE.BoxGeometry(0.05, 0.05, 0.16);
    this._sparkMatHot = new THREE.MeshBasicMaterial({ color: 0xffc145 });
    this._sparkMatDebris = new THREE.MeshStandardMaterial({ color: 0x262a2e, roughness: 0.7 });

    for (let i = 0; i < 36; i++) {
      const isSpark = i < 24;
      const mesh = new THREE.Mesh(this._sparkGeom, isSpark ? this._sparkMatHot : this._sparkMatDebris);
      mesh.visible = false;
      this._sparkGroup.add(mesh);
      this._sparks.push({
        mesh,
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.5,
        active: false,
        gravity: isSpark ? -12 : -18
      });
    }
  }

  _bindEvents() {
    this._unsubCollision = this.eventBus.on(EVENTS.VEHICLE_COLLISION, (payload) => {
      if (!payload) return;

      // 1. Apply lasting structural deformation & crack progression
      this.damageSystem.applyImpact(payload);

      // 2. Burst metallic sparks & dark paint/plastic chips at the collision point
      if (payload.worldPos && payload.severity01 >= 0.12) {
        this._emitImpactBurst(payload.worldPos, payload.severity01);
      }

      // 3. Momentarily halt the impacted Delhi traffic vehicle if player struck one
      if (payload.otherType === 'traffic_vehicle' && this.trafficManager && payload.worldPos) {
        const traffic = this.trafficManager.getActiveVehicles();
        for (let i = 0; i < traffic.length; i++) {
          const tv = traffic[i];
          if (tv.position.distanceTo(payload.worldPos) < 6.0) {
            tv.speedMs = 0;
            tv.blockedTimer = 2.2;
            break;
          }
        }
      }
    });

    // Keyboard `[G]` interaction at IGL CNG Pumps & Bajaj Repair Garages
    this._onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.code === 'KeyG') {
        this.triggerNearbyService();
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
  }

  _emitImpactBurst(worldPos, severity01) {
    const count = Math.min(20, Math.round(6 + severity01 * 16));
    let spawned = 0;
    for (let i = 0; i < this._sparks.length && spawned < count; i++) {
      const s = this._sparks[i];
      if (s.active) continue;
      s.active = true;
      s.age = 0;
      s.life = 0.28 + Math.random() * 0.42;
      s.mesh.position.set(
        worldPos.x + (Math.random() - 0.5) * 0.9,
        Math.max(0.35, worldPos.y + 0.45 + (Math.random() - 0.5) * 0.4),
        worldPos.z + (Math.random() - 0.5) * 0.9
      );
      s.mesh.visible = true;
      const spd = 2.5 + severity01 * 6.5;
      s.vel.set(
        (Math.random() - 0.5) * spd * 2,
        1.8 + Math.random() * spd * 0.9,
        (Math.random() - 0.5) * spd * 2
      );
      spawned += 1;
    }
  }

  /**
   * Returns the nearest Delhi CNG Pump or Bajaj Auto Repair Garage if within 16 meters.
   */
  getNearbyService() {
    return this._nearbyService;
  }

  /**
   * Executes Refuel (IGL CNG Pump) or Full Structural Body/Glass Repair (Bajaj Garage).
   * Called by `[G]` key or mobile HUD interact button (CHUNK 013).
   */
  triggerNearbyService() {
    const svc = this._nearbyService;
    if (!svc) return { ok: false, message: 'Drive into a Delhi IGL CNG Pump or Bajaj Garage first.' };
    if (this.vehiclePhysics && this.vehiclePhysics.getSpeedKmh() > 10) {
      return { ok: false, message: 'Slow down below 10 km/h to use service bay.' };
    }

    const player = this.stateStore.state.player;
    const vState = this.stateStore.state.vehicle;

    if (svc.type === 'CNG_PUMP') {
      const missingKg = Math.max(0, CONFIG.AUTO_SPEC.fuelTankKgCNG - vState.fuelKg);
      if (missingKg < 0.25) {
        return { ok: false, message: 'CNG tank is already full.' };
      }
      const costINR = Math.max(20, Math.round(missingKg * 78)); // ~₹78/kg Delhi IGL CNG
      const payable = Math.min(player.cashINR, costINR);
      if (payable < 20) {
        return { ok: false, message: `Need ₹${costINR} for CNG refill.` };
      }
      const ratio = payable / costINR;
      player.cashINR -= payable;
      vState.fuelKg = Math.min(CONFIG.AUTO_SPEC.fuelTankKgCNG, vState.fuelKg + missingKg * ratio);
      this.stateStore.save();
      this.eventBus.emit(EVENTS.VEHICLE_REFUELED, {
        costINR: payable,
        fuelKg: vState.fuelKg,
        stationName: svc.name
      });
      return { ok: true, message: `Refueled CNG at ${svc.name} (-₹${payable})` };
    }

    if (svc.type === 'REPAIR_GARAGE') {
      const costINR = this.damageSystem.getRepairCostINR();
      if (costINR <= 0) {
        return { ok: false, message: 'Auto-rickshaw is already in mint condition.' };
      }
      if (player.cashINR < costINR) {
        return { ok: false, message: `Need ₹${costINR} to repair body & windscreen.` };
      }
      player.cashINR -= costINR;
      this.damageSystem.repairAll();
      return { ok: true, message: `Auto repaired at ${svc.name} (-₹${costINR})` };
    }

    return { ok: false, message: '' };
  }

  update(dt) {
    // 1. Update spark & debris particles
    for (let i = 0; i < this._sparks.length; i++) {
      const s = this._sparks[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life || s.mesh.position.y < 0.03) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      s.vel.y += s.gravity * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += dt * 11;
      s.mesh.rotation.y += dt * 9;
    }

    // 2. Periodically detect proximity to Delhi CNG pumps & Repair Garages (~4 Hz)
    this._serviceScanTimer += dt;
    if (this._serviceScanTimer >= 0.25 && this.vehiclePhysics) {
      this._serviceScanTimer = 0;
      this.vehiclePhysics.getPosition(this._playerPos);

      let found = null;
      for (const svc of DELHI_SERVICES) {
        const dist = Math.hypot(this._playerPos.x - svc.x, this._playerPos.z - svc.z);
        if (dist <= 16.5) {
          found = {
            ...svc,
            distance: dist,
            estimatedCostINR:
              svc.type === 'REPAIR_GARAGE'
                ? this.damageSystem.getRepairCostINR()
                : Math.round(Math.max(0, CONFIG.AUTO_SPEC.fuelTankKgCNG - this.stateStore.state.vehicle.fuelKg) * 78)
          };
          break;
        }
      }
      this._nearbyService = found;
    }
  }

  dispose() {
    this._unsubCollision?.();
    window.removeEventListener('keydown', this._onKeyDown);
    this._sparkGeom.dispose();
    this._sparkMatHot.dispose();
    this._sparkMatDebris.dispose();
    this.scene.remove(this._sparkGroup);
  }
}
