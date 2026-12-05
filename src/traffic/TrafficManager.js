import * as THREE from 'three';
import { EVENTS } from '../core/EventBus.js';
import {
  TrafficVehicleModels,
  TRAFFIC_VEHICLE_SPECS,
  pickWeightedTrafficSpec
} from '../vehicles/TrafficVehicleModels.js';
import { TrafficAI } from './TrafficAI.js';

/**
 * Delhi Traffic Population & Parked Vehicle Streamer.
 *
 * Manages:
 *  - Dynamic moving traffic across all 10 authentic Indian vehicle classes, scaled
 *    to `stateStore.getQualityConfig().maxTrafficVehicles` for smooth Android & Desktop FPS
 *  - Curbside parked cars, scooters, and e-rickshaws along Delhi bazaar & commercial edges
 *  - Smooth out-of-range vehicle recycling onto roads ahead of the player with zero GC churn
 *  - Integration with `NPCManager` (so traffic yields to crossing pedestrians) and
 *    `EnvironmentSystem` (night/monsoon headlights)
 *  - Spatial traffic horn event emission for `AudioEngine` (CHUNK 012)
 */
export class TrafficManager {
  constructor({
    scene,
    roadNetwork,
    physicsWorld,
    npcManager,
    environment,
    assetManager,
    stateStore,
    eventBus
  }) {
    this.scene = scene;
    this.roadNetwork = roadNetwork;
    this.physics = physicsWorld;
    this.npcManager = npcManager;
    this.environment = environment;
    this.assetManager = assetManager;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    this.root = new THREE.Group();
    this.root.name = 'DelhiTrafficSystem';
    this.scene.add(this.root);

    this.modelBuilder = new TrafficVehicleModels(this.assetManager);
    /** @type {TrafficAI[]} */
    this.vehicles = [];
    /** @type {Array<{ root: THREE.Group, collider: any }>} */
    this.parkedVehicles = [];

    this._playerVehicle = null;
    this._playerPos = new THREE.Vector3();
    this._seedCounter = 1;
    this._rebalanceTimer = 0;

    this.spawnMinDist = 38;
    this.spawnMaxDist = 175;
    this.recycleDist = 215;

    this._unsubQuality = this.eventBus.on(EVENTS.QUALITY_CHANGED, () => {
      this._enforceBudget();
    });
  }

  setPlayerVehicle(vehiclePhysics) {
    this._playerVehicle = vehiclePhysics;
  }

  populateInitial(focusPos) {
    const budget = this.stateStore.getQualityConfig().maxTrafficVehicles;
    this._spawnBatch(focusPos, budget, true);
    this._spawnCurbsideParkedVehicles();
  }

  _getNearbyEdges(centerPos, maxDist = 185) {
    const out = [];
    for (const e of this.roadNetwork.edges) {
      const mx = (e.ax + e.bx) * 0.5;
      const mz = (e.az + e.bz) * 0.5;
      if (Math.hypot(mx - centerPos.x, mz - centerPos.z) - e.length * 0.5 <= maxDist) {
        out.push(e);
      }
    }
    return out.length > 0 ? out : this.roadNetwork.edges;
  }

  _isSpotClear(pos, minGap = 11.0, focusPos = null, minPlayerGap = 24.0) {
    if (focusPos && pos.distanceTo(focusPos) < minPlayerGap) return false;
    for (let i = 0; i < this.vehicles.length; i++) {
      if (this.vehicles[i].position.distanceTo(pos) < minGap) return false;
    }
    return true;
  }

  _spawnBatch(focusPos, targetCount, allowCloser = false) {
    const edges = this._getNearbyEdges(focusPos, this.spawnMaxDist);
    let attempts = 0;

    while (this.vehicles.length < targetCount && attempts < targetCount * 4) {
      attempts += 1;
      const edge = edges[Math.floor(Math.random() * edges.length)];
      const spec = pickWeightedTrafficSpec(edge.type, this._seedCounter++);
      const dir = Math.random() < 0.5 ? 1 : -1;
      const prog = 0.10 + Math.random() * 0.80;

      // Estimate world position before constructing meshes/colliders
      const dist = prog * edge.length;
      const tx = edge.dirX * dir;
      const tz = edge.dirZ * dir;
      const estPos = new THREE.Vector3(
        edge.ax + edge.dirX * dist + tz * (edge.width * 0.25),
        0,
        edge.az + edge.dirZ * dist - tx * (edge.width * 0.25)
      );

      const dPlayer = estPos.distanceTo(focusPos);
      if (dPlayer > this.spawnMaxDist) continue;
      if (!this._isSpotClear(estPos, spec.length + 7.5, focusPos, allowCloser ? 24 : this.spawnMinDist)) {
        continue;
      }

      // Authentic rare wrong-way scooter/motorcycle/e-rickshaw on narrow Delhi bazaar streets (~6% chance)
      const wrongWay = edge.type === 'BAZAAR' && spec.canWrongWay && Math.random() < 0.08;

      const builtModel = this.modelBuilder.build(spec, this._seedCounter, false);
      this.root.add(builtModel.root);

      const ai = new TrafficAI({
        vehicleModel: builtModel,
        roadNetwork: this.roadNetwork,
        physicsWorld: this.physics,
        initialEdge: edge,
        dir,
        progress: prog,
        isWrongWay: wrongWay
      });
      this.vehicles.push(ai);
    }
  }

  /**
   * Places static parked Indian cars, scooters & e-rickshaws cleanly along select
   * commercial & bazaar curb aprons (with static physics colliders).
   */
  _spawnCurbsideParkedVehicles() {
    const parkedSpecs = [
      TRAFFIC_VEHICLE_SPECS.hatchback,
      TRAFFIC_VEHICLE_SPECS.scooter,
      TRAFFIC_VEHICLE_SPECS.sedan,
      TRAFFIC_VEHICLE_SPECS.erickshaw,
      TRAFFIC_VEHICLE_SPECS.motorcycle
    ];

    let idx = 0;
    for (const edge of this.roadNetwork.edges) {
      if (edge.length < 110 || this.parkedVehicles.length >= 26) continue;
      // Place 1 parked vehicle cleanly along the outer left curb away from intersections
      const prog = 0.35 + ((idx * 0.17) % 0.35);
      const spec = parkedSpecs[idx % parkedSpecs.length];
      idx += 1;

      const dist = prog * edge.length;
      const curbOffset = edge.width * 0.5 - spec.width * 0.5 - 0.15;
      const px = edge.ax + edge.dirX * dist + edge.dirZ * curbOffset;
      const pz = edge.az + edge.dirZ * dist - edge.dirX * curbOffset;

      const built = this.modelBuilder.build(spec, idx + 10, true);
      built.root.position.set(px, 0.03, pz);
      built.root.rotation.y = edge.yaw;
      this.root.add(built.root);

      const col = this.physics.createStaticBox(
        px,
        spec.height * 0.5,
        pz,
        spec.width * 0.48,
        spec.height * 0.48,
        spec.length * 0.48,
        {
          yawRad: edge.yaw,
          type: 'traffic_vehicle',
          label: `Parked ${spec.label}`
        }
      );

      this.parkedVehicles.push({ root: built.root, collider: col });
    }
  }

  _enforceBudget() {
    const budget = this.stateStore.getQualityConfig().maxTrafficVehicles;
    while (this.vehicles.length > budget) {
      const removed = this.vehicles.pop();
      removed?.dispose();
    }
  }

  getActiveVehicles() {
    return this.vehicles;
  }

  fixedUpdate() {
    for (let i = 0; i < this.vehicles.length; i++) {
      this.vehicles[i].fixedUpdate();
    }
  }

  update(dt, focusPos) {
    if (!focusPos) return;

    if (this._playerVehicle) {
      this._playerVehicle.getPosition(this._playerPos);
    } else {
      this._playerPos.copy(focusPos);
    }

    // Periodic streaming & out-of-range traffic recycling (~1 Hz)
    this._rebalanceTimer += dt;
    if (this._rebalanceTimer >= 0.95) {
      this._rebalanceTimer = 0;
      const budget = this.stateStore.getQualityConfig().maxTrafficVehicles;
      const nearbyEdges = this._getNearbyEdges(this._playerPos, this.spawnMaxDist);

      if (this.vehicles.length < budget) {
        this._spawnBatch(this._playerPos, Math.min(budget, this.vehicles.length + 4), false);
      }

      for (const v of this.vehicles) {
        if (v.position.distanceTo(this._playerPos) > this.recycleDist) {
          const edge = nearbyEdges[Math.floor(Math.random() * nearbyEdges.length)];
          if ((v.spec.id === 'bus' || v.spec.id === 'truck') && edge.type === 'BAZAAR') continue;

          const dir = Math.random() < 0.5 ? 1 : -1;
          const prog = 0.12 + Math.random() * 0.76;
          const dist = prog * edge.length;
          const estPos = new THREE.Vector3(
            edge.ax + edge.dirX * dist,
            0,
            edge.az + edge.dirZ * dist
          );
          if (this._isSpotClear(estPos, v.spec.length + 8, this._playerPos, this.spawnMinDist)) {
            const wrongWay = edge.type === 'BAZAAR' && v.spec.canWrongWay && Math.random() < 0.06;
            v.relocateToEdge(edge, dir, prog, wrongWay);
          }
        }
      }
    }

    // Collect crossing pedestrians once per frame so traffic yields cleanly
    const crossingNPCs = [];
    if (this.npcManager) {
      const npcs = this.npcManager.getActiveNPCs();
      for (let i = 0; i < npcs.length; i++) {
        if (npcs[i].state === 'CROSS_ROAD') {
          crossingNPCs.push(npcs[i]);
        }
      }
    }

    const isNightOrRain =
      (this.environment && this.environment.isNightTime()) ||
      this.stateStore.state.world.weather === 'MONSOON_RAIN';

    const ctx = {
      allTraffic: this.vehicles,
      playerPos: this._playerPos,
      crossingNPCs,
      isNightOrRain,
      onTrafficHorn: (payload) => {
        this.eventBus.emit(EVENTS.VEHICLE_HORN, {
          active: true,
          source: 'traffic',
          vehicleType: payload.vehicleType,
          position: payload.position
        });
      }
    };

    for (let i = 0; i < this.vehicles.length; i++) {
      this.vehicles[i].update(dt, ctx);
    }
  }

  dispose() {
    this._unsubQuality?.();
    for (const v of this.vehicles) v.dispose();
    this.vehicles = [];
    for (const p of this.parkedVehicles) {
      this.physics.removeCollider(p.collider);
      if (p.root.parent) p.root.parent.remove(p.root);
    }
    this.parkedVehicles = [];
    this.modelBuilder.dispose();
    this.scene.remove(this.root);
  }
}
