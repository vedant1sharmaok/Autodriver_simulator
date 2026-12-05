import * as THREE from 'three';

/**
 * Contextual Finite State Machine (FSM) for Individual Delhi NPCs.
 *
 * Drives authentic Indian street behaviors grounded in real Delhi road geometry:
 *  - WALK_FOOTPATH: Purposeful navigation along footpath edges with junction transitions
 *  - WALK_GROUP: Coordinated 2-3 person family/commuter group walking
 *  - CROSS_ROAD: Signal-aware & vehicle-aware road crossing near intersections
 *  - CONVERSE: Paired street conversations facing a partner with Indian gestures
 *  - SHOP_BARGAIN: Market shoppers bargaining with roadside stall vendors
 *  - VENDOR_WORK: Street vendors & shopkeepers tending stalls & calling customers
 *  - WAIT_HAIL_AUTO: Curbside commuters watching & waving down approaching auto-rickshaw
 *  - TRAFFIC_POLICE_DUTY: Delhi Traffic Police directing junction traffic & issuing challans
 *  - REACT_DANGER: Urgent recoil & sidestep back onto footpath from oncoming vehicles
 *  - ARGUE_FRUSTRATED: Emphatic Delhi roadside scolding after horn spam or near-misses
 *  - GATHER_ACCIDENT: Bystanders gathering in a safe ring around collisions
 *  - BOARDING / SEATED_PASSENGER / EXITING_AUTO: Full passenger mission lifecycle
 */
export class NPCAIController {
  constructor({ rig, animator, roadNetwork, startPos, initialState = 'WALK_FOOTPATH' }) {
    this.rig = rig;
    this.profile = rig.profile;
    this.animator = animator;
    this.roadNetwork = roadNetwork;

    this.position = startPos.clone();
    this.yaw = 0;
    this.state = initialState;
    this.previousState = initialState;
    this.stateTimer = 0;
    this.stateDuration = 8 + Math.random() * 14;

    // Footpath navigation state
    this.currentEdge = null;
    this.edgeDirection = 1; // +1 (from->to) or -1 (to->from)
    this.edgeSide = Math.random() < 0.5 ? 1 : -1; // Left or right footpath
    this.edgeProgress = 0.2 + Math.random() * 0.6;
    this.lateralJitter = (Math.random() - 0.5) * 1.1;

    // Group walking & social partner links
    this.groupLeader = null;
    this.groupOffset = new THREE.Vector3();
    this.socialPartner = null;

    // Road crossing state
    this.crossTarget = new THREE.Vector3();
    this.crossStartSide = 1;

    // Accident gathering & danger evasion targets
    this.interestPoint = new THREE.Vector3();
    this.evadeTarget = new THREE.Vector3();
    this.frustrationCooldown = 0;

    // Traffic police junction anchor & enforcement cooldown
    this.policeNodeId = null;
    this.policeHomePos = startPos.clone();
    this.challanCooldown = 0;

    // Passenger mission hooks (controlled by MissionManager in CHUNK 011)
    this.isReservedForMission = false;
    this.isBoarded = false;
    this.boardTargetSocket = null;
    this.vehicleRef = null;
    this.boardDoorWorldPos = new THREE.Vector3();
    this.exitWalkTarget = new THREE.Vector3();

    // Scratch vectors for zero-GC updates
    this._targetPos = new THREE.Vector3();
    this._toTarget = new THREE.Vector3();
    this._avoidVec = new THREE.Vector3();
    this._tmpVec = new THREE.Vector3();

    this.rig.root.position.copy(this.position);
  }

  assignRoadEdge(edge, progress = 0.5, side = 1, dir = 1) {
    this.currentEdge = edge;
    this.edgeProgress = THREE.MathUtils.clamp(progress, 0.05, 0.95);
    this.edgeSide = side;
    this.edgeDirection = dir;
    this._computeFootpathPoint(this.currentEdge, this.edgeProgress, this.edgeSide, this.position);
    this.yaw = Math.atan2(edge.dirX * dir, edge.dirZ * dir);
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;
  }

  _computeFootpathPoint(edge, progress, side, out) {
    const dist = progress * edge.length;
    const fpOffset = edge.width * 0.5 + 1.45 + this.lateralJitter * 0.5;
    const perpX = edge.dirZ * side;
    const perpZ = -edge.dirX * side;
    out.set(
      edge.ax + edge.dirX * dist + perpX * fpOffset,
      0.14, // Footpath height
      edge.az + edge.dirZ * dist + perpZ * fpOffset
    );
    return out;
  }

  setState(nextState, durationSec = null) {
    if (this.isBoarded && nextState !== 'SEATED_PASSENGER' && nextState !== 'EXITING_AUTO') {
      return;
    }
    this.previousState = this.state;
    this.state = nextState;
    this.stateTimer = 0;
    this.stateDuration = durationSec !== null ? durationSec : 8 + Math.random() * 14;
  }

  /**
   * Triggers bystander gathering around a nearby Delhi traffic collision.
   */
  notifyNearbyAccident(accidentPos) {
    if (
      this.isBoarded ||
      this.isReservedForMission ||
      this.state === 'TRAFFIC_POLICE_DUTY' ||
      this.state === 'REACT_DANGER'
    ) {
      return;
    }
    const dist = this.position.distanceTo(accidentPos);
    if (dist > 34 || dist < 2.2) return;

    // Pick a respectful safe spectator spot 4.5m–7.8m around the impact site
    const angle = Math.atan2(this.position.z - accidentPos.z, this.position.x - accidentPos.x) +
      (Math.random() - 0.5) * 0.45;
    const ringRadius = 4.6 + Math.random() * 3.2;
    this.interestPoint.set(
      accidentPos.x + Math.cos(angle) * ringRadius,
      0.04,
      accidentPos.z + Math.sin(angle) * ringRadius
    );
    this.setState('GATHER_ACCIDENT', 11 + Math.random() * 7);
  }

  /**
   * Reacts to loud Delhi auto-rickshaw honking nearby.
   */
  notifyHornNearby(hornPos) {
    if (this.isBoarded || this.state === 'SEATED_PASSENGER') return;
    const dist = this.position.distanceTo(hornPos);
    if (dist > 14) return;

    if (this.state === 'CROSS_ROAD') {
      // Hurry across the road when honked at
      this.stateTimer += 0.5;
    } else if (dist < 6.5 && this.frustrationCooldown <= 0 && this.state !== 'TRAFFIC_POLICE_DUTY') {
      this.frustrationCooldown = 12;
      this.interestPoint.copy(hornPos);
      this.setState('ARGUE_FRUSTRATED', 3.4 + Math.random() * 2.0);
    }
  }

  /**
   * Begins walking toward the open left side of the player's auto-rickshaw to board.
   */
  beginBoarding(vehiclePhysics, seatSocket) {
    this.isReservedForMission = true;
    this.vehicleRef = vehiclePhysics;
    this.boardTargetSocket = seatSocket;
    this.setState('BOARDING', 15);
  }

  /**
   * Immediately seats the passenger inside the rear cabin socket.
   */
  seatInsideAuto(seatSocket) {
    this.isBoarded = true;
    this.isReservedForMission = true;
    this.boardTargetSocket = seatSocket;
    this.state = 'SEATED_PASSENGER';
    this.rig.root.position.set(0, 0, 0);
    this.rig.root.rotation.set(0, 0, 0);
    seatSocket.add(this.rig.root);
    this.animator.setState('SEATED');
    this.animator.setMovementSpeed(0);
  }

  /**
   * Unmounts passenger from the rear cabin onto the nearest Delhi footpath and walks away.
   */
  disembarkFromAuto(sceneParent, worldExitPos, walkAwayTarget) {
    if (this.rig.root.parent) {
      this.rig.root.parent.remove(this.rig.root);
    }
    sceneParent.add(this.rig.root);

    this.isBoarded = false;
    this.isReservedForMission = false;
    this.boardTargetSocket = null;
    this.vehicleRef = null;

    this.position.copy(worldExitPos);
    this.position.y = 0.04;
    this.rig.root.position.copy(this.position);
    this.exitWalkTarget.copy(walkAwayTarget);
    this.setState('EXITING_AUTO', 8);
  }

  _pickNextConnectedEdge() {
    if (!this.currentEdge) return;
    const arrivedNodeId = this.edgeDirection > 0 ? this.currentEdge.to : this.currentEdge.from;
    const options = this.roadNetwork.adjacency.get(arrivedNodeId) || [];
    if (options.length === 0) {
      this.edgeDirection *= -1;
      return;
    }

    // Prefer continuing onto a different road rather than immediate U-turn
    const nonReverse = options.filter((o) => o.edge.id !== this.currentEdge.id);
    const chosen = nonReverse.length > 0
      ? nonReverse[Math.floor(Math.random() * nonReverse.length)]
      : options[0];

    this.currentEdge = chosen.edge;
    if (chosen.edge.from === arrivedNodeId) {
      this.edgeDirection = 1;
      this.edgeProgress = 0.06;
    } else {
      this.edgeDirection = -1;
      this.edgeProgress = 0.94;
    }
  }

  _tryStartRoadCrossing(vehiclePos, vehicleSpeedKmh) {
    if (!this.currentEdge || this.isReservedForMission) return false;
    // Don't step directly in front of a fast-moving auto
    if (vehiclePos && this.position.distanceTo(vehiclePos) < 16 && vehicleSpeedKmh > 18) {
      return false;
    }
    this.crossStartSide = this.edgeSide;
    const targetSide = -this.edgeSide;
    this._computeFootpathPoint(this.currentEdge, this.edgeProgress, targetSide, this.crossTarget);
    this.setState('CROSS_ROAD', 14);
    return true;
  }

  _moveToward(target, speedMs, dt, nearbyNPCs, vehiclePos) {
    this._toTarget.subVectors(target, this.position);
    this._toTarget.y = 0;
    const dist = this._toTarget.length();
    if (dist < 0.22) {
      this.animator.setMovementSpeed(0);
      return true;
    }

    this._toTarget.divideScalar(dist);

    // Lightweight local separation from nearby NPCs & auto hull
    this._avoidVec.set(0, 0, 0);
    if (nearbyNPCs) {
      for (let i = 0; i < nearbyNPCs.length; i++) {
        const other = nearbyNPCs[i];
        if (other === this || other.isBoarded) continue;
        const dx = this.position.x - other.position.x;
        const dz = this.position.z - other.position.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.001 && dSq < 1.15) {
          const inv = (1.15 - Math.sqrt(dSq)) / Math.sqrt(dSq);
          this._avoidVec.x += dx * inv * 0.9;
          this._avoidVec.z += dz * inv * 0.9;
        }
      }
    }

    if (vehiclePos && this.state !== 'BOARDING') {
      const dx = this.position.x - vehiclePos.x;
      const dz = this.position.z - vehiclePos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > 0.01 && dSq < 6.25) {
        const d = Math.sqrt(dSq);
        const push = (2.5 - d) * 1.6;
        this._avoidVec.x += (dx / d) * push;
        this._avoidVec.z += (dz / d) * push;
      }
    }

    this._toTarget.add(this._avoidVec).normalize();

    const step = Math.min(dist, speedMs * dt);
    this.position.x += this._toTarget.x * step;
    this.position.z += this._toTarget.z * step;
    this.position.y = THREE.MathUtils.lerp(this.position.y, target.y, Math.min(1, dt * 8));

    // Smooth yaw alignment
    const desiredYaw = Math.atan2(this._toTarget.x, this._toTarget.z);
    let diff = desiredYaw - this.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.yaw += diff * Math.min(1, dt * 8.5);

    this.animator.setMovementSpeed(speedMs);
    return false;
  }

  _facePoint(point, dt) {
    const dx = point.x - this.position.x;
    const dz = point.z - this.position.z;
    if (dx * dx + dz * dz < 0.01) return;
    const desiredYaw = Math.atan2(dx, dz);
    let diff = desiredYaw - this.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.yaw += diff * Math.min(1, dt * 6.5);
  }

  /**
   * Evaluates immediate oncoming vehicle hazard so pedestrians dodge realistically
   * instead of walking robotically into the player's auto-rickshaw.
   */
  _checkDangerReaction(vehiclePos, vehicleFwd, vehicleSpeedKmh) {
    if (
      this.isBoarded ||
      this.state === 'BOARDING' ||
      this.state === 'REACT_DANGER' ||
      this.state === 'TRAFFIC_POLICE_DUTY' ||
      !vehiclePos ||
      vehicleSpeedKmh < 12
    ) {
      return false;
    }

    const dx = this.position.x - vehiclePos.x;
    const dz = this.position.z - vehiclePos.z;
    const dist = Math.hypot(dx, dz);
    const dangerRadius = THREE.MathUtils.clamp(vehicleSpeedKmh * 0.24, 4.2, 11.5);
    if (dist > dangerRadius || dist < 0.2) return false;

    // Check if NPC lies inside the vehicle's forward hazard cone
    const nx = dx / dist;
    const nz = dz / dist;
    const fwdDot = nx * vehicleFwd.x + nz * vehicleFwd.z;
    if (fwdDot < 0.55) return false;

    // Leap sideways out of the auto-rickshaw's trajectory
    const sideDot = nx * -vehicleFwd.z + nz * vehicleFwd.x;
    const dodgeSign = sideDot >= 0 ? 1 : -1;
    this.evadeTarget.set(
      this.position.x + -vehicleFwd.z * dodgeSign * 3.2,
      0.14,
      this.position.z + vehicleFwd.x * dodgeSign * 3.2
    );
    this.interestPoint.copy(vehiclePos);
    this.setState('REACT_DANGER', 1.85);
    return true;
  }

  update(dt, context) {
    const { vehiclePos, vehicleFwd, vehicleSpeedKmh, nearbyNPCs, onPoliceChallan } = context;

    // 1. Seated inside passenger cabin
    if (this.isBoarded || this.state === 'SEATED_PASSENGER') {
      this.animator.setState('SEATED');
      this.animator.update(dt);
      return;
    }

    this.stateTimer += dt;
    if (this.frustrationCooldown > 0) this.frustrationCooldown -= dt;
    if (this.challanCooldown > 0) this.challanCooldown -= dt;

    // 2. Immediate collision-avoidance survival reflex
    this._checkDangerReaction(vehiclePos, vehicleFwd, vehicleSpeedKmh);

    // 3. Finite State Machine Execution
    switch (this.state) {
      case 'REACT_DANGER': {
        this.animator.setState('REACT_DANGER');
        const reached = this._moveToward(this.evadeTarget, this.profile.walkSpeed * 1.95, dt, null, vehiclePos);
        if (reached) {
          this._facePoint(this.interestPoint, dt);
          this.animator.setMovementSpeed(0);
        }
        if (this.stateTimer >= this.stateDuration) {
          // Angry Delhi reaction after narrowly avoiding being hit
          if (this.frustrationCooldown <= 0) {
            this.frustrationCooldown = 10;
            this.setState('ARGUE_FRUSTRATED', 2.8);
          } else {
            this.setState('WALK_FOOTPATH');
          }
        }
        break;
      }

      case 'ARGUE_FRUSTRATED': {
        this.animator.setState('ARGUE');
        this.animator.setMovementSpeed(0);
        this._facePoint(this.interestPoint, dt);
        if (this.stateTimer >= this.stateDuration) {
          this.setState(this.previousState === 'VENDOR_WORK' ? 'VENDOR_WORK' : 'WALK_FOOTPATH');
        }
        break;
      }

      case 'GATHER_ACCIDENT': {
        const dist = this.position.distanceTo(this.interestPoint);
        if (dist > 0.6) {
          this.animator.setState('WALK');
          this._moveToward(this.interestPoint, this.profile.walkSpeed * 1.25, dt, nearbyNPCs, vehiclePos);
        } else {
          this.animator.setState('GATHER_ACCIDENT');
          this.animator.setMovementSpeed(0);
          if (vehiclePos) this._facePoint(vehiclePos, dt);
        }
        if (this.stateTimer >= this.stateDuration) {
          this.setState('WALK_FOOTPATH');
        }
        break;
      }

      case 'TRAFFIC_POLICE_DUTY': {
        const homeDist = this.position.distanceTo(this.policeHomePos);
        if (homeDist > 0.6) {
          this.animator.setState('WALK');
          this._moveToward(this.policeHomePos, this.profile.walkSpeed, dt, null, vehiclePos);
        } else {
          this.animator.setState('POLICE_DIRECT');
          this.animator.setMovementSpeed(0);
          if (vehiclePos && this.position.distanceTo(vehiclePos) < 22) {
            this._facePoint(vehiclePos, dt);
          }
        }

        // Real Delhi Traffic Police enforcement: excessive speeding right past a police junction
        if (
          vehiclePos &&
          this.challanCooldown <= 0 &&
          this.position.distanceTo(vehiclePos) < 15 &&
          vehicleSpeedKmh > 52
        ) {
          this.challanCooldown = 35;
          onPoliceChallan?.({
            reason: 'OVERSPEEDING',
            officerName: this.profile.name,
            fineINR: 200,
            position: this.position.clone()
          });
        }
        break;
      }

      case 'VENDOR_WORK': {
        this.animator.setState('VENDOR_WORK');
        this.animator.setMovementSpeed(0);
        if (vehiclePos && this.position.distanceTo(vehiclePos) < 14) {
          this._facePoint(vehiclePos, dt);
        }
        break;
      }

      case 'SHOP_BARGAIN': {
        this.animator.setState('BARGAIN');
        this.animator.setMovementSpeed(0);
        if (this.socialPartner) {
          this._facePoint(this.socialPartner.position, dt);
        }
        if (this.stateTimer >= this.stateDuration) {
          this.socialPartner = null;
          this.setState('WALK_FOOTPATH');
        }
        break;
      }

      case 'CONVERSE': {
        this.animator.setState('CONVERSE');
        this.animator.setMovementSpeed(0);
        if (this.socialPartner) {
          this._facePoint(this.socialPartner.position, dt);
        }
        if (this.stateTimer >= this.stateDuration) {
          this.socialPartner = null;
          this.setState('WALK_FOOTPATH');
        }
        break;
      }

      case 'WAIT_HAIL_AUTO': {
        this.animator.setMovementSpeed(0);
        const distToPlayer = vehiclePos ? this.position.distanceTo(vehiclePos) : 999;
        if (distToPlayer < 28 && !this.isReservedForMission) {
          this._facePoint(vehiclePos, dt);
          this.animator.setState('HAIL_AUTO');
        } else {
          this.animator.setState('IDLE');
        }
        if (!this.isReservedForMission && this.stateTimer >= this.stateDuration) {
          this.setState('WALK_FOOTPATH', 12 + Math.random() * 14);
        }
        break;
      }

      case 'BOARDING': {
        if (!this.vehicleRef || !this.boardTargetSocket) {
          this.setState('WALK_FOOTPATH');
          break;
        }
        this.animator.setState('WALK');
        // Aim for left open entry beside passenger cabin (+X in vehicle local space)
        this.boardDoorWorldPos.set(1.05, 0.04, -0.55).applyMatrix4(this.vehicleRef.rootObject.matrixWorld);
        const reached = this._moveToward(this.boardDoorWorldPos, this.profile.walkSpeed * 1.25, dt, null, null);
        if (reached || this.position.distanceTo(this.boardDoorWorldPos) < 0.85 || this.stateTimer > 6.5) {
          this.seatInsideAuto(this.boardTargetSocket);
        }
        break;
      }

      case 'EXITING_AUTO': {
        this.animator.setState('WALK');
        const reached = this._moveToward(this.exitWalkTarget, this.profile.walkSpeed, dt, nearbyNPCs, vehiclePos);
        if (reached || this.stateTimer >= this.stateDuration) {
          const near = this.roadNetwork.getNearestRoadPoint(this.position.x, this.position.z);
          if (near) {
            this.currentEdge = near.edge;
            this.edgeProgress = near.t;
            this.edgeSide = 1;
          }
          this.setState('WALK_FOOTPATH');
        }
        break;
      }

      case 'CROSS_ROAD': {
        this.animator.setState('WALK');
        const crossSpeed =
          vehiclePos && this.position.distanceTo(vehiclePos) < 14
            ? this.profile.walkSpeed * 1.45
            : this.profile.walkSpeed * 1.1;
        const done = this._moveToward(this.crossTarget, crossSpeed, dt, nearbyNPCs, vehiclePos);
        if (done || this.stateTimer >= this.stateDuration) {
          this.edgeSide = -this.crossStartSide;
          this.setState('WALK_FOOTPATH', 10 + Math.random() * 14);
        }
        break;
      }

      case 'WALK_GROUP': {
        if (!this.groupLeader || this.groupLeader.isBoarded || this.groupLeader.state === 'REACT_DANGER') {
          this.groupLeader = null;
          this.setState('WALK_FOOTPATH');
          break;
        }
        // Maintain cohesive formation alongside group leader
        const sinY = Math.sin(this.groupLeader.yaw);
        const cosY = Math.cos(this.groupLeader.yaw);
        this._targetPos.set(
          this.groupLeader.position.x + cosY * this.groupOffset.x + sinY * this.groupOffset.z,
          this.groupLeader.position.y,
          this.groupLeader.position.z - sinY * this.groupOffset.x + cosY * this.groupOffset.z
        );
        const d = this.position.distanceTo(this._targetPos);
        if (d > 0.35) {
          this.animator.setState('WALK');
          this._moveToward(this._targetPos, this.groupLeader.profile.walkSpeed * (d > 1.8 ? 1.25 : 1.0), dt, nearbyNPCs, vehiclePos);
        } else {
          this.animator.setState(this.groupLeader.state === 'CONVERSE' ? 'CONVERSE' : 'IDLE');
          this.animator.setMovementSpeed(0);
          this.yaw = THREE.MathUtils.lerp(this.yaw, this.groupLeader.yaw, Math.min(1, dt * 5));
        }
        break;
      }

      case 'WALK_FOOTPATH':
      default: {
        if (!this.currentEdge) {
          this.animator.setState('IDLE');
          this.animator.setMovementSpeed(0);
          break;
        }
        this.animator.setState('WALK');
        const stepProgress = (this.profile.walkSpeed * dt) / Math.max(10, this.currentEdge.length);
        const lookAhead = THREE.MathUtils.clamp(
          this.edgeProgress + this.edgeDirection * Math.max(stepProgress * 12, 0.03),
          0.03,
          0.97
        );
        this._computeFootpathPoint(this.currentEdge, lookAhead, this.edgeSide, this._targetPos);
        this._moveToward(this._targetPos, this.profile.walkSpeed, dt, nearbyNPCs, vehiclePos);

        // Project actual progress along edge
        const vx = this.position.x - this.currentEdge.ax;
        const vz = this.position.z - this.currentEdge.az;
        this.edgeProgress = THREE.MathUtils.clamp(
          (vx * this.currentEdge.dirX + vz * this.currentEdge.dirZ) / this.currentEdge.length,
          0,
          1
        );

        // Arrived near intersection: cross road, hail auto, or turn onto connected Delhi street
        if (
          (this.edgeDirection > 0 && this.edgeProgress > 0.93) ||
          (this.edgeDirection < 0 && this.edgeProgress < 0.07)
        ) {
          const roll = Math.random();
          if (roll < 0.24 && this._tryStartRoadCrossing(vehiclePos, vehicleSpeedKmh)) {
            break;
          }
          if (roll < 0.42 && this.profile.canHailAuto) {
            this.setState('WAIT_HAIL_AUTO', 14 + Math.random() * 14);
            break;
          }
          this._pickNextConnectedEdge();
        } else if (this.stateTimer >= this.stateDuration) {
          // Occasional mid-block contextual decision (wait for auto or brief pause)
          if (this.profile.canHailAuto && Math.random() < 0.35) {
            this.setState('WAIT_HAIL_AUTO', 12 + Math.random() * 12);
          } else {
            this.stateTimer = 0;
            this.stateDuration = 10 + Math.random() * 12;
          }
        }
        break;
      }
    }

    // Apply transform & update skeletal animation
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;

    // Subtle head glance toward nearby passing player auto
    let headLook = 0;
    if (vehiclePos && this.position.distanceTo(vehiclePos) < 11) {
      const toVehYaw = Math.atan2(vehiclePos.x - this.position.x, vehiclePos.z - this.position.z);
      let rel = toVehYaw - this.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (Math.abs(rel) < 1.3) headLook = rel;
    }
    this.animator.setLookOffsetYaw(headLook);
    this.animator.update(dt);
  }
}
