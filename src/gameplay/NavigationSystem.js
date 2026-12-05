import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { EVENTS } from '../core/EventBus.js';

/**
 * Real-Time Delhi A* GPS Navigation & Wrong-Route Detection System.
 *
 * Responsibilities:
 *  - Computes shortest road-network waypoints via `RoadNetwork.findShortestPath`
 *  - Renders subtle, realistic 3D road-level navigation guidance ribbons & destination
 *    drop-off/pickup ground rings (zero cartoonish floating arrows blocking the road)
 *  - Computes live turn-by-turn guidance (`STRAIGHT`, `LEFT`, `RIGHT`, `UTURN`, `ARRIVING`)
 *  - Detects Wrong-Route deviations (both lateral distance > 48m AND sustained driving
 *    away from the active waypoint) and emits `EVENTS.PASSENGER_WRONG_ROUTE`
 *  - Auto-reroutes smoothly if the driver chooses a different Delhi arterial road
 *  - Exposes live route polyline & telemetry for `MinimapRenderer` & `HUDManager` (CHUNK 013)
 */
export class NavigationSystem {
  constructor({ scene, roadNetwork, eventBus }) {
    this.scene = scene;
    this.roadNetwork = roadNetwork;
    this.eventBus = eventBus;

    this.root = new THREE.Group();
    this.root.name = 'DelhiGPSNavigation';
    this.scene.add(this.root);

    this.isActive = false;
    this.destination = null; // { x, z, name, hindiName, mode: 'PICKUP' | 'DROPOFF' }
    this.waypoints = [];     // Array<{ x, z, nodeId }>
    this.currentWaypointIdx = 0;

    // Live navigation readout
    this.remainingMeters = 0;
    this.totalRouteMeters = 0;
    this.nextTurnInstruction = 'Proceed along route';
    this.isOffRoute = false;

    // Wrong-route detection accumulators
    this._lastDistToNext = Infinity;
    this._movingAwayTimer = 0;
    this._offRouteCooldown = 0;
    this._rerouteTimer = 0;
    this._clock = 0;

    // 3D visual elements
    this._routeLine = null;
    this._beaconGroup = null;
    this._beaconRingMat = null;
    this._beaconPillarMat = null;

    this._initVisuals();
  }

  _initVisuals() {
    // Glowing ground-level beacon ring for Pickup (Amber) or Drop-off (Emerald)
    this._beaconGroup = new THREE.Group();
    this._beaconGroup.visible = false;

    const ringGeom = new THREE.RingGeometry(2.6, 3.35, 36);
    ringGeom.rotateX(-Math.PI / 2);
    this._beaconRingMat = new THREE.MeshBasicMaterial({
      color: 0x35c972,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ringMesh = new THREE.Mesh(ringGeom, this._beaconRingMat);
    ringMesh.position.y = 0.08;
    this._beaconGroup.add(ringMesh);

    const innerRingGeom = new THREE.RingGeometry(1.1, 1.45, 28);
    innerRingGeom.rotateX(-Math.PI / 2);
    const innerRing = new THREE.Mesh(innerRingGeom, this._beaconRingMat);
    innerRing.position.y = 0.09;
    this._beaconGroup.add(innerRing);

    const pillarGeom = new THREE.CylinderGeometry(0.18, 0.45, 16, 12, 1, true);
    this._beaconPillarMat = new THREE.MeshBasicMaterial({
      color: 0x35c972,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const pillar = new THREE.Mesh(pillarGeom, this._beaconPillarMat);
    pillar.position.y = 8.0;
    this._beaconGroup.add(pillar);

    this.root.add(this._beaconGroup);
  }

  /**
   * Starts GPS guidance from `startPos` to `destination` ({ x, z, name, hindiName, mode }).
   */
  setRoute(startPos, destination) {
    if (!startPos || !destination) return;
    this.destination = { ...destination };
    this.waypoints = this.roadNetwork.findShortestPath(startPos, destination);
    this.currentWaypointIdx = 0;
    this.isActive = true;
    this.isOffRoute = false;
    this._movingAwayTimer = 0;
    this._rerouteTimer = 0;
    this._lastDistToNext = Infinity;

    this.totalRouteMeters = this._computePolylineLength(this.waypoints);
    this.remainingMeters = this.totalRouteMeters;

    const colorHex = destination.mode === 'PICKUP' ? 0xe6b122 : 0x32c76b;
    this._beaconRingMat.color.setHex(colorHex);
    this._beaconPillarMat.color.setHex(colorHex);
    this._beaconGroup.position.set(destination.x, 0, destination.z);
    this._beaconGroup.visible = true;

    this._rebuildRouteRibbon(startPos, colorHex);
  }

  clearRoute() {
    this.isActive = false;
    this.destination = null;
    this.waypoints = [];
    this.currentWaypointIdx = 0;
    this.remainingMeters = 0;
    this.totalRouteMeters = 0;
    this.isOffRoute = false;
    this.nextTurnInstruction = '';
    this._beaconGroup.visible = false;
    this._disposeRouteLine();
  }

  _disposeRouteLine() {
    if (!this._routeLine) return;
    this.root.remove(this._routeLine);
    this._routeLine.geometry.dispose();
    this._routeLine.material.dispose();
    this._routeLine = null;
  }

  _rebuildRouteRibbon(startPos, colorHex) {
    this._disposeRouteLine();
    if (!this.waypoints || this.waypoints.length === 0) return;

    const pts = [new THREE.Vector3(startPos.x, 0.16, startPos.z)];
    for (let i = this.currentWaypointIdx; i < this.waypoints.length; i++) {
      const wp = this.waypoints[i];
      pts.push(new THREE.Vector3(wp.x, 0.16, wp.z));
    }

    if (pts.length < 2) return;

    // Build a clean road-hugging ribbon strip (1.15m wide) along the GPS path
    const positions = [];
    const indices = [];
    const halfWidth = 0.58;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dirX = next.x - prev.x;
      const dirZ = next.z - prev.z;
      const len = Math.hypot(dirX, dirZ) || 1;
      const perpX = dirZ / len;
      const perpZ = -dirX / len;

      positions.push(p.x + perpX * halfWidth, 0.14, p.z + perpZ * halfWidth);
      positions.push(p.x - perpX * halfWidth, 0.14, p.z - perpZ * halfWidth);

      if (i < pts.length - 1) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);

    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    this._routeLine = new THREE.Mesh(geom, mat);
    this._routeLine.renderOrder = 2;
    this.root.add(this._routeLine);
  }

  _computePolylineLength(pts) {
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    }
    return total;
  }

  _pointToSegmentDist(px, pz, ax, az, bx, bz) {
    const vx = bx - ax;
    const vz = bz - az;
    const lenSq = vx * vx + vz * vz;
    if (lenSq < 0.001) return Math.hypot(px - ax, pz - az);
    const t = THREE.MathUtils.clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
    return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
  }

  /**
   * Computes minimum lateral distance from player position to the active route polyline.
   */
  _distanceToActiveRoute(pos) {
    if (this.waypoints.length === 0) return 0;
    if (this.waypoints.length === 1) {
      return Math.hypot(pos.x - this.waypoints[0].x, pos.z - this.waypoints[0].z);
    }
    let minD = Infinity;
    const startIdx = Math.max(0, this.currentWaypointIdx - 1);
    for (let i = startIdx; i < this.waypoints.length - 1; i++) {
      const d = this._pointToSegmentDist(
        pos.x,
        pos.z,
        this.waypoints[i].x,
        this.waypoints[i].z,
        this.waypoints[i + 1].x,
        this.waypoints[i + 1].z
      );
      if (d < minD) minD = d;
    }
    return minD;
  }

  /**
   * Updates waypoint progression, turn guidance, beacon pulse, and Wrong-Route alerts.
   */
  update(dt, playerPos, playerFwd, playerSpeedKmh, hasPassengerOnboard = false) {
    this._clock += dt;
    if (this._offRouteCooldown > 0) this._offRouteCooldown -= dt;

    if (!this.isActive || !this.destination || !playerPos) return;

    // Gentle pulse on destination beacon ring
    const pulse = 1 + Math.sin(this._clock * 3.4) * 0.07;
    this._beaconGroup.scale.set(pulse, 1, pulse);

    // Advance passed waypoints
    while (this.currentWaypointIdx < this.waypoints.length - 1) {
      const wp = this.waypoints[this.currentWaypointIdx];
      const d = Math.hypot(playerPos.x - wp.x, playerPos.z - wp.z);
      if (d < 24) {
        this.currentWaypointIdx += 1;
        this._lastDistToNext = Infinity;
      } else {
        break;
      }
    }

    const nextWp = this.waypoints[this.currentWaypointIdx] || this.destination;
    const distToNext = Math.hypot(playerPos.x - nextWp.x, playerPos.z - nextWp.z);

    // Calculate remaining meters along waypoints to destination
    let rem = distToNext;
    for (let i = this.currentWaypointIdx; i < this.waypoints.length - 1; i++) {
      rem += Math.hypot(
        this.waypoints[i + 1].x - this.waypoints[i].x,
        this.waypoints[i + 1].z - this.waypoints[i].z
      );
    }
    this.remainingMeters = rem;

    // Compute intuitive turn instruction relative to auto-rickshaw heading
    if (rem < 35) {
      this.nextTurnInstruction =
        this.destination.mode === 'PICKUP'
          ? `Stop ahead for passenger (${Math.round(rem)} m)`
          : `Arriving at ${this.destination.name} (${Math.round(rem)} m)`;
    } else if (playerFwd) {
      const toX = nextWp.x - playerPos.x;
      const toZ = nextWp.z - playerPos.z;
      const toLen = Math.hypot(toX, toZ) || 1;
      const nx = toX / toLen;
      const nz = toZ / toLen;
      const dot = nx * playerFwd.x + nz * playerFwd.z;
      // Right-handed Y-up: fwd x toVec -> Y > 0 means target is to the LEFT
      const crossY = playerFwd.z * nx - playerFwd.x * nz;

      if (dot < -0.35) {
        this.nextTurnInstruction = `Take U-Turn back toward ${this.destination.name}`;
      } else if (crossY > 0.36) {
        this.nextTurnInstruction = `Turn Left in ${Math.round(distToNext)} m`;
      } else if (crossY < -0.36) {
        this.nextTurnInstruction = `Turn Right in ${Math.round(distToNext)} m`;
      } else {
        this.nextTurnInstruction = `Continue Straight (${Math.round(rem)} m)`;
      }
    }

    // Wrong-Route Detection (only complains when carrying a live passenger)
    const lateralDeviation = this._distanceToActiveRoute(playerPos);
    const movingAway =
      playerSpeedKmh > 14 &&
      this._lastDistToNext < Infinity &&
      distToNext > this._lastDistToNext + 0.08;
    this._lastDistToNext = distToNext;

    if (movingAway) {
      this._movingAwayTimer += dt;
    } else {
      this._movingAwayTimer = Math.max(0, this._movingAwayTimer - dt * 1.5);
    }

    const deviated =
      lateralDeviation > CONFIG.DIALOGUE.wrongRouteDistanceThresholdMeters ||
      this._movingAwayTimer > 3.6;

    this.isOffRoute = deviated;

    if (deviated && hasPassengerOnboard && this._offRouteCooldown <= 0) {
      this._offRouteCooldown = 14.0;
      this.eventBus.emit(EVENTS.PASSENGER_WRONG_ROUTE, {
        lateralDeviationMeters: Math.round(lateralDeviation),
        movingAway: this._movingAwayTimer > 3.6,
        destinationName: this.destination.name
      });
    }

    // Smoothly auto-recalculate route if player deviated far (> 72m) so GPS stays accurate
    if (lateralDeviation > 72) {
      this._rerouteTimer += dt;
      if (this._rerouteTimer >= 2.2) {
        this._rerouteTimer = 0;
        const colorHex = this.destination.mode === 'PICKUP' ? 0xe6b122 : 0x32c76b;
        this.waypoints = this.roadNetwork.findShortestPath(playerPos, this.destination);
        this.currentWaypointIdx = 0;
        this._rebuildRouteRibbon(playerPos, colorHex);
      }
    } else {
      this._rerouteTimer = 0;
    }
  }

  getRoutePoints() {
    return this.waypoints;
  }

  getSnapshot() {
    return {
      isActive: this.isActive,
      destination: this.destination,
      remainingMeters: Math.round(this.remainingMeters),
      totalRouteMeters: Math.round(this.totalRouteMeters),
      nextTurnInstruction: this.nextTurnInstruction,
      isOffRoute: this.isOffRoute,
      waypoints: this.waypoints
    };
  }

  dispose() {
    this.clearRoute();
    this._beaconRingMat?.dispose();
    this._beaconPillarMat?.dispose();
    this.scene.remove(this.root);
  }
}
