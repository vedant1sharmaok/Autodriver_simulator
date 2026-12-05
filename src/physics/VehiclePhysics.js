import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { EVENTS } from '../core/EventBus.js';

/**
 * 3-Wheel Dynamic Indian Auto-Rickshaw Vehicle Physics Simulator (Rapier3D).
 *
 * Implements realistic Bajaj RE CNG 3-wheeler physics:
 *  - Independent 3-wheel raycast spring-damper suspension (1 front, 2 rear)
 *  - Rear-wheel drive torque with 4-speed + Reverse gearbox & engine RPM curve
 *  - Tight Indian auto-rickshaw single-front-wheel steering with speed-sensitive stability
 *  - Lateral tire friction, handbrake sliding, and Monsoon wet-road grip loss
 *  - Authentic 3-wheeler body pitch (dive on brake / squat on accelerate) and cornering roll
 *  - Real-time collision force evaluation emitting zone-specific VEHICLE_COLLISION events
 *  - CNG fuel consumption, engine-damage speed governor, and automatic driver IK syncing
 */
export class VehiclePhysics {
  constructor({
    physicsWorld,
    autoModel,
    driverAnimator,
    environment,
    stateStore,
    eventBus,
    spawnPos = new THREE.Vector3(0, 0.55, 0),
    spawnYaw = 0
  }) {
    this.physics = physicsWorld;
    this.autoModel = autoModel;
    this.driverAnimator = driverAnimator;
    this.environment = environment;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    this.rootObject = this.autoModel.root;
    this.spec = CONFIG.AUTO_SPEC;

    // 3-Wheel suspension attachment points in chassis local space
    this.wheels = [
      {
        name: 'front',
        localAnchor: new THREE.Vector3(0, 0.44, 1.02),
        isSteered: true,
        isDriven: false,
        restLength: this.spec.suspensionRestLength,
        stiffness: this.spec.suspensionStiffness * 0.92,
        damping: this.spec.suspensionDamping,
        prevCompression: 0,
        compression: 0,
        grounded: false,
        visualY: this.spec.wheelRadiusMeters
      },
      {
        name: 'rearLeft',
        localAnchor: new THREE.Vector3(this.spec.rearTrackMeters * 0.5, 0.44, -0.98),
        isSteered: false,
        isDriven: true,
        restLength: this.spec.suspensionRestLength,
        stiffness: this.spec.suspensionStiffness,
        damping: this.spec.suspensionDamping,
        prevCompression: 0,
        compression: 0,
        grounded: false,
        visualY: this.spec.wheelRadiusMeters
      },
      {
        name: 'rearRight',
        localAnchor: new THREE.Vector3(-this.spec.rearTrackMeters * 0.5, 0.44, -0.98),
        isSteered: false,
        isDriven: true,
        restLength: this.spec.suspensionRestLength,
        stiffness: this.spec.suspensionStiffness,
        damping: this.spec.suspensionDamping,
        prevCompression: 0,
        compression: 0,
        grounded: false,
        visualY: this.spec.wheelRadiusMeters
      }
    ];

    // Live control state (driven by built-in keyboard fallback OR CHUNK 013 InputManager)
    this.controls = {
      throttle: 0,     // 0..1
      brake: 0,        // 0..1
      reverse: 0,      // 0..1
      steer: 0,        // -1 (right) .. +1 (left)
      handbrake: false,
      horn: false,
      headlightsOverride: null // null = auto night/rain, true/false = manual
    };
    this._externalInputActive = false;

    // Simulated drivetrain & telemetry state
    this.speedMs = 0;
    this.forwardSpeedMs = 0;
    this.speedKmh = 0;
    this.rpm = 1150;
    this.gear = 1; // -1 = R, 0 = N, 1..4
    this.currentSteerRad = 0;
    this.slipRatio = 0;
    this.wheelSpinAccum = 0;
    this.lastImpactTime = 0;
    this.simClock = 0;
    this._telemetryTimer = 0;
    this._prevForwardSpeedMs = 0;

    // Scratch math objects
    this._pos = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
    this._linVel = new THREE.Vector3();
    this._angVel = new THREE.Vector3();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._rayOrigin = new THREE.Vector3();
    this._rayDir = new THREE.Vector3();
    this._wheelVel = new THREE.Vector3();
    this._relArm = new THREE.Vector3();
    this._wheelFwd = new THREE.Vector3();
    this._wheelRight = new THREE.Vector3();
    this._hitPoint = new THREE.Vector3();
    this._impulse = new THREE.Vector3();

    this._createRigidBody(spawnPos, spawnYaw);
    this._bindContactEvents();
    this._initBaselineKeyboardControls();
  }

  _createRigidBody(spawnPos, spawnYaw) {
    const RAPIER = this.physics.RAPIER;
    const halfYaw = spawnYaw * 0.5;

    const rbDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawnPos.x, spawnPos.y, spawnPos.z)
      .setRotation({ x: 0, y: Math.sin(halfYaw), z: 0, w: Math.cos(halfYaw) })
      .setLinearDamping(0.18)
      .setAngularDamping(1.85)
      .setCcdEnabled(true);

    this.rigidBody = this.physics.world.createRigidBody(rbDesc);

    // Lower heavy chassis hull (keeps center of mass realistically low like real Bajaj RE)
    const lowerColDesc = RAPIER.ColliderDesc.cuboid(0.60, 0.34, 1.24)
      .setTranslation(0, 0.58, 0.02)
      .setMass(this.spec.massKg * 0.82)
      .setFriction(0.45)
      .setRestitution(0.12)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS | RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS);

    // Upper passenger canopy / windscreen collision envelope
    const upperColDesc = RAPIER.ColliderDesc.cuboid(0.56, 0.34, 0.96)
      .setTranslation(0, 1.28, -0.10)
      .setMass(this.spec.massKg * 0.18)
      .setFriction(0.35)
      .setRestitution(0.1)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS | RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS);

    this.lowerCollider = this.physics.world.createCollider(lowerColDesc, this.rigidBody);
    this.upperCollider = this.physics.world.createCollider(upperColDesc, this.rigidBody);

    this.physics.registerColliderMeta(this.lowerCollider, { type: 'player_vehicle', entity: this });
    this.physics.registerColliderMeta(this.upperCollider, { type: 'player_vehicle', entity: this });
  }

  _bindContactEvents() {
    this._unsubContact = this.physics.onContactForce((ev) => {
      const isCol1Player = ev.meta1.type === 'player_vehicle';
      const isCol2Player = ev.meta2.type === 'player_vehicle';
      if (!isCol1Player && !isCol2Player) return;

      const otherMeta = isCol1Player ? ev.meta2 : ev.meta1;
      // Ignore normal tire/road scraping unless extreme drop
      if (otherMeta.type === 'road' && ev.totalForceMag < 14000) return;

      // Convert total contact force magnitude into collision severity (0..1)
      const now = performance.now() * 0.001;
      if (now - this.lastImpactTime < 0.28) return;
      if (ev.totalForceMag < 2600) return;

      this.lastImpactTime = now;
      const severity01 = THREE.MathUtils.clamp((ev.totalForceMag - 2600) / 19000, 0.08, 1.0);

      // Transform impact direction into auto-rickshaw local space to classify damage zone
      const dir = new THREE.Vector3(ev.maxForceDir.x, ev.maxForceDir.y, ev.maxForceDir.z);
      if (!isCol1Player) dir.negate();
      const invQuat = this._quat.clone().invert();
      const localDir = dir.applyQuaternion(invQuat);

      let zone = 'front';
      if (Math.abs(localDir.y) > 0.72) {
        zone = 'roof';
      } else if (Math.abs(localDir.z) >= Math.abs(localDir.x)) {
        zone = localDir.z > 0 ? 'rear' : 'front';
      } else {
        zone = localDir.x > 0 ? 'right' : 'left';
      }

      this.eventBus.emit(EVENTS.VEHICLE_COLLISION, {
        severity01,
        zone,
        forceMagnitude: ev.totalForceMag,
        speedKmh: this.speedKmh,
        otherType: otherMeta.type,
        otherLabel: otherMeta.label || otherMeta.type,
        localImpulseX: localDir.x,
        localImpulseZ: localDir.z,
        worldPos: this._pos.clone()
      });
    });
  }

  /**
   * Built-in baseline WASD / Arrow keyboard driving active from CHUNK 004 onward.
   * Seamlessly yields to full InputManager (Desktop + Mobile Touch) in CHUNK 013.
   */
  _initBaselineKeyboardControls() {
    this._keys = new Set();

    this._onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      this._keys.add(e.code);
      if (e.code === 'KeyL') {
        const cur = this.controls.headlightsOverride;
        this.controls.headlightsOverride = cur === null ? true : !cur;
      } else if (e.code === 'KeyH') {
        this.controls.horn = true;
        this.eventBus.emit(EVENTS.VEHICLE_HORN, { active: true, position: this._pos.clone() });
      } else if (e.code === 'KeyR' && !e.shiftKey) {
        this.recoverUpright();
      }
    };

    this._onKeyUp = (e) => {
      this._keys.delete(e.code);
      if (e.code === 'KeyH') {
        this.controls.horn = false;
        this.eventBus.emit(EVENTS.VEHICLE_HORN, { active: false, position: this._pos.clone() });
      }
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  /**
   * Called by InputManager (CHUNK 013) to feed unified desktop & mobile touch inputs.
   */
  setControlState(nextControls) {
    this._externalInputActive = true;
    Object.assign(this.controls, nextControls);
  }

  _pollFallbackKeyboard() {
    if (this._externalInputActive) return;
    const k = this._keys;
    const forward = k.has('KeyW') || k.has('ArrowUp');
    const back = k.has('KeyS') || k.has('ArrowDown');
    const left = k.has('KeyA') || k.has('ArrowLeft');
    const right = k.has('KeyD') || k.has('ArrowRight');
    const space = k.has('Space');

    this.controls.steer = (left ? 1 : 0) - (right ? 1 : 0);
    this.controls.handbrake = space;

    if (forward) {
      this.controls.throttle = 1;
      this.controls.brake = this.forwardSpeedMs < -0.6 ? 1 : 0;
      this.controls.reverse = 0;
    } else if (back) {
      if (this.forwardSpeedMs > 0.8) {
        this.controls.throttle = 0;
        this.controls.brake = 1;
        this.controls.reverse = 0;
      } else {
        this.controls.throttle = 0;
        this.controls.brake = 0;
        this.controls.reverse = 1;
      }
    } else {
      this.controls.throttle = 0;
      this.controls.brake = 0;
      this.controls.reverse = 0;
    }
  }

  /**
   * Recovers the auto-rickshaw upright cleanly on its 3 wheels if tipped over.
   */
  recoverUpright(targetPos = null, targetYaw = null) {
    const t = this.rigidBody.translation();
    const pos = targetPos || { x: t.x, y: Math.max(t.y + 0.65, 0.75), z: t.z };
    const yaw = targetYaw !== null
      ? targetYaw
      : Math.atan2(this._forward.x, this._forward.z);
    const half = yaw * 0.5;

    this.rigidBody.setTranslation(pos, true);
    this.rigidBody.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }, true);
    this.rigidBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.rigidBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  getSpeedKmh() {
    return this.speedKmh;
  }

  getPosition(out = new THREE.Vector3()) {
    return out.copy(this._pos);
  }

  getForwardDirection(out = new THREE.Vector3()) {
    return out.copy(this._forward);
  }

  getHeadingYaw() {
    return Math.atan2(this._forward.x, this._forward.z);
  }

  fixedUpdate(dt) {
    if (!this.rigidBody || !this.physics.isInitialized) return;
    this._pollFallbackKeyboard();

    // Disable driving inputs when driver has exited the auto-rickshaw
    const canDrive = !this.driverAnimator || this.driverAnimator.state === 'SEATED';
    const throttleIn = canDrive ? this.controls.throttle : 0;
    const brakeIn = canDrive ? this.controls.brake : 0.8;
    const reverseIn = canDrive ? this.controls.reverse : 0;
    const steerIn = canDrive ? this.controls.steer : 0;
    const handbrake = canDrive ? this.controls.handbrake : true;

    // Sync world transform & velocities from Rapier
    const t = this.rigidBody.translation();
    const r = this.rigidBody.rotation();
    const lv = this.rigidBody.linvel();
    const av = this.rigidBody.angvel();

    this._pos.set(t.x, t.y, t.z);
    this._quat.set(r.x, r.y, r.z, r.w);
    this._linVel.set(lv.x, lv.y, lv.z);
    this._angVel.set(av.x, av.y, av.z);

    this._forward.set(0, 0, 1).applyQuaternion(this._quat).normalize();
    this._up.set(0, 1, 0).applyQuaternion(this._quat).normalize();
    // Driver Left = +X
    this._right.set(1, 0, 0).applyQuaternion(this._quat).normalize();

    this.forwardSpeedMs = this._linVel.dot(this._forward);
    this.speedMs = this._linVel.length();
    this.speedKmh = this.speedMs * 3.6;

    // Speed-sensitive steering (full 39° lock at slow bazaar speed, stabilized at 55 km/h)
    const speedFactor = THREE.MathUtils.clamp(this.speedKmh / this.spec.maxSpeedKmh, 0, 1);
    const maxAllowedSteer = this.spec.maxSteerAngleRad * THREE.MathUtils.lerp(1.0, 0.36, speedFactor);
    const targetSteerRad = steerIn * maxAllowedSteer;
    this.currentSteerRad = THREE.MathUtils.lerp(this.currentSteerRad, targetSteerRad, Math.min(1, dt * 8.5));

    // Fuel & Engine Health Modifiers
    const vState = this.stateStore.state.vehicle;
    const hasFuel = vState.fuelKg > 0.01;
    const engineFactor = THREE.MathUtils.clamp(0.45 + (vState.engineHealth / 100) * 0.55, 0.45, 1.0);
    const maxSpeedMs = (this.spec.maxSpeedKmh / 3.6) * engineFactor;

    // Wet Delhi Monsoon tire grip reduction
    const wetness = this.environment ? this.environment.roadWetness : 0;
    const surfaceGrip = THREE.MathUtils.lerp(1.0, 0.66, wetness);

    // 4-Speed + Reverse automatic sequential gearbox & RPM simulation
    if (reverseIn > 0.05 && this.forwardSpeedMs <= 0.4) {
      this.gear = -1;
    } else if (Math.abs(this.forwardSpeedMs) < 0.25 && throttleIn < 0.05) {
      this.gear = 0;
    } else {
      const kmh = Math.abs(this.forwardSpeedMs) * 3.6;
      this.gear = kmh < 14 ? 1 : kmh < 28 ? 2 : kmh < 44 ? 3 : 4;
    }
    const gearMaxKmh = [14, 15, 29, 45, 64][Math.max(0, this.gear)];
    const targetRpm =
      this.gear === 0
        ? 1100 + throttleIn * 2400
        : THREE.MathUtils.clamp(1350 + (this.speedKmh / gearMaxKmh) * 4400 + throttleIn * 750, 1150, 6200);
    this.rpm = THREE.MathUtils.lerp(this.rpm, targetRpm, Math.min(1, dt * 7));

    // =========================================================================
    // 3-WHEEL RAYCAST SUSPENSION & TIRE TRACTION LOOP
    // =========================================================================
    const wheelRadius = this.spec.wheelRadiusMeters;
    const rayLength = this.spec.suspensionRestLength + wheelRadius;
    this._rayDir.copy(this._up).negate();

    let groundedWheels = 0;
    let maxSlip = 0;

    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      this._rayOrigin.copy(w.localAnchor).applyQuaternion(this._quat).add(this._pos);

      const hit = this.physics.castRay(this._rayOrigin, this._rayDir, rayLength, this.rigidBody);
      if (!hit) {
        w.grounded = false;
        w.prevCompression = w.compression;
        w.compression = 0;
        w.visualY = w.localAnchor.y - this.spec.suspensionRestLength;
        continue;
      }

      w.grounded = true;
      groundedWheels += 1;

      const distToWheelCenter = Math.max(0.02, hit.toi - wheelRadius);
      w.prevCompression = w.compression;
      w.compression = THREE.MathUtils.clamp(w.restLength - distToWheelCenter, 0, w.restLength);
      w.visualY = w.localAnchor.y - distToWheelCenter;

      // Exact contact world point
      this._hitPoint.copy(this._rayOrigin).addScaledVector(this._rayDir, hit.toi);

      // Velocity of chassis at wheel contact point: v_point = v_lin + omega x r
      this._relArm.subVectors(this._hitPoint, this._pos);
      this._wheelVel.crossVectors(this._angVel, this._relArm).add(this._linVel);

      // 1. Suspension spring + damper vertical force
      const compressionVel = (w.compression - w.prevCompression) / dt;
      const springForce = w.compression * w.stiffness * this.spec.massKg;
      const damperForce = compressionVel * w.damping * this.spec.massKg * 0.45;
      const normalForce = Math.max(0, springForce + damperForce);

      // 2. Local wheel forward & lateral axes (front wheel rotates by steering angle)
      this._wheelFwd.copy(this._forward);
      this._wheelRight.copy(this._right);
      if (w.isSteered && Math.abs(this.currentSteerRad) > 0.0001) {
        this._wheelFwd.applyAxisAngle(this._up, this.currentSteerRad);
        this._wheelRight.applyAxisAngle(this._up, this.currentSteerRad);
      }

      const vLong = this._wheelVel.dot(this._wheelFwd);
      const vLat = this._wheelVel.dot(this._wheelRight);

      // 3. Longitudinal traction / braking / rolling resistance
      let longForce = 0;
      if (w.isDriven && hasFuel) {
        if (throttleIn > 0.01 && this.forwardSpeedMs < maxSpeedMs) {
          // Higher low-end torque in 1st/2nd gear for realistic Delhi start-stop traffic
          const lowEndBoost = THREE.MathUtils.lerp(1.22, 0.72, speedFactor);
          longForce += throttleIn * (this.spec.maxEngineForceN * 0.5) * lowEndBoost * engineFactor;
        } else if (reverseIn > 0.01 && this.forwardSpeedMs > -4.8) {
          longForce -= reverseIn * (this.spec.maxReverseForceN * 0.5);
        }
      }

      // Service foot-brake & handbrake
      const brakeStrength = handbrake && !w.isSteered ? 1.0 : brakeIn;
      if (brakeStrength > 0.01) {
        const brakeForceMax = (this.spec.maxBrakeForceN / 3) * brakeStrength;
        longForce += -Math.sign(vLong) * Math.min(brakeForceMax, Math.abs(vLong) * 950);
      } else {
        // Natural rolling resistance + engine drag
        longForce += -vLong * 22;
      }

      // 4. Lateral cornering grip (reduced on wet monsoon roads or handbrake drift)
      const lateralGripFactor = (handbrake && !w.isSteered ? 0.24 : 1.0) * surfaceGrip;
      const maxTireFriction = normalForce * 1.18 * lateralGripFactor;
      const rawLatForce = -vLat * (w.isSteered ? 860 : 940) * lateralGripFactor;
      const latForce = THREE.MathUtils.clamp(rawLatForce, -maxTireFriction, maxTireFriction);
      longForce = THREE.MathUtils.clamp(longForce, -maxTireFriction, maxTireFriction);

      const slip = Math.abs(vLat) / Math.max(1.5, Math.abs(vLong) + 1.5);
      if (slip > maxSlip && this.speedKmh > 12) maxSlip = slip;

      // Apply combined suspension + longitudinal + lateral impulse at contact patch
      // Lower application height slightly for realistic 3-wheeler roll without cartoon flipping
      const forcePointY = THREE.MathUtils.lerp(this._hitPoint.y, this._pos.y + 0.28, 0.45);
      this._impulse
        .set(0, 0, 0)
        .addScaledVector(this._up, normalForce * dt)
        .addScaledVector(this._wheelFwd, longForce * dt)
        .addScaledVector(this._wheelRight, latForce * dt);

      this.rigidBody.applyImpulseAtPoint(
        { x: this._impulse.x, y: this._impulse.y, z: this._impulse.z },
        { x: this._hitPoint.x, y: forcePointY, z: this._hitPoint.z },
        true
      );
    }

    this.slipRatio = THREE.MathUtils.clamp(maxSlip, 0, 1);

    // Subtle 3-wheeler anti-roll stabilization so sharp Delhi U-turns lean authentically
    // without unfairly rolling onto the roof on minor bumps
    if (groundedWheels > 0) {
      const tiltRight = this._up.dot(new THREE.Vector3(0, 1, 0));
      if (tiltRight < 0.998) {
        const uprightAxis = new THREE.Vector3().crossVectors(this._up, new THREE.Vector3(0, 1, 0));
        const stabilizeStrength = tiltRight < 0.72 ? 420 : 145;
        this.rigidBody.applyTorqueImpulse(
          {
            x: uprightAxis.x * stabilizeStrength * dt,
            y: 0,
            z: uprightAxis.z * stabilizeStrength * dt
          },
          true
        );
      }

      // Aerodynamic drag
      const aeroDrag = -0.34 * this.speedMs;
      this.rigidBody.applyImpulse(
        {
          x: this._linVel.x * aeroDrag * dt,
          y: 0,
          z: this._linVel.z * aeroDrag * dt
        },
        true
      );
    }

    // Consume CNG fuel & increment odometer
    const distMeters = Math.abs(this.forwardSpeedMs) * dt;
    if (distMeters > 0.001) {
      const distKm = distMeters * 0.001;
      vState.odometerKm += distKm;
      this.stateStore.state.player.totalDistanceKm += distKm;
      if (throttleIn > 0.05 || reverseIn > 0.05) {
        vState.fuelKg = Math.max(0, vState.fuelKg - distKm * this.spec.fuelBurnRatePerKm * (0.7 + throttleIn * 0.6));
      }
    }

    // Detect harsh braking for passenger complaint triggers (CHUNK 008 / 011)
    const decelMs2 = (this._prevForwardSpeedMs - this.forwardSpeedMs) / dt;
    this._prevForwardSpeedMs = this.forwardSpeedMs;
    if (decelMs2 > CONFIG.DIALOGUE.harshBrakeThresholdMs2 && this.speedKmh > 18) {
      this.eventBus.emit(EVENTS.PASSENGER_DANGEROUS_DRIVING, {
        reason: 'HARSH_BRAKE',
        decelMs2,
        speedKmh: this.speedKmh
      });
    }
  }

  update(dt) {
    if (!this.rigidBody) return;
    this.simClock += dt;

    // Sync Three.js AutoRickshaw root transform with Rapier RigidBody
    const t = this.rigidBody.translation();
    const r = this.rigidBody.rotation();
    this.rootObject.position.set(t.x, t.y, t.z);
    this.rootObject.quaternion.set(r.x, r.y, r.z, r.w);

    // Wheel spin & suspension bounce visuals
    const wheelSpinDelta = (this.forwardSpeedMs * dt) / this.spec.wheelRadiusMeters;
    const isNightOrRain =
      (this.environment && this.environment.isNightTime()) ||
      this.stateStore.state.world.weather === 'MONSOON_RAIN';
    const headlightsOn =
      this.controls.headlightsOverride !== null ? this.controls.headlightsOverride : isNightOrRain;
    const wipersActive = this.stateStore.state.world.weather === 'MONSOON_RAIN';

    this.autoModel.updateVisuals({
      steerAngleRad: this.currentSteerRad,
      wheelSpinDelta,
      wheelOffsetsY: this.wheels.map((w) => w.visualY),
      isBraking: this.controls.brake > 0.1 || this.controls.handbrake,
      headlightsOn,
      wipersActive,
      dt,
      clockSec: this.simClock
    });

    // Feed live driving inputs to the 6ft DriverAnimator for handlebar IK, throttle & brake foot
    if (this.driverAnimator) {
      const avgBounce = (this.wheels[0].compression + this.wheels[1].compression + this.wheels[2].compression) / 3;
      this.driverAnimator.setDrivingInputs({
        steerAngle: this.currentSteerRad / this.spec.maxSteerAngleRad,
        throttle: this.controls.throttle,
        brake: this.controls.brake,
        speedKmh: this.speedKmh,
        gear: this.gear,
        roadBounceY: (avgBounce - 0.08) * 0.45
      });
    }

    // Emit structured telemetry at ~15 Hz for HUD, Audio & Mission systems
    this._telemetryTimer += dt;
    if (this._telemetryTimer >= 0.066) {
      this._telemetryTimer = 0;
      this.eventBus.emit(EVENTS.VEHICLE_TELEMETRY, {
        speedKmh: this.speedKmh,
        forwardSpeedMs: this.forwardSpeedMs,
        rpm: this.rpm,
        gear: this.gear,
        throttle: this.controls.throttle,
        brake: this.controls.brake,
        steer: this.currentSteerRad / this.spec.maxSteerAngleRad,
        slipRatio: this.slipRatio,
        fuelKg: this.stateStore.state.vehicle.fuelKg,
        integrity: this.stateStore.state.vehicle.integrity,
        position: this._pos.clone(),
        headingYaw: this.getHeadingYaw()
      });
    }
  }

  dispose() {
    this._unsubContact?.();
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    if (this.rigidBody) {
      this.physics.removeRigidBody(this.rigidBody);
      this.rigidBody = null;
    }
  }
}
