import { EVENTS } from '../core/EventBus.js';

/**
 * Unified Desktop Keyboard & Android/iPad Mobile Touch Input Manager.
 *
 * Responsibilities:
 *  - Captures Desktop controls: WASD / Arrows (Drive & Steer), Space (Handbrake),
 *    H (Horn), C (Camera), L (Headlights), R (Recover Upright), P (Pickup/Bargain),
 *    G (CNG/Garage), E (Enter/Exit), M (Next Mission), F (Face Mapper), Escape (Pause)
 *  - Renders non-intrusive, ergonomic 16:9 landscape Mobile Touch Controls inside
 *    `#hud-touch-controls` supporting both Left/Right Steer Buttons and an interactive
 *    Virtual Steering Wheel (`settings.mobileControlMode`), plus Accelerator, Brake,
 *    Reverse, Handbrake, Horn, Camera, and Contextual Interact buttons.
 *  - Supports multi-touch simultaneously (e.g., steering with left thumb while modulating
 *    accelerator/brake/horn with right thumb) via Pointer Events (`pointerId` tracking).
 */
export class InputManager {
  constructor({
    touchContainer,
    vehiclePhysics,
    driverAnimator,
    cameraRig,
    missionManager,
    collisionHandler,
    faceStudioModal,
    dialogueEngine,
    stateStore,
    eventBus,
    onTogglePause
  }) {
    this.touchContainer = touchContainer;
    this.vehicle = vehiclePhysics;
    this.driverAnimator = driverAnimator;
    this.cameraRig = cameraRig;
    this.missionManager = missionManager;
    this.collisionHandler = collisionHandler;
    this.faceStudioModal = faceStudioModal;
    this.dialogueEngine = dialogueEngine;
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.onTogglePause = onTogglePause;

    this.keys = new Set();
    this.isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 1024;
    this.touchControlsVisible = this.isTouchDevice;

    // Live touch input states
    this.touchState = {
      throttle: 0,
      brake: 0,
      reverse: 0,
      steerLeft: false,
      steerRight: false,
      wheelSteer: 0, // -1..+1 when virtual wheel mode active
      handbrake: false,
      horn: false
    };

    // Virtual steering wheel drag state
    this._wheelPointerId = null;
    this._wheelCenterX = 0;
    this._wheelCenterY = 0;
    this._wheelEl = null;

    this._hornActivePrev = false;
    this._interactBtnEl = null;

    this._bindKeyboard();
    this.rebuildTouchControls();
  }

  _bindKeyboard() {
    this._onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

      if (e.code === 'Escape') {
        e.preventDefault();
        this.onTogglePause?.();
        return;
      }

      this.keys.add(e.code);

      if (e.code === 'KeyL') {
        const cur = this.vehicle.controls.headlightsOverride;
        this.vehicle.controls.headlightsOverride = cur === null ? true : !cur;
      } else if (e.code === 'KeyR' && !e.shiftKey) {
        this.vehicle.recoverUpright();
      } else if (e.code === 'KeyE' && this.driverAnimator) {
        if (this.vehicle.getSpeedKmh() < 6) {
          this.driverAnimator.toggleEnterExit();
        }
      } else if (e.code === 'KeyF' && this.faceStudioModal) {
        this.faceStudioModal.toggle();
      } else if (e.code === 'KeyV' && this.dialogueEngine) {
        this.dialogueEngine.triggerNextMandatorySample();
      } else if (e.code === 'KeyB' && this.dialogueEngine) {
        this.dialogueEngine.playFareBargainSequence();
      }
    };

    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
    };

    this._onBlur = () => {
      this.keys.clear();
      this.resetTouchInputs();
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  setTouchControlsVisible(visible) {
    this.touchControlsVisible = Boolean(visible);
    if (this.touchContainer) {
      this.touchContainer.classList.toggle('hidden', !this.touchControlsVisible);
    }
    if (!this.touchControlsVisible) {
      this.resetTouchInputs();
    }
  }

  resetTouchInputs() {
    this.touchState.throttle = 0;
    this.touchState.brake = 0;
    this.touchState.reverse = 0;
    this.touchState.steerLeft = false;
    this.touchState.steerRight = false;
    this.touchState.wheelSteer = 0;
    this.touchState.handbrake = false;
    this.touchState.horn = false;
    this._wheelPointerId = null;
    if (this._wheelEl) {
      this._wheelEl.style.transform = 'rotate(0deg)';
    }
  }

  /**
   * Builds compact, semi-transparent 16:9 landscape mobile controls placed strictly
   * along the bottom-left and bottom-right screen edges so road visibility stays clear.
   */
  rebuildTouchControls() {
    if (!this.touchContainer) return;

    const mode = this.stateStore.state.settings.mobileControlMode || 'BUTTONS';
    this.touchContainer.classList.toggle('hidden', !this.touchControlsVisible);

    const leftControlsHTML =
      mode === 'WHEEL'
        ? `
          <div class="touch-wheel-wrap">
            <div id="touch-steer-wheel" class="touch-steer-wheel" aria-label="Steering Handle">
              <div class="wheel-bar"></div>
              <div class="wheel-hub">RE</div>
            </div>
          </div>
        `
        : `
          <div class="touch-steer-buttons">
            <button type="button" class="touch-btn steer" data-touch="steerLeft" aria-label="Steer Left">◀</button>
            <button type="button" class="touch-btn steer" data-touch="steerRight" aria-label="Steer Right">▶</button>
          </div>
        `;

    this.touchContainer.innerHTML = `
      <div class="touch-cluster touch-left">
        <div class="touch-utility-row">
          <button type="button" class="touch-btn mini" data-action="horn" aria-label="Horn">HORN</button>
          <button type="button" class="touch-btn mini" data-action="camera" aria-label="Camera">CAM</button>
          <button type="button" class="touch-btn mini" data-action="interact" id="touch-btn-interact" aria-label="Interact">INTERACT</button>
        </div>
        ${leftControlsHTML}
      </div>

      <div class="touch-cluster touch-right">
        <div class="touch-pedal-row">
          <button type="button" class="touch-btn pedal rev" data-touch="reverse" aria-label="Reverse">REV</button>
          <button type="button" class="touch-btn pedal hb" data-touch="handbrake" aria-label="Handbrake">P</button>
          <button type="button" class="touch-btn pedal brake" data-touch="brake" aria-label="Brake">BRK</button>
          <button type="button" class="touch-btn pedal gas" data-touch="throttle" aria-label="Accelerate">GAS</button>
        </div>
      </div>
    `;

    this._interactBtnEl = this.touchContainer.querySelector('#touch-btn-interact');
    this._bindTouchHoldButtons();
    this._bindTouchActionButtons();
    if (mode === 'WHEEL') {
      this._bindVirtualWheel();
    }
  }

  _bindTouchHoldButtons() {
    const holdButtons = this.touchContainer.querySelectorAll('[data-touch]');
    holdButtons.forEach((btn) => {
      const key = btn.getAttribute('data-touch');

      const setHeld = (held) => {
        btn.classList.toggle('active', held);
        if (key === 'throttle' || key === 'brake' || key === 'reverse') {
          this.touchState[key] = held ? 1 : 0;
        } else {
          this.touchState[key] = held;
        }
      };

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.setPointerCapture?.(e.pointerId);
        setHeld(true);
      });
      btn.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        setHeld(false);
      });
      btn.addEventListener('pointercancel', () => setHeld(false));
      btn.addEventListener('lostpointercapture', () => setHeld(false));
    });
  }

  _bindTouchActionButtons() {
    const hornBtn = this.touchContainer.querySelector('[data-action="horn"]');
    if (hornBtn) {
      hornBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        hornBtn.setPointerCapture?.(e.pointerId);
        hornBtn.classList.add('active');
        this.touchState.horn = true;
      });
      const releaseHorn = () => {
        hornBtn.classList.remove('active');
        this.touchState.horn = false;
      };
      hornBtn.addEventListener('pointerup', releaseHorn);
      hornBtn.addEventListener('pointercancel', releaseHorn);
      hornBtn.addEventListener('lostpointercapture', releaseHorn);
    }

    this.touchContainer.querySelector('[data-action="camera"]')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.cameraRig?.cycleMode();
    });

    this.touchContainer.querySelector('[data-action="interact"]')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.triggerContextualInteract();
    });
  }

  _bindVirtualWheel() {
    this._wheelEl = this.touchContainer.querySelector('#touch-steer-wheel');
    if (!this._wheelEl) return;

    this._wheelEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._wheelPointerId = e.pointerId;
      this._wheelEl.setPointerCapture?.(e.pointerId);
      const rect = this._wheelEl.getBoundingClientRect();
      this._wheelCenterX = rect.left + rect.width * 0.5;
      this._wheelCenterY = rect.top + rect.height * 0.5;
      this._updateWheelAngle(e.clientX, e.clientY);
    });

    this._wheelEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._wheelPointerId) return;
      e.preventDefault();
      this._updateWheelAngle(e.clientX, e.clientY);
    });

    const releaseWheel = (e) => {
      if (e.pointerId !== this._wheelPointerId) return;
      this._wheelPointerId = null;
      this.touchState.wheelSteer = 0;
      this._wheelEl.style.transform = 'rotate(0deg)';
    };

    this._wheelEl.addEventListener('pointerup', releaseWheel);
    this._wheelEl.addEventListener('pointercancel', releaseWheel);
  }

  _updateWheelAngle(clientX, clientY) {
    const dx = clientX - this._wheelCenterX;
    const clamped = Math.max(-1, Math.min(1, -dx / 52)); // Drag left -> +1 (steer left)
    this.touchState.wheelSteer = clamped;
    if (this._wheelEl) {
      this._wheelEl.style.transform = `rotate(${(-clamped * 58).toFixed(1)}deg)`;
    }
  }

  /**
   * Smart single-button context interaction for mobile & HUD:
   *  1. Nearby CNG Pump or Bajaj Garage -> Refuel / Repair
   *  2. Nearby Hailing or Dispatch Passenger -> Open Fare Bargaining
   *  3. Otherwise when stopped -> Toggle Driver Enter/Exit
   */
  triggerContextualInteract() {
    const svc = this.collisionHandler?.getNearbyService();
    if (svc) {
      return this.collisionHandler.triggerNearbyService();
    }
    if (this.missionManager?.interactWithNearbyPassenger()) {
      return { ok: true, message: 'Negotiating fare with passenger' };
    }
    if (this.driverAnimator && this.vehicle.getSpeedKmh() < 6) {
      this.driverAnimator.toggleEnterExit();
      return { ok: true, message: 'Driver entering/exiting auto-rickshaw' };
    }
    return { ok: false, message: '' };
  }

  update() {
    if (!this.vehicle) return;

    const k = this.keys;
    const kbFwd = k.has('KeyW') || k.has('ArrowUp');
    const kbBack = k.has('KeyS') || k.has('ArrowDown');
    const kbLeft = k.has('KeyA') || k.has('ArrowLeft');
    const kbRight = k.has('KeyD') || k.has('ArrowRight');
    const kbHandbrake = k.has('Space');
    const kbHorn = k.has('KeyH');

    // Merge Keyboard + Mobile Touch inputs cleanly
    let throttle = Math.max(kbFwd ? 1 : 0, this.touchState.throttle);
    let brake = this.touchState.brake;
    let reverse = this.touchState.reverse;

    if (kbBack) {
      if (this.vehicle.forwardSpeedMs > 0.8) {
        brake = 1;
      } else {
        reverse = 1;
      }
    }
    if (kbFwd && this.vehicle.forwardSpeedMs < -0.6) {
      brake = 1;
      throttle = 0;
    }

    const kbSteer = (kbLeft ? 1 : 0) - (kbRight ? 1 : 0);
    const btnSteer = (this.touchState.steerLeft ? 1 : 0) - (this.touchState.steerRight ? 1 : 0);
    const touchSteer = Math.abs(this.touchState.wheelSteer) > 0.04 ? this.touchState.wheelSteer : btnSteer;
    const steer = kbSteer !== 0 ? kbSteer : touchSteer;

    const handbrake = kbHandbrake || this.touchState.handbrake;
    const horn = kbHorn || this.touchState.horn;

    // Emit horn state transitions for AudioEngine & NPCManager
    if (horn !== this._hornActivePrev) {
      this._hornActivePrev = horn;
      this.eventBus.emit(EVENTS.VEHICLE_HORN, {
        active: horn,
        source: 'player',
        position: this.vehicle.getPosition()
      });
    }

    this.vehicle.setControlState({
      throttle,
      brake,
      reverse,
      steer,
      handbrake,
      horn
    });

    // Update mobile contextual interact button label dynamically
    if (this._interactBtnEl) {
      const svc = this.collisionHandler?.getNearbyService();
      const missionState = this.missionManager?.getMissionHUDState();
      if (svc) {
        this._interactBtnEl.textContent = svc.type === 'CNG_PUMP' ? 'REFUEL' : 'REPAIR';
        this._interactBtnEl.classList.add('highlight');
      } else if (missionState?.nearbyHailingNPC || missionState?.phase === 'DISPATCH_PICKUP') {
        this._interactBtnEl.textContent = 'PICKUP';
        this._interactBtnEl.classList.add('highlight');
      } else {
        this._interactBtnEl.textContent = 'EXIT';
        this._interactBtnEl.classList.remove('highlight');
      }
    }
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    if (this.touchContainer) this.touchContainer.innerHTML = '';
  }
}
