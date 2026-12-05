import * as THREE from 'three';

/**
 * Contextual Skeletal Animation Controller for Indian NPCs.
 *
 * Drives smooth, non-robotic skeletal motion across all Delhi behavioral states:
 *  - IDLE: Natural weight shift, breathing & occasional phone glance
 *  - WALK / CROSS_ROAD: Individualized gait cycle (brisk, steady, elderly stoop,
 *    energetic child, hurried delivery rider, heavy worker stride)
 *  - CONVERSE: Expressive Indian conversational hand & head-bob gestures
 *  - BARGAIN / ARGUE: Animated emphatic forearm/hand gestures & leaning
 *  - HAIL_AUTO: Raised right arm waving down approaching auto-rickshaw
 *  - SEATED: Natural seated posture on rear Bajaj RE passenger bench with
 *    speaking head gestures & road sway
 *  - POLICE_DIRECT: Delhi Traffic Police alternating halt-palm & wave-through gestures
 *  - VENDOR_WORK: Tending roadside stall & beckoning shoppers
 *  - REACT_DANGER: Startled flinch, raised defensive arms & rapid sidestep
 *  - GATHER_ACCIDENT: Concerned onlookers gesturing & craning toward collision
 */
export class NPCAnimator {
  constructor(npcRig) {
    this.rig = npcRig;
    this.profile = npcRig.profile;

    this.state = 'IDLE';
    this.phase = (this.profile?.seed || 1) * 1.37; // De-sync crowds so nobody marches in lockstep
    this.moveSpeedMs = 0;
    this.lookTargetYaw = 0; // Local yaw in radians toward point of interest
    this.isSpeaking = false;

    this._smoothSpeed = 0;
    this._smoothLookYaw = 0;
  }

  setState(nextState) {
    if (this.state !== nextState) {
      this.state = nextState;
    }
  }

  setMovementSpeed(speedMs) {
    this.moveSpeedMs = speedMs;
  }

  setLookOffsetYaw(localYawRad) {
    this.lookTargetYaw = THREE.MathUtils.clamp(localYawRad, -1.1, 1.1);
  }

  setSpeaking(speaking) {
    this.isSpeaking = Boolean(speaking);
  }

  _lerpBoneRot(bone, rx, ry, rz, alpha) {
    if (!bone) return;
    bone.rotation.x = THREE.MathUtils.lerp(bone.rotation.x, rx, alpha);
    bone.rotation.y = THREE.MathUtils.lerp(bone.rotation.y, ry, alpha);
    bone.rotation.z = THREE.MathUtils.lerp(bone.rotation.z, rz, alpha);
  }

  update(dt) {
    const b = this.rig.bones;
    if (!b || !b.hips) return;

    const alpha = Math.min(1, 1 - Math.exp(-11 * dt));
    this._smoothSpeed = THREE.MathUtils.lerp(this._smoothSpeed, this.moveSpeedMs, alpha);
    this._smoothLookYaw = THREE.MathUtils.lerp(this._smoothLookYaw, this.lookTargetYaw, alpha);

    // Advance animation phase proportional to movement speed or idle cadence
    const isMoving = this._smoothSpeed > 0.12 && this.state !== 'SEATED';
    const gait = this.profile?.gaitStyle || 'STEADY';
    const cadenceMult =
      gait === 'HURRIED' ? 5.6 : gait === 'ENERGETIC' ? 5.4 : gait === 'ELDERLY_STOOP' ? 3.5 : 4.6;

    this.phase += dt * (isMoving ? Math.max(2.2, this._smoothSpeed * cadenceMult) : 2.1);

    const t = this.phase;
    const isElderly = gait === 'ELDERLY_STOOP';
    const baseStoop = isElderly ? 0.16 : 0.02;

    // -------------------------------------------------------------------------
    // 1. SEATED PASSENGER INSIDE AUTO-RICKSHAW
    // -------------------------------------------------------------------------
    if (this.state === 'SEATED') {
      const roadVib = Math.sin(t * 6.5) * 0.005;
      b.hips.position.set(0, 0.56 + roadVib, 0);
      this._lerpBoneRot(b.hips, -0.08, 0, 0, alpha);
      this._lerpBoneRot(b.spine, 0.04 + (this.isSpeaking ? Math.sin(t * 2.8) * 0.04 : 0), 0, 0, alpha);
      this._lerpBoneRot(b.chest, 0.02, 0, 0, alpha);

      const speakHeadYaw = this.isSpeaking ? Math.sin(t * 3.2) * 0.18 : Math.sin(t * 0.7) * 0.08;
      const speakHeadPitch = this.isSpeaking ? Math.sin(t * 5.2) * 0.09 : 0;
      this._lerpBoneRot(b.head, speakHeadPitch, this._smoothLookYaw * 0.6 + speakHeadYaw, 0, alpha);

      // Legs folded cleanly on cabin floor
      this._lerpBoneRot(b.leftThigh, -1.42, 0.08, 0.06, alpha);
      this._lerpBoneRot(b.leftShin, 1.38, 0, 0, alpha);
      this._lerpBoneRot(b.rightThigh, -1.42, -0.08, -0.06, alpha);
      this._lerpBoneRot(b.rightShin, 1.38, 0, 0, alpha);

      // Arms resting on lap or gesturing when complaining to driver!
      if (this.isSpeaking) {
        this._lerpBoneRot(b.rightUpperArm, -0.68 + Math.sin(t * 4.4) * 0.18, 0.1, -0.14, alpha);
        this._lerpBoneRot(b.rightForearm, -0.82 + Math.cos(t * 4.4) * 0.22, 0, 0, alpha);
      } else {
        this._lerpBoneRot(b.rightUpperArm, -0.35, 0.12, -0.08, alpha);
        this._lerpBoneRot(b.rightForearm, -0.95, 0, 0, alpha);
      }
      this._lerpBoneRot(b.leftUpperArm, -0.35, -0.12, 0.08, alpha);
      this._lerpBoneRot(b.leftForearm, -0.95, 0, 0, alpha);
      return;
    }

    // -------------------------------------------------------------------------
    // 2. LOCOMOTION (WALKING / CROSSING / FLEEING)
    // -------------------------------------------------------------------------
    if (isMoving) {
      const strideAmp = THREE.MathUtils.clamp(this._smoothSpeed * 0.44, 0.22, 0.68) * (isElderly ? 0.68 : 1.0);
      const s = Math.sin(t);
      const c = Math.cos(t);

      // Subtle vertical stride bob & hip counter-sway
      b.hips.position.set(0, 0.90 + Math.abs(c) * 0.032 - (isElderly ? 0.03 : 0), 0);
      this._lerpBoneRot(b.hips, 0, s * 0.06, s * 0.035, alpha);
      this._lerpBoneRot(b.spine, baseStoop + 0.04, -s * 0.07, -s * 0.025, alpha);
      this._lerpBoneRot(b.chest, 0.02, -s * 0.06, 0, alpha);

      // Legs (opposite phase + realistic knee flexion during swing)
      const leftHipX = s * strideAmp;
      const rightHipX = -s * strideAmp;
      const leftKnee = Math.max(0.06, -c * strideAmp * 1.15);
      const rightKnee = Math.max(0.06, c * strideAmp * 1.15);

      this._lerpBoneRot(b.leftThigh, leftHipX, 0, 0.02, alpha);
      this._lerpBoneRot(b.leftShin, leftKnee, 0, 0, alpha);
      this._lerpBoneRot(b.rightThigh, rightHipX, 0, -0.02, alpha);
      this._lerpBoneRot(b.rightShin, rightKnee, 0, 0, alpha);

      // Natural counter-swinging arms (keep right arm slightly steadier if holding walking cane)
      const armAmp = strideAmp * 0.72;
      const rightArmMult = this.profile?.accessory === 'walking_cane' ? 0.32 : 1.0;

      if (this.state === 'REACT_DANGER') {
        // Startled hands raised defensively while dodging auto-rickshaw
        this._lerpBoneRot(b.leftUpperArm, -1.25, 0, 0.42, alpha);
        this._lerpBoneRot(b.leftForearm, -0.75, 0, 0, alpha);
        this._lerpBoneRot(b.rightUpperArm, -1.25, 0, -0.42, alpha);
        this._lerpBoneRot(b.rightForearm, -0.75, 0, 0, alpha);
      } else {
        this._lerpBoneRot(b.leftUpperArm, -s * armAmp, 0, 0.08, alpha);
        this._lerpBoneRot(b.leftForearm, -0.22 - Math.max(0, s * 0.25), 0, 0, alpha);
        this._lerpBoneRot(b.rightUpperArm, s * armAmp * rightArmMult, 0, -0.08, alpha);
        this._lerpBoneRot(b.rightForearm, -0.22 - Math.max(0, -s * 0.25 * rightArmMult), 0, 0, alpha);
      }

      this._lerpBoneRot(b.head, -baseStoop * 0.5, this._smoothLookYaw, 0, alpha);
      return;
    }

    // -------------------------------------------------------------------------
    // 3. STATIONARY CONTEXTUAL DELHI BEHAVIOURS
    // -------------------------------------------------------------------------
    const breath = Math.sin(t * 0.9) * 0.014;
    b.hips.position.set(0, 0.90 - (isElderly ? 0.03 : 0), 0);
    this._lerpBoneRot(b.hips, 0, Math.sin(t * 0.4) * 0.03, 0, alpha);
    this._lerpBoneRot(b.leftThigh, -0.02, 0.04, 0.03, alpha);
    this._lerpBoneRot(b.leftShin, 0.04, 0, 0, alpha);
    this._lerpBoneRot(b.rightThigh, 0.02, -0.04, -0.03, alpha);
    this._lerpBoneRot(b.rightShin, 0.04, 0, 0, alpha);

    if (this.state === 'HAIL_AUTO') {
      // Authentic Indian auto-hailing gesture: extended right arm gently waving palm downward
      this._lerpBoneRot(b.spine, baseStoop - 0.02, 0.08, 0, alpha);
      this._lerpBoneRot(b.chest, breath, 0.08, 0, alpha);
      this._lerpBoneRot(b.rightUpperArm, -1.65 + Math.sin(t * 3.1) * 0.14, 0.1, -0.34, alpha);
      this._lerpBoneRot(b.rightForearm, -0.35 + Math.sin(t * 3.1) * 0.18, 0, 0, alpha);
      this._lerpBoneRot(b.leftUpperArm, 0.08, 0, 0.10, alpha);
      this._lerpBoneRot(b.leftForearm, -0.22, 0, 0, alpha);
      this._lerpBoneRot(b.head, -0.04, this._smoothLookYaw, 0, alpha);
    } else if (this.state === 'POLICE_DIRECT') {
      // Delhi Traffic Police alternating Halt palm & Wave-through arm cycle
      const cycle = Math.sin(t * 0.55);
      const haltArm = cycle > 0 ? -1.45 : -0.2;
      const waveArm = cycle <= 0 ? -1.15 + Math.sin(t * 3.6) * 0.35 : -0.2;
      this._lerpBoneRot(b.spine, 0.0, Math.sin(t * 0.45) * 0.18, 0, alpha);
      this._lerpBoneRot(b.chest, breath, 0, 0, alpha);
      this._lerpBoneRot(b.leftUpperArm, haltArm, 0, 0.32, alpha);
      this._lerpBoneRot(b.leftForearm, cycle > 0 ? -0.25 : -0.45, 0, 0, alpha);
      this._lerpBoneRot(b.rightUpperArm, waveArm, 0, -0.28, alpha);
      this._lerpBoneRot(b.rightForearm, cycle <= 0 ? -0.85 : -0.45, 0, 0, alpha);
      this._lerpBoneRot(b.head, 0.0, Math.sin(t * 0.8) * 0.35, 0, alpha);
    } else if (this.state === 'BARGAIN' || this.state === 'ARGUE') {
      // Animated emphatic Delhi street argument / bargaining hand waves
      const intensity = this.state === 'ARGUE' ? 1.35 : 0.9;
      this._lerpBoneRot(b.spine, baseStoop + 0.06, Math.sin(t * 1.4) * 0.08, 0, alpha);
      this._lerpBoneRot(b.chest, breath, 0, 0, alpha);
      this._lerpBoneRot(b.rightUpperArm, -0.78 + Math.sin(t * 2.8) * 0.25 * intensity, 0.14, -0.20, alpha);
      this._lerpBoneRot(b.rightForearm, -0.88 + Math.cos(t * 2.8) * 0.28 * intensity, 0, 0, alpha);
      this._lerpBoneRot(b.leftUpperArm, -0.62 + Math.cos(t * 2.4) * 0.18 * intensity, -0.14, 0.18, alpha);
      this._lerpBoneRot(b.leftForearm, -0.78 + Math.sin(t * 2.4) * 0.22 * intensity, 0, 0, alpha);
      this._lerpBoneRot(b.head, Math.sin(t * 2.5) * 0.08, this._smoothLookYaw + Math.sin(t * 1.8) * 0.18, Math.sin(t * 2.1) * 0.10, alpha);
    } else if (this.state === 'CONVERSE' || this.state === 'VENDOR_WORK' || this.state === 'GATHER_ACCIDENT') {
      // Expressive head-wobble / street chat / vendor beckoning
      this._lerpBoneRot(b.spine, baseStoop, Math.sin(t * 0.8) * 0.05, 0, alpha);
      this._lerpBoneRot(b.chest, breath, 0, 0, alpha);
      this._lerpBoneRot(b.rightUpperArm, -0.52 + Math.sin(t * 1.9) * 0.16, 0.1, -0.14, alpha);
      this._lerpBoneRot(b.rightForearm, -0.72 + Math.cos(t * 1.9) * 0.18, 0, 0, alpha);
      this._lerpBoneRot(b.leftUpperArm, -0.15, 0, 0.10, alpha);
      this._lerpBoneRot(b.leftForearm, -0.32, 0, 0, alpha);
      this._lerpBoneRot(b.head, Math.sin(t * 1.4) * 0.06, this._smoothLookYaw + Math.sin(t * 0.9) * 0.15, Math.sin(t * 1.6) * 0.08, alpha);
    } else if (this.state === 'REACT_DANGER') {
      // Startled freeze & defensive flinch
      this._lerpBoneRot(b.spine, -0.12, 0, 0, alpha);
      this._lerpBoneRot(b.chest, -0.06, 0, 0, alpha);
      this._lerpBoneRot(b.leftUpperArm, -1.35, 0, 0.48, alpha);
      this._lerpBoneRot(b.leftForearm, -0.95, 0, 0, alpha);
      this._lerpBoneRot(b.rightUpperArm, -1.35, 0, -0.48, alpha);
      this._lerpBoneRot(b.rightForearm, -0.95, 0, 0, alpha);
      this._lerpBoneRot(b.head, -0.1, this._smoothLookYaw, 0, alpha);
    } else {
      // Relaxed standing IDLE / WAIT_VEHICLE / SHOP
      this._lerpBoneRot(b.spine, baseStoop + breath, 0, 0, alpha);
      this._lerpBoneRot(b.chest, breath, 0, 0, alpha);
      this._lerpBoneRot(b.leftUpperArm, 0.04, 0, 0.08, alpha);
      this._lerpBoneRot(b.leftForearm, -0.18, 0, 0, alpha);
      // Occasional phone check pose for commuters with mobile phones
      if (this.profile?.accessory === 'mobile_phone' && Math.sin(t * 0.35) > 0.2) {
        this._lerpBoneRot(b.rightUpperArm, -0.58, 0.18, -0.10, alpha);
        this._lerpBoneRot(b.rightForearm, -1.15, 0, 0, alpha);
        this._lerpBoneRot(b.head, 0.24, -0.08, 0, alpha);
      } else {
        this._lerpBoneRot(b.rightUpperArm, 0.04, 0, -0.08, alpha);
        this._lerpBoneRot(b.rightForearm, -0.18, 0, 0, alpha);
        this._lerpBoneRot(b.head, -baseStoop * 0.4, this._smoothLookYaw + Math.sin(t * 0.45) * 0.18, 0, alpha);
      }
    }
  }
}
