import * as THREE from 'three';
import { EVENTS } from '../core/EventBus.js';

/**
 * Skeletal Animation & Analytic 2-Bone Arm IK Controller for the 6ft Driver.
 *
 * Implements realistic seated and standing states:
 *  - Natural seated auto-rickshaw posture with road-suspension torso bob & breathing
 *  - Analytic 2-bone arm IK locking both sculpted hands onto the Bajaj RE
 *    steering handlebar grips (turning accurately with steering angle)
 *  - Right-hand throttle twist & left-hand twist-grip gear shifting
 *  - Right-foot brake pedal depression
 *  - Dynamic head scanning (looking into corners, scanning traffic, passenger glances)
 *  - Realistic eye saccades & involuntary blinking
 *  - Collision recoil & bracing reaction
 *  - Smooth Enter/Exit vehicle animation transitioning between seated driving and
 *    standing at full 6'0" (1.83 m) height beside the auto-rickshaw
 */
export class DriverAnimator {
  constructor(driverRig, eventBus) {
    this.rig = driverRig;
    this.eventBus = eventBus;

    this.state = 'SEATED'; // SEATED | EXITING | STANDING | ENTERING
    this.transitionProgress = 0; // 0 = seated, 1 = standing outside
    this.transitionDuration = 1.15;

    // Driving input state (updated every frame by VehiclePhysics in CHUNK 004)
    this.inputs = {
      steerAngle: 0,      // -1..1 (positive = steer left)
      throttle: 0,        // 0..1
      brake: 0,           // 0..1
      speedKmh: 0,
      gear: 1,            // -1 (R), 0 (N), 1..4
      lookOffsetYaw: 0,   // Optional camera/head look override
      roadBounceY: 0
    };

    // Vehicle handlebar grip anchors in Driver Root local space (overridden by AutoRickshawModel in CHUNK 004)
    this.handlebarCenterLocal = new THREE.Vector3(0, 0.94, 0.44);
    this.gripHalfSpan = 0.235;
    this.leftGripTarget = null;  // Optional live Object3D attached to auto handlebar
    this.rightGripTarget = null;

    // Gear-shift transient pulse
    this._lastGear = 1;
    this._gearShiftPulse = 0;

    // Collision recoil transient
    this._recoilIntensity = 0;
    this._recoilDirX = 0;
    this._recoilDirZ = 1;

    // Natural blink & eye saccade timers
    this._clock = 0;
    this._blinkTimer = 2.6;
    this._blinkPhase = 0;
    this._saccadeTimer = 1.8;
    this._targetEyeYaw = 0;
    this._targetEyePitch = 0;
    this._curEyeYaw = 0;
    this._curEyePitch = 0;

    // Smoothed driving motion
    this._smoothSteer = 0;
    this._smoothThrottle = 0;
    this._smoothBrake = 0;

    // Scratch vectors for zero-GC 2-bone IK
    this._vShoulder = new THREE.Vector3();
    this._vTarget = new THREE.Vector3();
    this._vToTarget = new THREE.Vector3();
    this._vPole = new THREE.Vector3();
    this._vElbow = new THREE.Vector3();
    this._vDirUpper = new THREE.Vector3();
    this._vDirLower = new THREE.Vector3();
    this._vAxis = new THREE.Vector3();
    this._vDown = new THREE.Vector3(0, -1, 0);
    this._qParentInv = new THREE.Quaternion();
    this._qWorld = new THREE.Quaternion();
    this._qLocal = new THREE.Quaternion();

    this._unsubCollision = this.eventBus.on(EVENTS.VEHICLE_COLLISION, (payload) => {
      const sev = payload?.severity01 ?? 0.5;
      this.triggerCollisionRecoil(sev, payload?.localImpulseX || 0, payload?.localImpulseZ || 1);
    });
  }

  /**
   * Binds live Object3D grip sockets on the AutoRickshaw steering handlebar so
   * the driver's hands remain glued to the real moving grips at all steering angles.
   */
  bindHandlebarGrips(leftGripObj, rightGripObj) {
    this.leftGripTarget = leftGripObj;
    this.rightGripTarget = rightGripObj;
  }

  setDrivingInputs(partial) {
    Object.assign(this.inputs, partial);
    if (this.inputs.gear !== this._lastGear) {
      this._lastGear = this.inputs.gear;
      this._gearShiftPulse = 1.0;
    }
  }

  triggerCollisionRecoil(severity01, impulseX = 0, impulseZ = 1) {
    this._recoilIntensity = Math.min(1.0, Math.max(this._recoilIntensity, severity01));
    this._recoilDirX = THREE.MathUtils.clamp(impulseX, -1, 1);
    this._recoilDirZ = impulseZ >= 0 ? 1 : -1;
  }

  toggleEnterExit() {
    if (this.state === 'SEATED' || this.state === 'ENTERING') {
      this.state = 'EXITING';
    } else {
      this.state = 'ENTERING';
    }
    return this.state;
  }

  setPoseImmediate(mode) {
    if (mode === 'STANDING') {
      this.state = 'STANDING';
      this.transitionProgress = 1;
    } else {
      this.state = 'SEATED';
      this.transitionProgress = 0;
    }
  }

  /**
   * Analytic 2-bone Inverse Kinematics placing upperArm & forearm cleanly
   * from shoulder world position to hand grip world position with an outward
   * elbow pole vector so arms bend naturally like a real human driver.
   */
  _solveTwoBoneArmIK(upperBone, forearmBone, handBone, targetWorldPos, sideSign) {
    if (!upperBone || !forearmBone || !upperBone.parent) return;

    const L1 = this.rig.armLengths?.upper || 0.31;
    const L2 = this.rig.armLengths?.lower || 0.275;

    upperBone.parent.updateMatrixWorld(true);
    upperBone.getWorldPosition(this._vShoulder);

    this._vToTarget.subVectors(targetWorldPos, this._vShoulder);
    const maxReach = (L1 + L2) * 0.985;
    const minReach = Math.abs(L1 - L2) + 0.04;
    const dist = THREE.MathUtils.clamp(this._vToTarget.length(), minReach, maxReach);
    this._vToTarget.normalize();

    // Law of cosines for shoulder angle alpha
    const cosAlpha = THREE.MathUtils.clamp(
      (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist),
      -1,
      1
    );
    const alpha = Math.acos(cosAlpha);

    // Outward & slightly downward anatomical elbow pole in driver root space
    this._vPole
      .set(sideSign * 0.85, -0.55, -0.25)
      .transformDirection(this.rig.root.matrixWorld)
      .normalize();

    // Orthonormal bend axis perpendicular to shoulder->target and pole
    this._vAxis.crossVectors(this._vToTarget, this._vPole);
    if (this._vAxis.lengthSq() < 1e-5) {
      this._vAxis.set(0, 1, 0);
    } else {
      this._vAxis.normalize();
    }

    // Rotate shoulder->target vector by alpha around bend axis to get upperArm direction
    this._vDirUpper.copy(this._vToTarget).applyAxisAngle(this._vAxis, -alpha).normalize();
    this._vElbow.copy(this._vShoulder).addScaledVector(this._vDirUpper, L1);

    // Upper arm bone rests pointing along local -Y -> rotate -Y to _vDirUpper
    this._qWorld.setFromUnitVectors(this._vDown, this._vDirUpper);
    upperBone.parent.getWorldQuaternion(this._qParentInv).invert();
    upperBone.quaternion.copy(this._qParentInv).multiply(this._qWorld);
    upperBone.updateMatrixWorld(true);

    // Forearm direction from elbow to target
    this._vDirLower.subVectors(targetWorldPos, this._vElbow).normalize();
    this._qWorld.setFromUnitVectors(this._vDown, this._vDirLower);
    upperBone.getWorldQuaternion(this._qParentInv).invert();
    forearmBone.quaternion.copy(this._qParentInv).multiply(this._qWorld);
    forearmBone.updateMatrixWorld(true);

    // Orient wrist/hand naturally around horizontal handlebar grip
    if (handBone) {
      const twist = sideSign < 0
        ? -this._smoothThrottle * 0.42 // Right wrist rolls back to accelerate
        : this._gearShiftPulse * 0.36; // Left wrist twists during gear change
      handBone.rotation.set(0.32 + twist, sideSign * 0.14, sideSign * -0.18);
    }
  }

  _updateBlinkingAndEyes(dt) {
    // Natural involuntary blink every 2.8 - 5.5 seconds
    this._blinkTimer -= dt;
    if (this._blinkTimer <= 0 && this._blinkPhase <= 0) {
      this._blinkPhase = 1.0;
      this._blinkTimer = 2.6 + Math.random() * 3.1;
    }

    let lidAngle = -0.52; // Open
    if (this._blinkPhase > 0) {
      this._blinkPhase = Math.max(0, this._blinkPhase - dt * 7.5);
      const closeFactor = Math.sin(this._blinkPhase * Math.PI);
      lidAngle = THREE.MathUtils.lerp(-0.52, 0.32, closeFactor);
    }

    if (this.rig.eyelids?.leftUpper) this.rig.eyelids.leftUpper.rotation.x = lidAngle;
    if (this.rig.eyelids?.rightUpper) this.rig.eyelids.rightUpper.rotation.x = lidAngle;

    // Subtle traffic scanning saccades
    this._saccadeTimer -= dt;
    if (this._saccadeTimer <= 0) {
      this._targetEyeYaw = (Math.random() - 0.5) * 0.24 + this._smoothSteer * 0.16;
      this._targetEyePitch = (Math.random() - 0.5) * 0.08;
      this._saccadeTimer = 1.2 + Math.random() * 2.2;
    }

    const eyeDamp = 1 - Math.exp(-14 * dt);
    this._curEyeYaw = THREE.MathUtils.lerp(this._curEyeYaw, this._targetEyeYaw, eyeDamp);
    this._curEyePitch = THREE.MathUtils.lerp(this._curEyePitch, this._targetEyePitch, eyeDamp);

    if (this.rig.eyes?.left && this.rig.eyes?.right) {
      this.rig.eyes.left.rotation.set(this._curEyePitch, this._curEyeYaw, 0);
      this.rig.eyes.right.rotation.set(this._curEyePitch, this._curEyeYaw, 0);
    }
  }

  update(dt) {
    this._clock += dt;
    const b = this.rig.bones;
    if (!b || !b.hips) return;

    // Smooth input interpolation
    const damp = 1 - Math.exp(-10 * dt);
    this._smoothSteer = THREE.MathUtils.lerp(this._smoothSteer, this.inputs.steerAngle, damp);
    this._smoothThrottle = THREE.MathUtils.lerp(this._smoothThrottle, this.inputs.throttle, damp);
    this._smoothBrake = THREE.MathUtils.lerp(this._smoothBrake, this.inputs.brake, damp);

    if (this._gearShiftPulse > 0) {
      this._gearShiftPulse = Math.max(0, this._gearShiftPulse - dt * 2.8);
    }
    if (this._recoilIntensity > 0) {
      this._recoilIntensity = Math.max(0, this._recoilIntensity - dt * 2.4);
    }

    // Update Enter / Exit state machine
    if (this.state === 'EXITING') {
      this.transitionProgress = Math.min(1, this.transitionProgress + dt / this.transitionDuration);
      if (this.transitionProgress >= 1) this.state = 'STANDING';
    } else if (this.state === 'ENTERING') {
      this.transitionProgress = Math.max(0, this.transitionProgress - dt / this.transitionDuration);
      if (this.transitionProgress <= 0) this.state = 'SEATED';
    }

    // Smooth ease curve (0 = Seated in Auto, 1 = Standing 6'0" beside Auto)
    const standT = THREE.MathUtils.smoothstep(this.transitionProgress, 0, 1);

    // Subtle breathing & engine idle vibration
    const breath = Math.sin(this._clock * 1.9) * 0.015;
    const idleVib = Math.sin(this._clock * 38) * 0.0022 * (1 - standT);
    const recoilPitch = Math.sin(this._recoilIntensity * Math.PI) * 0.34 * this._recoilDirZ;
    const recoilRoll = Math.sin(this._recoilIntensity * Math.PI) * 0.22 * this._recoilDirX;

    // 1. HIPS POSITION & POSTURE (Seated vs Standing 1.83m)
    const seatedHipY = 0.62 + this.inputs.roadBounceY * 0.25 + idleVib;
    const standingHipY = 0.97 + Math.sin(this._clock * 1.5) * 0.004;
    const exitSideOffset = standT * 0.88; // Steps out left side of open auto cabin
    const exitForwardOffset = Math.sin(standT * Math.PI) * 0.14;

    b.hips.position.set(
      exitSideOffset,
      THREE.MathUtils.lerp(seatedHipY, standingHipY, standT),
      exitForwardOffset
    );
    b.hips.rotation.set(
      THREE.MathUtils.lerp(-0.08, 0.0, standT),
      THREE.MathUtils.lerp(0.0, 0.22, standT),
      0
    );

    // 2. SPINE & CHEST (Natural forward driving lean + cornering counter-lean + collision recoil)
    const cornerLean = -this._smoothSteer * 0.08 * (1 - standT);
    const brakeLean = this._smoothBrake * 0.10 * (1 - standT);
    if (b.spine) {
      b.spine.rotation.set(
        THREE.MathUtils.lerp(0.11 + brakeLean + recoilPitch, 0.02 + breath, standT),
        0,
        cornerLean + recoilRoll
      );
    }
    if (b.chest) {
      b.chest.rotation.set(
        THREE.MathUtils.lerp(0.06 + breath + recoilPitch * 0.5, breath, standT),
        THREE.MathUtils.lerp(this._smoothSteer * 0.09, 0, standT),
        cornerLean * 0.5
      );
    }

    // 3. NECK & HEAD (Look into turns, check mirrors, recoil on impact)
    const lookIntoTurnYaw = this._smoothSteer * 0.32 * (1 - standT);
    const idleScanYaw = Math.sin(this._clock * 0.55) * 0.12 * standT;
    const headYaw = THREE.MathUtils.clamp(
      lookIntoTurnYaw + this.inputs.lookOffsetYaw * 0.45 + idleScanYaw,
      -0.85,
      0.85
    );
    const headPitch = THREE.MathUtils.lerp(-0.05 + recoilPitch * 0.65, 0.02, standT);

    if (b.neck) {
      b.neck.rotation.set(headPitch * 0.4, headYaw * 0.35, -cornerLean * 0.4);
    }
    if (b.head) {
      b.head.rotation.set(headPitch * 0.6, headYaw * 0.65, recoilRoll * 0.45);
    }

    // 4. LEGS (Seated straddling steering column & pressing right brake pedal vs Standing tall)
    const brakeFootPress = this._smoothBrake * 0.24 * (1 - standT);
    if (b.leftThigh && b.leftShin && b.leftFoot) {
      b.leftThigh.rotation.set(
        THREE.MathUtils.lerp(-1.28, -0.02, standT),
        THREE.MathUtils.lerp(0.22, 0.04, standT),
        THREE.MathUtils.lerp(0.18, 0.03, standT)
      );
      b.leftShin.rotation.set(THREE.MathUtils.lerp(1.24, 0.04, standT), 0, 0);
      b.leftFoot.rotation.set(THREE.MathUtils.lerp(0.08, -0.02, standT), 0, 0);
    }
    if (b.rightThigh && b.rightShin && b.rightFoot) {
      b.rightThigh.rotation.set(
        THREE.MathUtils.lerp(-1.26 + brakeFootPress * 0.25, 0.02, standT),
        THREE.MathUtils.lerp(-0.22, -0.04, standT),
        THREE.MathUtils.lerp(-0.18, -0.03, standT)
      );
      b.rightShin.rotation.set(THREE.MathUtils.lerp(1.20 - brakeFootPress * 0.4, 0.03, standT), 0, 0);
      b.rightFoot.rotation.set(THREE.MathUtils.lerp(0.10 + brakeFootPress, -0.02, standT), 0, 0);
    }

    // 5. ARMS: Analytic 2-Bone IK onto Steering Handlebar (Seated) vs Relaxed Arms (Standing)
    if (standT < 0.45) {
      this.rig.root.updateMatrixWorld(true);

      // Compute world positions of Left & Right steering handlebar grips
      const steerRad = this._smoothSteer * 0.56;
      const cosS = Math.cos(steerRad);
      const sinS = Math.sin(steerRad);

      const leftTargetWorld = new THREE.Vector3();
      const rightTargetWorld = new THREE.Vector3();

      if (this.leftGripTarget && this.rightGripTarget) {
        this.leftGripTarget.getWorldPosition(leftTargetWorld);
        this.rightGripTarget.getWorldPosition(rightTargetWorld);
      } else {
        // Compute analytic handlebar arc in driver local space
        leftTargetWorld
          .set(
            this.handlebarCenterLocal.x + this.gripHalfSpan * cosS,
            this.handlebarCenterLocal.y,
            this.handlebarCenterLocal.z - this.gripHalfSpan * sinS
          )
          .applyMatrix4(this.rig.root.matrixWorld);

        rightTargetWorld
          .set(
            this.handlebarCenterLocal.x - this.gripHalfSpan * cosS,
            this.handlebarCenterLocal.y,
            this.handlebarCenterLocal.z + this.gripHalfSpan * sinS
          )
          .applyMatrix4(this.rig.root.matrixWorld);
      }

      this._solveTwoBoneArmIK(b.leftUpperArm, b.leftForearm, b.leftHand, leftTargetWorld, 1);
      this._solveTwoBoneArmIK(b.rightUpperArm, b.rightForearm, b.rightHand, rightTargetWorld, -1);

      // Curl fingers tightly around grips
      if (b.leftFingers) b.leftFingers.rotation.x = 0.78 + this._gearShiftPulse * 0.18;
      if (b.rightFingers) b.rightFingers.rotation.x = 0.82;
    } else {
      // Relaxed standing pose beside vehicle
      const sway = Math.sin(this._clock * 1.4) * 0.03;
      if (b.leftUpperArm) b.leftUpperArm.rotation.set(0.06 + sway, 0, 0.09);
      if (b.leftForearm) b.leftForearm.rotation.set(-0.18, 0, 0);
      if (b.leftHand) b.leftHand.rotation.set(0, 0, -0.05);
      if (b.leftFingers) b.leftFingers.rotation.x = 0.18;

      if (b.rightUpperArm) b.rightUpperArm.rotation.set(0.06 - sway, 0, -0.09);
      if (b.rightForearm) b.rightForearm.rotation.set(-0.18, 0, 0);
      if (b.rightHand) b.rightHand.rotation.set(0, 0, 0.05);
      if (b.rightFingers) b.rightFingers.rotation.x = 0.18;
    }

    // 6. Blinking & Eye Saccades
    this._updateBlinkingAndEyes(dt);
  }

  dispose() {
    this._unsubCollision?.();
  }
}
