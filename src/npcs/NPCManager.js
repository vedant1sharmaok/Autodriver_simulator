import * as THREE from 'three';
import { EVENTS } from '../core/EventBus.js';
import { DELHI_LANDMARKS } from '../world/DelhiGeoData.js';
import { generateUniqueNPCProfile } from './NPCAssetCatalog.js';
import { IndianNPCBuilder } from './IndianNPCBuilder.js';
import { NPCAnimator } from './NPCAnimator.js';
import { NPCAIController } from './NPCAIController.js';

/**
 * Delhi Crowd Population Spawner & Contextual AI Coordinator.
 *
 * Maintains a rich, varied Indian street population across all 13 categories
 * dynamically scaled to the active graphics quality preset (`maxActiveNPCs`):
 *  - Spawns Delhi Traffic Police at signalized intersections
 *  - Spawns street vendors & bargaining shoppers along bazaar & market streets
 *  - Spawns waiting/hailing commuters near India Gate, Connaught Place, NDLS, Metro
 *    stations, Chandni Chowk, and footpaths
 *  - Spawns 2-3 person walking families/groups and individual pedestrians
 *  - Streams/recycles distant NPCs smoothly ahead of the player so every Delhi
 *    district stays lively with stable frame times on Android & Desktop
 *  - Exposes passenger reservation & boarding APIs for MissionManager (CHUNK 011)
 */
export class NPCManager {
  constructor({ scene, roadNetwork, assetManager, stateStore, eventBus }) {
    this.scene = scene;
    this.roadNetwork = roadNetwork;
    this.assetManager = assetManager;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    this.root = new THREE.Group();
    this.root.name = 'DelhiNPCPopulation';
    this.scene.add(this.root);

    this.builder = new IndianNPCBuilder(this.assetManager);
    /** @type {NPCAIController[]} */
    this.npcs = [];
    this._seedCounter = 1;

    this.spawnRadiusMin = 18;
    this.spawnRadiusMax = 128;
    this.recycleRadius = 152;

    this._playerVehicle = null;
    this._vehPos = new THREE.Vector3();
    this._vehFwd = new THREE.Vector3(0, 0, 1);
    this._rebalanceTimer = 0;

    this._bindEvents();
  }

  setPlayerVehicle(vehiclePhysics) {
    this._playerVehicle = vehiclePhysics;
  }

  _bindEvents() {
    this._unsubCollision = this.eventBus.on(EVENTS.VEHICLE_COLLISION, (payload) => {
      if (!payload?.worldPos || (payload.severity01 || 0) < 0.2) return;
      let witnesses = 0;
      for (const npc of this.npcs) {
        const before = npc.state;
        npc.notifyNearbyAccident(payload.worldPos);
        if (npc.state === 'GATHER_ACCIDENT' && before !== 'GATHER_ACCIDENT') {
          witnesses += 1;
        }
      }
      if (witnesses > 0) {
        this.eventBus.emit(EVENTS.NPC_ACCIDENT_WITNESSED, {
          witnessCount: witnesses,
          position: payload.worldPos
        });
      }
    });

    this._unsubHorn = this.eventBus.on(EVENTS.VEHICLE_HORN, (payload) => {
      if (!payload?.active || !payload.position) return;
      for (const npc of this.npcs) {
        npc.notifyHornNearby(payload.position);
      }
    });

    this._unsubQuality = this.eventBus.on(EVENTS.QUALITY_CHANGED, () => {
      this._enforcePopulationBudget();
    });
  }

  /**
   * Populates the initial Delhi neighborhood immediately around spawn.
   */
  populateInitial(focusPos) {
    const budget = this.stateStore.getQualityConfig().maxActiveNPCs;
    this._spawnNearbyBatch(focusPos, budget, true);
  }

  _getNearbyEdges(centerPos, maxDist = 145) {
    const edges = [];
    for (const e of this.roadNetwork.edges) {
      const mx = (e.ax + e.bx) * 0.5;
      const mz = (e.az + e.bz) * 0.5;
      const dist = Math.hypot(mx - centerPos.x, mz - centerPos.z) - e.length * 0.5;
      if (dist <= maxDist) {
        edges.push(e);
      }
    }
    return edges.length > 0 ? edges : this.roadNetwork.edges;
  }

  _getNearbySignalNodes(centerPos, maxDist = 140) {
    const out = [];
    for (const node of this.roadNetwork.nodes.values()) {
      if (!node.signal) continue;
      if (Math.hypot(node.x - centerPos.x, node.z - centerPos.z) <= maxDist) {
        out.push(node);
      }
    }
    return out;
  }

  _createNPCInstance(categoryId, initialState, startPos) {
    const profile = generateUniqueNPCProfile(categoryId, this._seedCounter++);
    const rig = this.builder.build(profile);
    const animator = new NPCAnimator(rig);
    const ai = new NPCAIController({
      rig,
      animator,
      roadNetwork: this.roadNetwork,
      startPos,
      initialState
    });
    this.root.add(rig.root);
    this.npcs.push(ai);
    return ai;
  }

  _spawnNearbyBatch(focusPos, targetCount, allowClose = false) {
    const nearbyEdges = this._getNearbyEdges(focusPos, this.spawnRadiusMax);
    const signalNodes = this._getNearbySignalNodes(focusPos, this.spawnRadiusMax);

    // 1. Ensure 1–2 Delhi Traffic Police officers are on duty at nearby signalized junctions
    const activePolice = this.npcs.filter((n) => n.profile.category === 'TRAFFIC_POLICE');
    for (const node of signalNodes) {
      if (activePolice.length >= 2 || this.npcs.length >= targetCount) break;
      const alreadyGuarded = activePolice.some(
        (p) => Math.hypot(p.policeHomePos.x - node.x, p.policeHomePos.z - node.z) < 25
      );
      if (alreadyGuarded) continue;
      const postPos = new THREE.Vector3(node.x + 9.5, 0.14, node.z + 9.5);
      const officer = this._createNPCInstance('TRAFFIC_POLICE', 'TRAFFIC_POLICE_DUTY', postPos);
      officer.policeNodeId = node.id;
      officer.policeHomePos.copy(postPos);
      activePolice.push(officer);
    }

    // 2. Spawn diverse contextual Delhi pedestrians, commuters, vendors, shoppers & groups
    let attempts = 0;
    while (this.npcs.length < targetCount && attempts < targetCount * 3) {
      attempts += 1;
      const edge = nearbyEdges[Math.floor(Math.random() * nearbyEdges.length)];
      const prog = 0.08 + Math.random() * 0.84;
      const side = Math.random() < 0.5 ? 1 : -1;
      const dir = Math.random() < 0.5 ? 1 : -1;

      const candidatePos = new THREE.Vector3();
      const fpOff = edge.width * 0.5 + 1.5;
      candidatePos.set(
        edge.ax + edge.dirX * (prog * edge.length) + edge.dirZ * side * fpOff,
        0.14,
        edge.az + edge.dirZ * (prog * edge.length) - edge.dirX * side * fpOff
      );

      const dPlayer = candidatePos.distanceTo(focusPos);
      if (!allowClose && dPlayer < this.spawnRadiusMin) continue;
      if (dPlayer > this.spawnRadiusMax) continue;

      const scenarioRoll = Math.random();

      if (scenarioRoll < 0.14 && this.npcs.length + 2 <= targetCount) {
        // Roadside Indian Vendor + Bargaining Shopper pair
        const vendor = this._createNPCInstance('STREET_VENDOR', 'VENDOR_WORK', candidatePos);
        vendor.assignRoadEdge(edge, prog, side, dir);
        vendor.yaw = Math.atan2(-edge.dirZ * side, edge.dirX * side);

        const shopperPos = candidatePos.clone().add(new THREE.Vector3(-edge.dirZ * side * 1.35, 0, edge.dirX * side * 1.35));
        const shopperCat = Math.random() < 0.55 ? 'FEMALE_PEDESTRIAN' : 'MALE_PEDESTRIAN';
        const shopper = this._createNPCInstance(shopperCat, 'SHOP_BARGAIN', shopperPos);
        shopper.socialPartner = vendor;
        shopper.currentEdge = edge;
        shopper.edgeProgress = prog;
        shopper.edgeSide = side;
        shopper.stateDuration = 12 + Math.random() * 14;
      } else if (scenarioRoll < 0.28 && this.npcs.length + 2 <= targetCount) {
        // Two Delhi pedestrians conversing on the footpath
        const a = this._createNPCInstance(null, 'CONVERSE', candidatePos);
        a.assignRoadEdge(edge, prog, side, dir);

        const bPos = candidatePos.clone().add(new THREE.Vector3(edge.dirX * 1.15, 0, edge.dirZ * 1.15));
        const b = this._createNPCInstance(null, 'CONVERSE', bPos);
        b.currentEdge = edge;
        b.edgeProgress = prog;
        b.edgeSide = side;

        a.socialPartner = b;
        b.socialPartner = a;
        const dur = 10 + Math.random() * 12;
        a.stateDuration = dur;
        b.stateDuration = dur;
      } else if (scenarioRoll < 0.44 && this.npcs.length + 2 <= targetCount) {
        // Walking Delhi family/friend group (e.g. parent + child or two commuters)
        const leaderCat = Math.random() < 0.5 ? 'FEMALE_PEDESTRIAN' : 'MALE_PEDESTRIAN';
        const leader = this._createNPCInstance(leaderCat, 'WALK_FOOTPATH', candidatePos);
        leader.assignRoadEdge(edge, prog, side, dir);

        const followerCat = Math.random() < 0.42 ? 'CHILD' : Math.random() < 0.72 ? 'FEMALE_PEDESTRIAN' : 'ELDERLY';
        const follower = this._createNPCInstance(followerCat, 'WALK_GROUP', candidatePos.clone().add(new THREE.Vector3(0.8, 0, 0.4)));
        follower.groupLeader = leader;
        follower.groupOffset.set(0.85, 0, -0.45);
        follower.currentEdge = edge;
        follower.edgeProgress = prog;
        follower.edgeSide = side;
      } else if (scenarioRoll < 0.66) {
        // Commuter waiting curbside & ready to hail the player's auto-rickshaw
        const cat = Math.random() < 0.6 ? 'PASSENGER' : Math.random() < 0.8 ? 'BUS_PASSENGER' : 'ELDERLY';
        const commuter = this._createNPCInstance(cat, 'WAIT_HAIL_AUTO', candidatePos);
        commuter.assignRoadEdge(edge, prog, side, dir);
        commuter.stateDuration = 22 + Math.random() * 20;
      } else {
        // Independent diverse Delhi pedestrian (covers remaining categories: Auto/Taxi driver, Delivery, Shopkeeper, Worker)
        const solo = this._createNPCInstance(null, 'WALK_FOOTPATH', candidatePos);
        solo.assignRoadEdge(edge, prog, side, dir);
      }
    }
  }

  /**
   * Relocates an out-of-range NPC onto a fresh road segment near the player so
   * zero new geometry/material allocations occur during long Delhi drives.
   */
  _recycleNPC(npc, focusPos, nearbyEdges) {
    if (npc.isBoarded || npc.isReservedForMission) return;

    // Relocate Traffic Police to a nearby signalized junction if available
    if (npc.profile.category === 'TRAFFIC_POLICE') {
      const nodes = this._getNearbySignalNodes(focusPos, this.spawnRadiusMax);
      if (nodes.length > 0) {
        const chosen = nodes[Math.floor(Math.random() * nodes.length)];
        npc.policeNodeId = chosen.id;
        npc.policeHomePos.set(chosen.x + 9.5, 0.14, chosen.z + 9.5);
        npc.position.copy(npc.policeHomePos);
        npc.rig.root.position.copy(npc.position);
        npc.setState('TRAFFIC_POLICE_DUTY', 999);
        return;
      }
    }

    const edge = nearbyEdges[Math.floor(Math.random() * nearbyEdges.length)];
    const prog = 0.08 + Math.random() * 0.84;
    const side = Math.random() < 0.5 ? 1 : -1;
    const dir = Math.random() < 0.5 ? 1 : -1;

    npc.socialPartner = null;
    npc.groupLeader = null;
    npc.assignRoadEdge(edge, prog, side, dir);

    if (npc.position.distanceTo(focusPos) < this.spawnRadiusMin) return;

    if (npc.profile.category === 'STREET_VENDOR' || npc.profile.category === 'SHOPKEEPER') {
      npc.setState('VENDOR_WORK', 45);
    } else if (npc.profile.canHailAuto && Math.random() < 0.36) {
      npc.setState('WAIT_HAIL_AUTO', 18 + Math.random() * 20);
    } else {
      npc.setState('WALK_FOOTPATH', 12 + Math.random() * 14);
    }
  }

  _enforcePopulationBudget() {
    const budget = this.stateStore.getQualityConfig().maxActiveNPCs;
    while (this.npcs.length > budget) {
      const idx = this.npcs.findIndex((n) => !n.isBoarded && !n.isReservedForMission);
      if (idx === -1) break;
      const [removed] = this.npcs.splice(idx, 1);
      if (removed.rig.root.parent) removed.rig.root.parent.remove(removed.rig.root);
      removed.rig.dispose?.();
    }
  }

  // ===========================================================================
  // PUBLIC APIS FOR MISSION MANAGER (CHUNK 011) & TRAFFIC AI (CHUNK 009)
  // ===========================================================================

  /**
   * Finds the closest available Indian commuter/passenger hailing or waiting
   * near the player's auto-rickshaw.
   */
  findNearestHailingPassenger(worldPos, maxDist = 14) {
    let best = null;
    let bestDist = maxDist;
    for (const npc of this.npcs) {
      if (npc.isBoarded || npc.isReservedForMission || !npc.profile.canHailAuto) continue;
      if (!['WAIT_HAIL_AUTO', 'WALK_FOOTPATH', 'CONVERSE'].includes(npc.state)) continue;
      const d = npc.position.distanceTo(worldPos);
      if (d < bestDist) {
        bestDist = d;
        best = npc;
      }
    }
    return best;
  }

  /**
   * Ensures a waiting mission passenger exists near a requested Delhi landmark pickup point.
   */
  spawnMissionPassengerAt(landmarkId) {
    const lm = DELHI_LANDMARKS.find((l) => l.id === landmarkId) || DELHI_LANDMARKS[0];
    const p = new THREE.Vector3(lm.pickupPoint.x, 0.14, lm.pickupPoint.z);
    const npc = this._createNPCInstance('PASSENGER', 'WAIT_HAIL_AUTO', p);
    npc.isReservedForMission = true;
    npc.stateDuration = 999;
    return npc;
  }

  getActiveNPCs() {
    return this.npcs;
  }

  update(dt, focusPos) {
    if (!focusPos) return;

    if (this._playerVehicle) {
      this._playerVehicle.getPosition(this._vehPos);
      this._playerVehicle.getForwardDirection(this._vehFwd);
    } else {
      this._vehPos.copy(focusPos);
    }
    const vehSpeedKmh = this._playerVehicle ? this._playerVehicle.getSpeedKmh() : 0;

    // Periodic streaming & recycling check (~1.2 Hz)
    this._rebalanceTimer += dt;
    if (this._rebalanceTimer >= 0.8) {
      this._rebalanceTimer = 0;
      const budget = this.stateStore.getQualityConfig().maxActiveNPCs;
      const nearbyEdges = this._getNearbyEdges(focusPos, this.spawnRadiusMax);

      if (this.npcs.length < budget) {
        this._spawnNearbyBatch(focusPos, Math.min(budget, this.npcs.length + 6), false);
      }

      for (const npc of this.npcs) {
        if (npc.isBoarded || npc.isReservedForMission) continue;
        if (npc.position.distanceTo(focusPos) > this.recycleRadius) {
          this._recycleNPC(npc, focusPos, nearbyEdges);
        }
      }
    }

    const ctx = {
      vehiclePos: this._vehPos,
      vehicleFwd: this._vehFwd,
      vehicleSpeedKmh: vehSpeedKmh,
      nearbyNPCs: this.npcs,
      onPoliceChallan: (challan) => {
        this.stateStore.state.player.cashINR = Math.max(0, this.stateStore.state.player.cashINR - challan.fineINR);
        this.stateStore.state.player.challansPaid += 1;
        this.eventBus.emit(EVENTS.TRAFFIC_CHALLAN, challan);
      }
    };

    // Update NPCs with distance-based LOD animation throttling for smooth Android FPS
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      if (npc.isBoarded) {
        npc.update(dt, ctx);
        continue;
      }
      const distSq = npc.position.distanceToSquared(focusPos);
      if (distSq > 135 * 135) {
        npc.rig.root.visible = false;
        continue;
      }
      npc.rig.root.visible = true;
      npc.update(dt, ctx);
    }
  }

  dispose() {
    this._unsubCollision?.();
    this._unsubHorn?.();
    this._unsubQuality?.();
    for (const npc of this.npcs) {
      if (npc.rig.root.parent) npc.rig.root.parent.remove(npc.rig.root);
      npc.rig.dispose?.();
    }
    this.npcs = [];
    this.builder.dispose();
    this.scene.remove(this.root);
  }
}
