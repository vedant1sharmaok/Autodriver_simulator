import { CONFIG } from '../core/Config.js';
import { EVENTS } from '../core/EventBus.js';

/**
 * Professional Driving Simulator HUD Manager.
 *
 * Populates the non-intrusive 16:9 landscape HUD zones inside `#hud-root`:
 *  - Top Bar: Current Delhi district, simulated 24h clock, weather badge, cash (₹),
 *    star reputation, FPS counter, and quick simulator action pills (Cam, Face, Menu)
 *  - Top-Left: Live Delhi Minimap + GPS next-turn instruction bar
 *  - Top-Right: Passenger mission status, agreed/meter fare, satisfaction meter,
 *    contextual Pickup / CNG / Repair prompt, and trip payout toast banner
 *  - Bottom-Right: Precision Speedometer, Gear readout (`R/N/1–4`), RPM bar,
 *    CNG Fuel gauge, and 5-zone Vehicle Structural Damage indicator
 */
export class HUDManager {
  constructor({
    domSlots,
    minimapRenderer,
    missionManager,
    collisionHandler,
    cameraRig,
    faceStudioModal,
    stateStore,
    eventBus,
    onOpenPause,
    getFPS
  }) {
    this.slots = domSlots;
    this.minimap = minimapRenderer;
    this.missionManager = missionManager;
    this.collisionHandler = collisionHandler;
    this.cameraRig = cameraRig;
    this.faceStudioModal = faceStudioModal;
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.onOpenPause = onOpenPause;
    this.getFPS = getFPS;

    this._lastTelemetry = {
      speedKmh: 0,
      rpm: 1100,
      gear: 0,
      fuelKg: CONFIG.AUTO_SPEC.fuelTankKgCNG,
      integrity: 100
    };

    this._toastMessage = '';
    this._toastTimer = 0;
    this._uiRefreshTimer = 0;

    this._mountDOM();
    this._bindEvents();
  }

  _mountDOM() {
    // 1. TOP BAR
    if (this.slots.topBar) {
      this.slots.topBar.innerHTML = `
        <div class="hud-pill hud-district" id="hud-district-name">India Gate & Kartavya Path</div>
        <div class="hud-pill mono" id="hud-clock-weather">09:30 • CLEAR</div>
        <div class="hud-pill cash mono" id="hud-cash">₹650</div>
        <div class="hud-pill rep mono" id="hud-rep">★ 4.5</div>
        <div class="hud-pill mono muted" id="hud-fps">60 FPS</div>
        <button type="button" class="hud-action-btn" id="hud-btn-cam" title="Switch Camera [C]">CAM</button>
        <button type="button" class="hud-action-btn" id="hud-btn-face" title="4-Angle Face Mapper [F]">FACE</button>
        <button type="button" class="hud-action-btn" id="hud-btn-menu" title="Pause & Settings [ESC]">MENU</button>
      `;

      this.slots.topBar.querySelector('#hud-btn-cam')?.addEventListener('click', () => {
        this.cameraRig?.cycleMode();
      });
      this.slots.topBar.querySelector('#hud-btn-face')?.addEventListener('click', () => {
        this.faceStudioModal?.open();
      });
      this.slots.topBar.querySelector('#hud-btn-menu')?.addEventListener('click', () => {
        this.onOpenPause?.();
      });
    }

    // 2. MINIMAP + GPS TURN BANNER
    if (this.slots.minimapSlot) {
      this.slots.minimapSlot.innerHTML = '';
      const wrap = document.createElement('div');
      wrap.className = 'minimap-frame';
      wrap.appendChild(this.minimap.getElement());

      const turnBar = document.createElement('div');
      turnBar.className = 'gps-turn-bar';
      turnBar.id = 'hud-gps-turn';
      turnBar.textContent = 'Free Roam — Press [M] for Dispatch';
      wrap.appendChild(turnBar);

      this.slots.minimapSlot.appendChild(wrap);
    }

    // 3. MISSION, PASSENGER SATISFACTION & CONTEXTUAL SERVICE PROMPT
    if (this.slots.missionSlot) {
      this.slots.missionSlot.innerHTML = `
        <div class="hud-card" id="hud-mission-card">
          <div class="hud-card-header">
            <span id="hud-mission-badge">DELHI SHIFT</span>
            <span class="mono" id="hud-mission-fare">₹30</span>
          </div>
          <div class="hud-mission-title" id="hud-mission-title">Searching for passengers...</div>
          <div class="hud-mission-sub" id="hud-mission-sub">Stop near waving commuters [P] or press [M]</div>
          <div class="sat-wrap hidden" id="hud-sat-wrap">
            <div class="sat-label">
              <span>Passenger Comfort</span>
              <span class="mono" id="hud-sat-val">100%</span>
            </div>
            <div class="hud-bar-track"><div class="hud-bar-fill" id="hud-sat-bar"></div></div>
          </div>
          <button type="button" class="hud-prompt-btn hidden" id="hud-context-btn"></button>
        </div>
        <div class="hud-toast hidden" id="hud-toast"></div>
      `;

      this.slots.missionSlot.querySelector('#hud-context-btn')?.addEventListener('click', () => {
        this._handleContextButtonClick();
      });
    }

    // 4. TELEMETRY CLUSTER (SPEEDOMETER, GEAR, CNG FUEL & 5-ZONE DAMAGE)
    if (this.slots.telemetrySlot) {
      this.slots.telemetrySlot.innerHTML = `
        <div class="hud-telemetry-card">
          <div class="tele-top">
            <div class="speed-block">
              <span class="speed-num mono" id="hud-speed-val">0</span>
              <span class="speed-unit">KM/H</span>
            </div>
            <div class="gear-badge mono" id="hud-gear-val">N</div>
          </div>
          <div class="rpm-track"><div class="rpm-fill" id="hud-rpm-bar"></div></div>

          <div class="tele-gauges">
            <div class="gauge-row">
              <span>CNG</span>
              <div class="hud-bar-track"><div class="hud-bar-fill fuel" id="hud-fuel-bar"></div></div>
              <span class="mono" id="hud-fuel-val">100%</span>
            </div>
            <div class="gauge-row">
              <span>BODY</span>
              <div class="hud-bar-track"><div class="hud-bar-fill health" id="hud-health-bar"></div></div>
              <span class="mono" id="hud-health-val">100%</span>
            </div>
          </div>

          <div class="damage-zones mono" id="hud-damage-zones">
            <span data-zone="front">F</span>
            <span data-zone="left">L</span>
            <span data-zone="right">R</span>
            <span data-zone="rear">B</span>
            <span data-zone="roof">T</span>
          </div>
        </div>
      `;
    }

    // Cache DOM refs for zero-allocation 10 Hz HUD updates
    this.el = {
      district: document.getElementById('hud-district-name'),
      clockWeather: document.getElementById('hud-clock-weather'),
      cash: document.getElementById('hud-cash'),
      rep: document.getElementById('hud-rep'),
      fps: document.getElementById('hud-fps'),
      gpsTurn: document.getElementById('hud-gps-turn'),
      missionBadge: document.getElementById('hud-mission-badge'),
      missionFare: document.getElementById('hud-mission-fare'),
      missionTitle: document.getElementById('hud-mission-title'),
      missionSub: document.getElementById('hud-mission-sub'),
      satWrap: document.getElementById('hud-sat-wrap'),
      satVal: document.getElementById('hud-sat-val'),
      satBar: document.getElementById('hud-sat-bar'),
      contextBtn: document.getElementById('hud-context-btn'),
      toast: document.getElementById('hud-toast'),
      speed: document.getElementById('hud-speed-val'),
      gear: document.getElementById('hud-gear-val'),
      rpmBar: document.getElementById('hud-rpm-bar'),
      fuelBar: document.getElementById('hud-fuel-bar'),
      fuelVal: document.getElementById('hud-fuel-val'),
      healthBar: document.getElementById('hud-health-bar'),
      healthVal: document.getElementById('hud-health-val'),
      damageZones: document.getElementById('hud-damage-zones')
    };
  }

  _bindEvents() {
    this._unsubTel = this.eventBus.on(EVENTS.VEHICLE_TELEMETRY, (tel) => {
      this._lastTelemetry = tel;
    });

    this._unsubChallan = this.eventBus.on(EVENTS.TRAFFIC_CHALLAN, (c) => {
      this.showToast(`DELHI TRAFFIC POLICE CHALLAN: -₹${c.fineINR} (${c.reason})`);
    });

    this._unsubRefuel = this.eventBus.on(EVENTS.VEHICLE_REFUELED, (r) => {
      this.showToast(`CNG Refilled at ${r.stationName} (-₹${r.costINR})`);
    });

    this._unsubRepair = this.eventBus.on(EVENTS.VEHICLE_REPAIRED, () => {
      this.showToast('Bajaj RE Auto-Rickshaw Repaired — Body & Glass Restored!');
    });

    this._unsubDrop = this.eventBus.on(EVENTS.PASSENGER_DROPPED, (d) => {
      this.showToast(
        `Ride Complete! +₹${d.totalEarned} (Tip ₹${d.tipINR}) • Rating ★${d.stars}`
      );
    });

    this._unsubCam = this.eventBus.on(EVENTS.CAMERA_MODE_CHANGED, ({ mode }) => {
      this.showToast(`Camera: ${mode.replace('_', ' ')}`);
    });
  }

  _handleContextButtonClick() {
    const svc = this.collisionHandler?.getNearbyService();
    if (svc) {
      const res = this.collisionHandler.triggerNearbyService();
      if (res?.message) this.showToast(res.message);
      return;
    }

    const mState = this.missionManager?.getMissionHUDState();
    if (mState?.phase === 'IDLE' && mState.nearbyHailingNPC) {
      this.missionManager.interactWithNearbyPassenger();
    } else if (mState?.phase === 'DISPATCH_PICKUP') {
      this.missionManager.interactWithNearbyPassenger();
    } else if (mState?.phase === 'IDLE') {
      this.missionManager.startNextCuratedDispatch();
    }
  }

  showToast(message, durationSec = 4.2) {
    this._toastMessage = message;
    this._toastTimer = durationSec;
    if (this.el.toast) {
      this.el.toast.textContent = message;
      this.el.toast.classList.remove('hidden');
    }
  }

  _formatTime(hours) {
    const h = Math.floor(hours) % 24;
    const m = Math.floor((hours - Math.floor(hours)) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  update(dt) {
    this.minimap.update(dt);

    if (this._toastTimer > 0) {
      this._toastTimer -= dt;
      if (this._toastTimer <= 0 && this.el.toast) {
        this.el.toast.classList.add('hidden');
      }
    }

    // Refresh DOM text/bars at ~12 Hz to eliminate layout thrashing
    this._uiRefreshTimer += dt;
    if (this._uiRefreshTimer < 0.083) return;
    this._uiRefreshTimer = 0;

    const s = this.stateStore.state;
    const tel = this._lastTelemetry;

    // 1. Top Bar
    if (this.el.district) this.el.district.textContent = s.player.currentDistrict;
    if (this.el.clockWeather) {
      const wLabel = s.world.weather === 'MONSOON_RAIN' ? 'MONSOON' : s.world.weather;
      this.el.clockWeather.textContent = `${this._formatTime(s.world.timeHours)} • ${wLabel}`;
    }
    if (this.el.cash) this.el.cash.textContent = `₹${Math.round(s.player.cashINR)}`;
    if (this.el.rep) this.el.rep.textContent = `★ ${Number(s.player.reputation).toFixed(1)}`;
    if (this.el.fps && this.getFPS) this.el.fps.textContent = `${this.getFPS()} FPS`;

    // 2. Telemetry Cluster
    if (this.el.speed) this.el.speed.textContent = String(Math.round(tel.speedKmh || 0));
    if (this.el.gear) {
      this.el.gear.textContent = tel.gear === -1 ? 'R' : tel.gear === 0 ? 'N' : String(tel.gear);
    }
    if (this.el.rpmBar) {
      const rpmPct = Math.min(100, Math.max(5, ((tel.rpm || 1100) / 6200) * 100));
      this.el.rpmBar.style.width = `${rpmPct.toFixed(0)}%`;
      this.el.rpmBar.style.background = rpmPct > 84 ? '#d9473b' : '#e6b122';
    }

    const fuelPct = Math.round((s.vehicle.fuelKg / CONFIG.AUTO_SPEC.fuelTankKgCNG) * 100);
    if (this.el.fuelBar) {
      this.el.fuelBar.style.width = `${fuelPct}%`;
      this.el.fuelBar.style.background = fuelPct < 20 ? '#d9473b' : '#2ecc71';
    }
    if (this.el.fuelVal) this.el.fuelVal.textContent = `${fuelPct}%`;

    const integrity = Math.round(s.vehicle.integrity);
    if (this.el.healthBar) {
      this.el.healthBar.style.width = `${integrity}%`;
      this.el.healthBar.style.background =
        integrity < 45 ? '#d9473b' : integrity < 75 ? '#e6b122' : '#4b8ec2';
    }
    if (this.el.healthVal) this.el.healthVal.textContent = `${integrity}%`;

    if (this.el.damageZones) {
      const zd = s.vehicle.zoneDamage;
      for (const span of this.el.damageZones.querySelectorAll('span[data-zone]')) {
        const z = span.getAttribute('data-zone');
        const dmg = zd[z] || 0;
        span.classList.toggle('dmg-warn', dmg >= 20 && dmg < 55);
        span.classList.toggle('dmg-crit', dmg >= 55);
      }
    }

    // 3. Mission Card, GPS Turn Bar & Contextual Action Prompt
    const mState = this.missionManager?.getMissionHUDState();
    const svc = this.collisionHandler?.getNearbyService();

    if (this.el.gpsTurn && mState) {
      if (mState.navigation?.isActive) {
        this.el.gpsTurn.textContent = mState.navigation.nextTurnInstruction;
        this.el.gpsTurn.classList.toggle('off-route', Boolean(mState.navigation.isOffRoute));
      } else {
        this.el.gpsTurn.textContent = 'Free Roam — Press [M] for Delhi Dispatch';
        this.el.gpsTurn.classList.remove('off-route');
      }
    }

    if (mState && this.el.missionTitle) {
      if (mState.phase === 'IN_TRANSIT' && mState.mission) {
        this.el.missionBadge.textContent = mState.mission.usedMeter ? 'METER HIRED' : 'FIXED FARE';
        this.el.missionFare.textContent = `₹${mState.liveFareINR}`;
        this.el.missionTitle.textContent = `Drop: ${mState.mission.destinationLandmark.name}`;
        this.el.missionSub.textContent = `${mState.mission.passengerName} • ${mState.navigation.remainingMeters}m left`;
        this.el.satWrap.classList.remove('hidden');
        this.el.satVal.textContent = `${mState.satisfaction}%`;
        this.el.satBar.style.width = `${mState.satisfaction}%`;
        this.el.satBar.style.background =
          mState.satisfaction < 45 ? '#d9473b' : mState.satisfaction < 75 ? '#e6b122' : '#32c76b';
      } else if (mState.phase === 'DISPATCH_PICKUP' && mState.mission) {
        this.el.missionBadge.textContent = 'PICKUP DISPATCH';
        this.el.missionFare.textContent = 'WAITING';
        this.el.missionTitle.textContent = `Pickup: ${mState.mission.pickupLandmark.name}`;
        this.el.missionSub.textContent = `${mState.mission.passengerName} → ${mState.mission.destinationLandmark.name} (${mState.navigation.remainingMeters}m)`;
        this.el.satWrap.classList.add('hidden');
      } else if (mState.phase === 'BOARDING' && mState.mission) {
        this.el.missionBadge.textContent = 'BOARDING';
        this.el.missionFare.textContent = `₹${mState.mission.agreedFareINR}`;
        this.el.missionTitle.textContent = `${mState.mission.passengerName} boarding...`;
        this.el.missionSub.textContent = 'Hold brake until passenger sits inside cabin.';
        this.el.satWrap.classList.add('hidden');
      } else {
        this.el.missionBadge.textContent = 'FOR HIRE';
        this.el.missionFare.textContent = '₹30 BASE';
        this.el.missionTitle.textContent = 'Delhi Free Roam';
        this.el.missionSub.textContent = 'Pull up to waving commuters [P] or Dispatch [M]';
        this.el.satWrap.classList.add('hidden');
      }

      // Dynamic Contextual Action Button (CNG / Garage / Hail / Dispatch)
      if (svc) {
        this.el.contextBtn.classList.remove('hidden');
        this.el.contextBtn.textContent =
          svc.type === 'CNG_PUMP'
            ? `[G] Refuel CNG (~₹${svc.estimatedCostINR})`
            : `[G] Repair Auto (₹${svc.estimatedCostINR})`;
      } else if (mState.phase === 'IDLE' && mState.nearbyHailingNPC) {
        this.el.contextBtn.classList.remove('hidden');
        this.el.contextBtn.textContent = `[P] Talk to ${mState.nearbyHailingNPC.name} (${mState.nearbyHailingNPC.distance}m)`;
      } else if (mState.phase === 'IDLE') {
        this.el.contextBtn.classList.remove('hidden');
        this.el.contextBtn.textContent = '[M] Dispatch Next Delhi Passenger';
      } else {
        this.el.contextBtn.classList.add('hidden');
      }
    }
  }

  dispose() {
    this._unsubTel?.();
    this._unsubChallan?.();
    this._unsubRefuel?.();
    this._unsubRepair?.();
    this._unsubDrop?.();
    this._unsubCam?.();
  }
}
