import * as THREE from 'three';

/**
 * Intelligent Delhi Traffic Vehicle AI Controller.
 *
 * Implements realistic Indian road-network behavior:
 *  - Authentic Indian Left-Hand Traffic (LHT) lane alignment along `RoadNetwork` edges
 *  - Multi-lane support on wide ARTERIAL avenues (outer slow lane + inner overtaking lane)
 *  - Signal-aware stopping before RED & YELLOW Delhi traffic lights
 *  - Dynamic collision avoidance for vehicles ahead, player auto-rickshaw, and crossing NPCs
 *  - Realistic overtaking of slow e-rickshaws / trucks when the adjacent lane is clear
 *  - Impatient Delhi horn triggers when blocked in traffic congestion or cut off by player
 *  - Rare, realistic wrong-way commuter scooter/e-rickshaw edge hazard on bazaar streets
 *  - Synchronized Rapier3D kinematic collider for true physical impact & damage response
 */
export class TrafficAI {
  constructor({
    vehicleModel,
    roadNetwork,
    physicsWorld,
    initialEdge,
    dir = 1,
    progress = 0.5,
    isWrongWay = false
  }) {
    this.model = vehicleModel;
    this.spec = vehicleModel.spec;
    this.root = vehicleModel.root;
    this.roadNetwork = roadNetwork;
    this.physics = physicsWorld;

    this.edge = initialEdge;
    this.dir = dir; // +1 (from->to) or -1 (to->from)
    this.progress = THREE.MathUtils.clamp(progress, 0.08, 0.92);
    this.isWrongWay = isWrongWay;

    // Lane selection: 0 = outer left slow lane, 1 = inner fast/overtaking lane
    this.laneIndex = this.spec.id === 'bus' || this.spec.id === 'truck' || this.spec.id === 'erickshaw'
      ? 0
      : Math.random() < 0.55 ? 0 : 1;
    this.currentLaneOffset = 0;
    this.targetLaneOffset = 0;
    this.overtakeTimer = 0;

    // Kinematics
    this.maxSpeedMs = (this.spec.maxSpeedKmh / 3.6) * (0.85 + Math.random() * 0.22);
    if (this.isWrongWay) this.maxSpeedMs *= 0.62;
    this.speedMs = this.maxSpeedMs * 0.65;
    this.isBraking = false;
    this.isStoppedBySignal = false;
    this.blockedTimer = 0;
    this.hornCooldown = 2 + Math.random() * 6;

    this.position = new THREE.Vector3();
    this.yaw = 0;
    this._quat = new THREE.Quaternion();
    this._up = new THREE.Vector3(0, 1, 0);

    // Create Rapier3D kinematic collider matching real vehicle dimensions
    this._computeRoadPose(this.position, true);
    this.currentLaneOffset = this.targetLaneOffset;
    this._computeRoadPose(this.position, false);

    const phys = this.physics.createKinematicBox(
      this.position.x,
      this.spec.height * 0.5,
      this.position.z,
      this.spec.width * 0.48,
      this.spec.height * 0.48,
      this.spec.length * 0.48,
      {
        type: 'traffic_vehicle',
        label: this.spec.label,
        entity: this
      }
    );
    this.rigidBody = phys.rigidBody;
    this.collider = phys.collider;

    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
  }

  _computeTargetLaneOffset(edge, laneIdx) {
    // In Three.js Y-up right-handed coordinates: Up(0,1,0) x Forward(dx,0,dz) = (+dz, 0, -dx) = LEFT!
    // Indian LHT places vehicles on the LEFT half (+perp) of their travel direction.
    const halfW = edge.width * 0.5;
    let offset;
    if (edge.type === 'ARTERIAL' && edge.width >= 15) {
      offset = laneIdx === 1 ? halfW * 0.34 : halfW * 0.68;
    } else if (edge.type === 'PRIMARY') {
      offset = halfW * 0.52;
    } else {
      offset = halfW * 0.46;
    }

    // Wrong-way Delhi scooter/e-rickshaw hugs the far-right opposite curb edge
    if (this.isWrongWay) {
      return -(halfW - 1.35);
    }
    return offset;
  }

  _computeRoadPose(outPos, snapYaw = false) {
    const e = this.edge;
    const travelX = e.dirX * this.dir;
    const travelZ = e.dirZ * this.dir;

    // Left-hand perpendicular to travel direction
    const leftX = travelZ;
    const leftZ = -travelX;

    this.targetLaneOffset = this._computeTargetLaneOffset(e, this.laneIndex);
    const dist = this.progress * e.length;

    outPos.set(
      e.ax + e.dirX * dist + leftX * this.currentLaneOffset,
      0.03,
      e.az + e.dirZ * dist + leftZ * this.currentLaneOffset
    );

    const desiredYaw = Math.atan2(travelX, travelZ);
    if (snapYaw) {
      this.yaw = desiredYaw;
    }
    return desiredYaw;
  }

  _chooseNextEdge() {
    const arrivedNodeId = this.dir > 0 ? this.edge.to : this.edge.from;
    const options = this.roadNetwork.adjacency.get(arrivedNodeId) || [];
    if (options.length === 0) {
      this.dir *= -1;
      return;
    }

    // Filter out narrow bazaar lanes for large buses/trucks and avoid immediate U-turns
    const filtered = options.filter((opt) => {
      if (opt.edge.id === this.edge.id) return false;
      if ((this.spec.id === 'bus' || this.spec.id === 'truck') && opt.edge.type === 'BAZAAR') {
        return false;
      }
      return true;
    });

    const pool = filtered.length > 0 ? filtered : options;
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    this.edge = chosen.edge;
    if (chosen.edge.from === arrivedNodeId) {
      this.dir = 1;
      this.progress = 0.04;
    } else {
      this.dir = -1;
      this.progress = 0.96;
    }

    // Clear wrong-way state after completing one bazaar block so it remains a subtle occasional hazard
    if (this.isWrongWay && Math.random() < 0.7) {
      this.isWrongWay = false;
    }
  }

  /**
   * Relocates this vehicle cleanly onto a fresh Delhi road edge during streaming recycling.
   */
  relocateToEdge(edge, dir, progress, wrongWay = false) {
    this.edge = edge;
    this.dir = dir;
    this.progress = THREE.MathUtils.clamp(progress, 0.08, 0.92);
    this.isWrongWay = wrongWay && this.spec.canWrongWay;
    this.overtakeTimer = 0;
    this.blockedTimer = 0;
    this.speedMs = this.maxSpeedMs * 0.55;
    this.targetLaneOffset = this._computeTargetLaneOffset(edge, this.laneIndex);
    this.currentLaneOffset = this.targetLaneOffset;
    this._computeRoadPose(this.position, true);
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
    this.syncPhysicsImmediate();
  }

  syncPhysicsImmediate() {
    if (!this.rigidBody) return;
    this._quat.setFromAxisAngle(this._up, this.yaw);
    this.rigidBody.setTranslation(
      { x: this.position.x, y: this.spec.height * 0.5, z: this.position.z },
      true
    );
    this.rigidBody.setRotation(
      { x: this._quat.x, y: this._quat.y, z: this._quat.z, w: this._quat.w },
      true
    );
  }

  fixedUpdate() {
    if (!this.rigidBody) return;
    this._quat.setFromAxisAngle(this._up, this.yaw);
    this.rigidBody.setNextKinematicTranslation({
      x: this.position.x,
      y: this.spec.height * 0.5,
      z: this.position.z
    });
    this.rigidBody.setNextKinematicRotation({
      x: this._quat.x,
      y: this._quat.y,
      z: this._quat.z,
      w: this._quat.w
    });
  }

  /**
   * Evaluates traffic signals, vehicles ahead, player auto-rickshaw, and crossing
   * pedestrians to compute desired speed, lane overtaking, and Delhi horn usage.
   */
  update(dt, ctx) {
    const {
      allTraffic,
      playerPos,
      playerLength = 2.7,
      crossingNPCs,
      isNightOrRain,
      onTrafficHorn
    } = ctx;

    if (this.hornCooldown > 0) this.hornCooldown -= dt;
    if (this.overtakeTimer > 0) this.overtakeTimer -= dt;

    const e = this.edge;
    const travelX = e.dirX * this.dir;
    const travelZ = e.dirZ * this.dir;
    const distToEnd = (this.dir > 0 ? 1 - this.progress : this.progress) * e.length;

    let desiredSpeed = this.maxSpeedMs;
    this.isStoppedBySignal = false;
    let blockedByEntity = false;
    let slowerVehicleAhead = null;

    // 1. Signal-Aware Delhi Intersection Stopping
    const nextNodeId = this.dir > 0 ? e.to : e.from;
    const nextNode = this.roadNetwork.nodes.get(nextNodeId);
    if (nextNode?.signal && distToEnd > 11.5 && distToEnd < 26.0 && !this.isWrongWay) {
      const axis = Math.abs(travelZ) >= Math.abs(travelX) ? 'NS' : 'EW';
      const sig = this.roadNetwork.getSignalState(nextNodeId, axis);
      if (sig === 'RED' || (sig === 'YELLOW' && distToEnd > 16.0)) {
        this.isStoppedBySignal = true;
        desiredSpeed = 0;
      }
    }

    // Slow gently when rounding a junction turn
    if (distToEnd < 16.0 && !this.isStoppedBySignal) {
      desiredSpeed = Math.min(desiredSpeed, 7.5);
    }

    // 2. Forward Sensor Scan: Other Traffic Vehicles
    const safeGap = this.spec.length * 0.55 + 4.4;
    const scanDist = safeGap + this.speedMs * 1.35;

    for (let i = 0; i < allTraffic.length; i++) {
      const other = allTraffic[i];
      if (other === this) continue;

      const dx = other.position.x - this.position.x;
      const dz = other.position.z - this.position.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > scanDist * scanDist) continue;

      const forwardProj = dx * travelX + dz * travelZ;
      if (forwardProj <= 0.5) continue;

      const lateralProj = Math.abs(dx * travelZ - dz * travelX);
      const combinedHalfW = (this.spec.width + other.spec.width) * 0.5 + 0.55;
      if (lateralProj < combinedHalfW) {
        const bumperDist = forwardProj - (this.spec.length + other.spec.length) * 0.5;
        if (bumperDist < 3.6) {
          desiredSpeed = 0;
          blockedByEntity = true;
        } else if (bumperDist < scanDist) {
          const matchSpeed = Math.min(desiredSpeed, other.speedMs * 0.92);
          desiredSpeed = Math.min(desiredSpeed, matchSpeed);
          if (other.speedMs < this.maxSpeedMs * 0.72) {
            slowerVehicleAhead = other;
          }
        }
      }
    }

    // 3. Forward Sensor Scan: Player Auto-Rickshaw
    if (playerPos) {
      const dx = playerPos.x - this.position.x;
      const dz = playerPos.z - this.position.z;
      const forwardProj = dx * travelX + dz * travelZ;
      if (forwardProj > 0.4 && forwardProj < scanDist + 3.0) {
        const lateralProj = Math.abs(dx * travelZ - dz * travelX);
        const halfW = this.spec.width * 0.5 + 0.95;
        if (lateralProj < halfW) {
          const bumperDist = forwardProj - (this.spec.length + playerLength) * 0.5;
          if (bumperDist < 3.8) {
            desiredSpeed = 0;
            blockedByEntity = true;
          } else if (bumperDist < scanDist) {
            desiredSpeed = Math.min(desiredSpeed, Math.max(0, (bumperDist - 3.4) * 1.4));
            blockedByEntity = bumperDist < 7.5;
          }
        }
      }
    }

    // 4. Pedestrian Road-Crossing Yielding
    if (crossingNPCs && crossingNPCs.length > 0) {
      for (let i = 0; i < crossingNPCs.length; i++) {
        const npc = crossingNPCs[i];
        const dx = npc.position.x - this.position.x;
        const dz = npc.position.z - this.position.z;
        const fwd = dx * travelX + dz * travelZ;
        if (fwd > 0.5 && fwd < 12.0) {
          const lat = Math.abs(dx * travelZ - dz * travelX);
          if (lat < this.spec.width * 0.5 + 1.35) {
            desiredSpeed = 0;
            blockedByEntity = true;
            break;
          }
        }
      }
    }

    // 5. Intelligent Overtaking on Wide Arterial Roads
    if (
      slowerVehicleAhead &&
      e.type === 'ARTERIAL' &&
      e.width >= 15 &&
      !this.isWrongWay &&
      this.overtakeTimer <= 0 &&
      this.spec.id !== 'bus' &&
      this.spec.id !== 'truck'
    ) {
      const altLane = this.laneIndex === 0 ? 1 : 0;
      const altOffset = this._computeTargetLaneOffset(e, altLane);
      const laneChangeClear = !allTraffic.some((o) => {
        if (o === this || o.edge !== e || o.dir !== this.dir) return false;
        const distAlong = Math.abs(o.progress - this.progress) * e.length;
        return distAlong < 14 && Math.abs(o.currentLaneOffset - altOffset) < 2.2;
      });
      if (laneChangeClear) {
        this.laneIndex = altLane;
        this.overtakeTimer = 7.0;
      }
    }

    // 6. Smooth Acceleration & Braking + Delhi Horn Behavior
    if (desiredSpeed < this.speedMs) {
      this.speedMs = Math.max(desiredSpeed, this.speedMs - this.spec.brakeMs2 * dt);
      this.isBraking = this.speedMs - desiredSpeed > 0.6 || desiredSpeed < 0.2;
    } else {
      this.speedMs = Math.min(desiredSpeed, this.speedMs + this.spec.accelMs2 * dt);
      this.isBraking = false;
    }

    if (blockedByEntity && !this.isStoppedBySignal) {
      this.blockedTimer += dt;
      if (this.blockedTimer > 1.8 && this.hornCooldown <= 0) {
        this.hornCooldown = 5.5 + Math.random() * 6.5;
        this.blockedTimer = 0;
        onTrafficHorn?.({
          vehicleType: this.spec.id,
          position: this.position.clone()
        });
      }
    } else {
      this.blockedTimer = Math.max(0, this.blockedTimer - dt);
    }

    // 7. Advance Along Road Network Edge
    const deltaProgress = (this.speedMs * dt) / Math.max(10, e.length);
    this.progress += this.dir * deltaProgress;

    if ((this.dir > 0 && this.progress >= 0.97) || (this.dir < 0 && this.progress <= 0.03)) {
      this._chooseNextEdge();
    }

    // Smooth lateral lane transition & yaw alignment
    this.targetLaneOffset = this._computeTargetLaneOffset(this.edge, this.laneIndex);
    this.currentLaneOffset = THREE.MathUtils.lerp(
      this.currentLaneOffset,
      this.targetLaneOffset,
      Math.min(1, dt * 3.4)
    );

    const desiredYaw = this._computeRoadPose(this.position, false);
    let yawDiff = desiredYaw - this.yaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.yaw += yawDiff * Math.min(1, dt * 6.8);

    // 8. Sync Visual Transform, Wheel Spin & Lights
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;

    const wheelSpin = (this.speedMs * dt) / Math.max(0.15, this.spec.wheelRadius);
    for (let i = 0; i < this.model.wheels.length; i++) {
      this.model.wheels[i].rotation.x += wheelSpin;
    }

    if (this.model.brakeLightMat) {
      this.model.brakeLightMat.emissiveIntensity = this.isBraking ? 2.5 : isNightOrRain ? 0.65 : 0.15;
    }
    if (this.model.headlightMat) {
      this.model.headlightMat.emissiveIntensity = isNightOrRain || this.isWrongWay ? 2.6 : 0.25;
    }
  }

  dispose() {
    if (this.rigidBody) {
      this.physics.removeRigidBody(this.rigidBody);
      this.rigidBody = null;
      this.collider = null;
    }
    if (this.root.parent) {
      this.root.parent.remove(this.root);
    }
  }
}
