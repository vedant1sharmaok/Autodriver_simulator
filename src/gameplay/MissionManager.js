import * as THREE from 'three';
import { EVENTS } from '../core/EventBus.js';
import { DELHI_LANDMARKS } from '../world/DelhiGeoData.js';
import { DIALOGUE_CATEGORIES } from '../dialogue/HindiDialogueLibrary.js';

/**
 * Curated Iconic Delhi Auto-Rickshaw Missions + Endless Dynamic Street Pickups.
 */
const CURATED_DELHI_MISSIONS = Object.freeze([
  {
    id: 'mission_ig_to_cp',
    title: 'Central Vista Commuter',
    pickupLandmarkId: 'india_gate',
    dropLandmarkId: 'connaught_place',
    storyNote: 'Office commuter heading to Connaught Place Inner Circle.'
  },
  {
    id: 'mission_cp_to_ndls',
    title: 'Rajdhani Express Rush',
    pickupLandmarkId: 'connaught_place',
    dropLandmarkId: 'ndls_station',
    storyNote: 'Passenger rushing to New Delhi Railway Station before train departure.'
  },
  {
    id: 'mission_ndls_to_chandni',
    title: 'Old Delhi Market Run',
    pickupLandmarkId: 'ndls_station',
    dropLandmarkId: 'chandni_chowk',
    storyNote: 'Trader carrying samples into busy Chandni Chowk Bazaar.'
  },
  {
    id: 'mission_redfort_to_akshardham',
    title: 'Yamuna Flyover Crossing',
    pickupLandmarkId: 'red_fort',
    dropLandmarkId: 'akshardham',
    storyNote: 'Family visiting Swaminarayan Akshardham via NH-24 Flyover.'
  },
  {
    id: 'mission_humayun_to_lotus',
    title: 'South Delhi Heritage Tour',
    pickupLandmarkId: 'humayun_tomb',
    dropLandmarkId: 'lotus_temple',
    storyNote: 'Visitor travelling from Humayun’s Tomb to Lotus Temple.'
  },
  {
    id: 'mission_lotus_to_qutub',
    title: 'Outer Ring Road Express',
    pickupLandmarkId: 'lotus_temple',
    dropLandmarkId: 'qutub_minar',
    storyNote: 'Tourist heading across South Delhi to Qutub Minar.'
  }
]);

/**
 * Complete Delhi Passenger Transport Mission & Interactive Fare Bargaining Manager.
 *
 * Lifecycle:
 *  1. `IDLE`: Detects nearby hailing curbside commuters (or accepts a curated Delhi
 *     landmark dispatch via `[M]` or HUD button).
 *  2. `DISPATCH_PICKUP`: GPS guides driver to a waiting landmark passenger.
 *  3. `NEGOTIATING`: Opens the interactive Delhi Fare Bargaining Modal (Meter, Fair
 *     Fixed Quote, High Quote with realistic Hindi counter-offer, or Reject).
 *  4. `BOARDING`: Passenger walks to the left open auto door and sits inside rear cabin.
 *  5. `IN_TRANSIT`: Tracks live Delhi fare meter, A* GPS route, wrong-route & delay
 *     complaints, `"भैया, यहीं रोक दो!"` near-destination cue, and satisfaction score.
 *  6. `COMPLETING`: Pays fare + tip, updates reputation, disembarks passenger onto the
 *     Delhi footpath, and displays a clean Trip Summary card.
 */
export class MissionManager {
  constructor({
    scene,
    roadNetwork,
    npcManager,
    autoModel,
    vehiclePhysics,
    navigationSystem,
    satisfactionEngine,
    dialogueEngine,
    stateStore,
    eventBus,
    modalRoot
  }) {
    this.scene = scene;
    this.roadNetwork = roadNetwork;
    this.npcManager = npcManager;
    this.autoModel = autoModel;
    this.vehiclePhysics = vehiclePhysics;
    this.navigation = navigationSystem;
    this.satisfaction = satisfactionEngine;
    this.dialogue = dialogueEngine;
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.modalRoot = modalRoot;

    // Mission State Machine: IDLE | DISPATCH_PICKUP | NEGOTIATING | BOARDING | IN_TRANSIT
    this.phase = 'IDLE';
    this.currentMission = null;
    this.activePassenger = null;
    this.nearbyHailingNPC = null;
    this.curatedIndex = 0;

    // Live trip accounting
    this.liveMeterFareINR = 30;
    this.tripDistanceKm = 0;
    this._nearDropAnnounced = false;
    this._lastTelemetry = null;
    this._playerPos = new THREE.Vector3();
    this._playerFwd = new THREE.Vector3(0, 0, 1);
    this._scanTimer = 0;
    this._meterSyncTimer = 0;
    this._tripSummaryBanner = null;
    this._summaryTimeout = null;

    this._bindEvents();
  }

  _bindEvents() {
    this._unsubTelemetry = this.eventBus.on(EVENTS.VEHICLE_TELEMETRY, (tel) => {
      this._lastTelemetry = tel;
    });

    this._onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.code === 'KeyP') {
        this.interactWithNearbyPassenger();
      } else if (e.code === 'KeyM') {
        if (this.phase === 'IDLE') {
          this.startNextCuratedDispatch();
        }
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
  }

  _getLandmarkById(id) {
    return DELHI_LANDMARKS.find((l) => l.id === id) || DELHI_LANDMARKS[0];
  }

  /**
   * Picks a realistic Delhi destination landmark at least 380m away from current position.
   */
  _pickDestinationLandmark(fromPos) {
    const candidates = DELHI_LANDMARKS.filter(
      (lm) => Math.hypot(lm.pickupPoint.x - fromPos.x, lm.pickupPoint.z - fromPos.z) > 380
    );
    const pool = candidates.length > 0 ? candidates : DELHI_LANDMARKS;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /**
   * Calculates realistic Delhi auto-rickshaw fare (₹30 base for first 1.5 km + ₹11/km,
   * scaled gently for simulator distance readability).
   */
  _estimateDelhiFareINR(routeMeters) {
    const simulatedKm = Math.max(1.5, routeMeters / 240); // Delhi compressed city scale
    const raw = 30 + Math.max(0, simulatedKm - 1.5) * 28;
    return Math.round(raw / 10) * 10; // Rounded to nearest ₹10 note
  }

  /**
   * Dispatches the next curated Delhi Landmark pickup mission so players always have
   * structured objectives in addition to free-roam street hailing.
   */
  startNextCuratedDispatch() {
    if (this.phase !== 'IDLE') return false;

    const spec = CURATED_DELHI_MISSIONS[this.curatedIndex % CURATED_DELHI_MISSIONS.length];
    this.curatedIndex += 1;

    const pickupLm = this._getLandmarkById(spec.pickupLandmarkId);
    const dropLm = this._getLandmarkById(spec.dropLandmarkId);
    const passenger = this.npcManager.spawnMissionPassengerAt(pickupLm.id);

    this.activePassenger = passenger;
    this.phase = 'DISPATCH_PICKUP';

    this.vehiclePhysics.getPosition(this._playerPos);
    this.currentMission = {
      id: spec.id,
      title: spec.title,
      storyNote: spec.storyNote,
      pickupLandmark: pickupLm,
      destinationLandmark: dropLm,
      passengerName: passenger.profile.name,
      passengerGender: passenger.profile.gender,
      usedMeter: false,
      agreedFareINR: 0,
      fairFareINR: 0
    };

    this.stateStore.state.mission.active = { ...this.currentMission, phase: this.phase };

    this.navigation.setRoute(this._playerPos, {
      x: pickupLm.pickupPoint.x,
      z: pickupLm.pickupPoint.z,
      name: pickupLm.name,
      hindiName: pickupLm.hindiName,
      mode: 'PICKUP'
    });

    this.eventBus.emit(EVENTS.PASSENGER_OFFER, {
      phase: 'DISPATCH_PICKUP',
      mission: this.currentMission
    });

    return true;
  }

  /**
   * Called when player presses `[P]` or taps the mobile Hail/Interact button near a passenger.
   */
  interactWithNearbyPassenger() {
    if (this.phase === 'NEGOTIATING') return false;

    const speedKmh = this.vehiclePhysics ? this.vehiclePhysics.getSpeedKmh() : 0;
    if (speedKmh > 12) return false;

    if (this.phase === 'DISPATCH_PICKUP' && this.activePassenger) {
      this.vehiclePhysics.getPosition(this._playerPos);
      if (this.activePassenger.position.distanceTo(this._playerPos) <= 18) {
        this._openFareNegotiation(this.activePassenger, this.currentMission.destinationLandmark);
        return true;
      }
      return false;
    }

    if (this.phase === 'IDLE' && this.nearbyHailingNPC) {
      const destLm = this._pickDestinationLandmark(this.nearbyHailingNPC.position);
      this._openFareNegotiation(this.nearbyHailingNPC, destLm);
      return true;
    }

    return false;
  }

  /**
   * Opens the authentic Delhi Fare Bargaining Modal with Hindi voice inquiry & counter-offers.
   */
  _openFareNegotiation(passengerNPC, destinationLandmark) {
    this.phase = 'NEGOTIATING';
    this.activePassenger = passengerNPC;
    passengerNPC.isReservedForMission = true;

    this.vehiclePhysics.getPosition(this._playerPos);
    const routePts = this.roadNetwork.findShortestPath(this._playerPos, destinationLandmark.pickupPoint);
    let routeMeters = 0;
    for (let i = 0; i < routePts.length - 1; i++) {
      routeMeters += Math.hypot(routePts[i + 1].x - routePts[i].x, routePts[i + 1].z - routePts[i].z);
    }

    const fairFareINR = Math.max(80, this._estimateDelhiFareINR(routeMeters));
    const highQuoteINR = Math.round((fairFareINR * 1.42) / 10) * 10;
    const counterOfferINR = Math.round((fairFareINR * 1.08) / 10) * 10;

    const pMeta = {
      name: passengerNPC.profile.name,
      gender: passengerNPC.profile.gender,
      ageGroup: passengerNPC.profile.ageGroup,
      seed: passengerNPC.profile.seed
    };

    this.currentMission = {
      id: this.currentMission?.id || `street_${Date.now()}`,
      title: this.currentMission?.title || `Drop to ${destinationLandmark.name}`,
      storyNote: this.currentMission?.storyNote || `Street hail heading toward ${destinationLandmark.name}.`,
      destinationLandmark,
      passengerName: passengerNPC.profile.name,
      passengerGender: passengerNPC.profile.gender,
      routeMeters,
      fairFareINR,
      highQuoteINR,
      counterOfferINR,
      usedMeter: false,
      agreedFareINR: fairFareINR,
      bargainStage: 0
    };

    this.stateStore.state.mission.active = { ...this.currentMission, phase: this.phase };

    // Speak opening Hindi fare inquiry ("कितना पैसा लोगे?" or "मीटर से चलोगे या नहीं?")
    this.dialogue.setActivePassenger(passengerNPC);
    this.dialogue.triggerCategory(DIALOGUE_CATEGORIES.FARE_INQUIRY, pMeta, true);

    this._renderBargainModal(pMeta);
  }

  _renderBargainModal(pMeta) {
    if (!this.modalRoot || !this.currentMission) return;
    const m = this.currentMission;
    const distKm = (m.routeMeters / 1000).toFixed(1);

    this.modalRoot.classList.remove('hidden');

    if (m.bargainStage === 0) {
      this.modalRoot.innerHTML = `
        <div class="boot-panel" style="max-width: 580px; width: 92%;">
          <div class="boot-badge">DELHI PASSENGER REQUEST • FARE NEGOTIATION</div>
          <h2 style="font-size: 20px; margin-bottom: 4px;">
            ${m.passengerName} → ${m.destinationLandmark.name}
          </h2>
          <p style="font-size: 13px; color: #e6b122; margin-bottom: 10px;">
            ${m.destinationLandmark.hindiName} • Distance: ~${distKm} km • Fair Rate: ₹${m.fairFareINR}
          </p>
          <p style="font-size: 13px; color: #dbe2ea; padding: 10px 12px; background: rgba(255,255,255,0.05); border-radius: 6px; margin-bottom: 16px;">
            “भैया, ${m.destinationLandmark.hindiName} चलोगे? कितने पैसे लगेंगे? मीटर से चलोगे या नहीं?”
          </p>

          <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;">
            <button type="button" id="btn-fare-meter" class="sim-btn primary">
              Run By Meter (≈ ₹${m.fairFareINR})
            </button>
            <button type="button" id="btn-fare-fair" class="sim-btn secondary">
              Fixed Fair Fare (₹${m.fairFareINR})
            </button>
            <button type="button" id="btn-fare-high" class="sim-btn secondary" style="border-color: #d9a426; color: #f0c24b;">
              Bargain High (₹${m.highQuoteINR})
            </button>
            <button type="button" id="btn-fare-reject" class="sim-btn secondary" style="color: #e06c62;">
              Decline Ride
            </button>
          </div>
        </div>
      `;

      this.modalRoot.querySelector('#btn-fare-meter')?.addEventListener('click', () => {
        this._acceptDeal(m.fairFareINR, true, pMeta);
      });
      this.modalRoot.querySelector('#btn-fare-fair')?.addEventListener('click', () => {
        this._acceptDeal(m.fairFareINR, false, pMeta);
      });
      this.modalRoot.querySelector('#btn-fare-high')?.addEventListener('click', () => {
        // Trigger classic Delhi bargaining back-and-forth!
        m.bargainStage = 1;
        this.dialogue.playFareBargainSequence(pMeta);
        this._renderBargainModal(pMeta);
      });
      this.modalRoot.querySelector('#btn-fare-reject')?.addEventListener('click', () => {
        this._rejectDeal(pMeta, false);
      });
    } else {
      // Stage 1: Passenger Counter-Offer ("अरे भैया, इतना ज्यादा क्यों? डेढ़ सौ में चलो, नहीं तो रहने दो।")
      this.modalRoot.innerHTML = `
        <div class="boot-panel" style="max-width: 580px; width: 92%;">
          <div class="boot-badge">PASSENGER COUNTER-OFFER • BARGAINING</div>
          <h2 style="font-size: 19px; margin-bottom: 8px;">${m.passengerName} is Bargaining!</h2>
          <div style="font-size: 13px; color: #edf2f7; padding: 12px; background: rgba(217, 164, 38, 0.12); border-left: 3px solid #d9a426; border-radius: 6px; margin-bottom: 16px; line-height: 1.55;">
            <div><strong>Passenger:</strong> “अरे भैया, इतना ज्यादा क्यों? इतना कौन लेता है भाई?”</div>
            <div style="color: #9ed9b0; margin-top: 4px;"><strong>You:</strong> “मैडम/भाई साहब, दिल्ली में ट्रैफिक बहुत है।”</div>
            <div style="margin-top: 4px;"><strong>Passenger:</strong> “₹${m.counterOfferINR} में चलो, नहीं तो रहने दो।”</div>
          </div>

          <div style="display: flex; flex-wrap: wrap; gap: 10px; justify-content: flex-end;">
            <button type="button" id="btn-bargain-accept-counter" class="sim-btn primary">
              Accept ₹${m.counterOfferINR}
            </button>
            <button type="button" id="btn-bargain-insist" class="sim-btn secondary" style="border-color: #d9a426;">
              Insist ₹${m.highQuoteINR} (Risky)
            </button>
            <button type="button" id="btn-bargain-walkaway" class="sim-btn secondary" style="color: #e06c62;">
              Let Go
            </button>
          </div>
        </div>
      `;

      this.modalRoot.querySelector('#btn-bargain-accept-counter')?.addEventListener('click', () => {
        this._acceptDeal(m.counterOfferINR, false, pMeta);
      });
      this.modalRoot.querySelector('#btn-bargain-insist')?.addEventListener('click', () => {
        const toughness = this.activePassenger?.profile?.bargainToughness ?? 0.6;
        // Tough Delhi commuters walk away to take the Metro if overcharged!
        if (Math.random() > toughness * 0.78) {
          this._acceptDeal(m.highQuoteINR, false, pMeta);
        } else {
          this._rejectDeal(pMeta, true);
        }
      });
      this.modalRoot.querySelector('#btn-bargain-walkaway')?.addEventListener('click', () => {
        this._rejectDeal(pMeta, false);
      });
    }
  }

  _closeModal() {
    if (!this.modalRoot) return;
    this.modalRoot.classList.add('hidden');
    this.modalRoot.innerHTML = '';
  }

  _acceptDeal(agreedFareINR, usedMeter, pMeta) {
    this._closeModal();
    if (!this.activePassenger || !this.currentMission) return;

    this.currentMission.agreedFareINR = agreedFareINR;
    this.currentMission.usedMeter = usedMeter;
    this.phase = 'BOARDING';
    this.liveMeterFareINR = usedMeter ? 30 : agreedFareINR;
    this.tripDistanceKm = 0;
    this._nearDropAnnounced = false;

    this.dialogue.triggerCategory(DIALOGUE_CATEGORIES.FARE_BARGAIN_ACCEPT, pMeta, true);

    // Command NPC to walk over and climb into center rear cabin seat
    const centerSeat = this.autoModel.passengerSeatSockets[1] || this.autoModel.passengerSeatSockets[0];
    this.activePassenger.beginBoarding(this.vehiclePhysics, centerSeat);

    this.eventBus.emit(EVENTS.PASSENGER_BARGAIN_RESULT, {
      accepted: true,
      agreedFareINR,
      usedMeter
    });
  }

  _rejectDeal(pMeta, angryReject = false) {
    this._closeModal();
    if (angryReject) {
      this.dialogue.triggerCategory(DIALOGUE_CATEGORIES.FARE_BARGAIN_REJECT, pMeta, true);
    }
    if (this.activePassenger) {
      this.activePassenger.isReservedForMission = false;
      this.activePassenger.setState('WALK_FOOTPATH', 14);
    }
    this.dialogue.clearActivePassenger();
    this.activePassenger = null;
    this.currentMission = null;
    this.phase = 'IDLE';
    this.navigation.clearRoute();
    this.stateStore.state.mission.active = null;
    this.autoModel.updateFareMeter(30, 'FOR HIRE');

    this.eventBus.emit(EVENTS.PASSENGER_BARGAIN_RESULT, {
      accepted: false
    });
  }

  _onPassengerSeated() {
    this.phase = 'IN_TRANSIT';
    const m = this.currentMission;
    const dest = m.destinationLandmark;

    this.vehiclePhysics.getPosition(this._playerPos);
    this.navigation.setRoute(this._playerPos, {
      x: dest.pickupPoint.x,
      z: dest.pickupPoint.z,
      name: dest.name,
      hindiName: dest.hindiName,
      mode: 'DROPOFF'
    });

    this.autoModel.updateFareMeter(this.liveMeterFareINR, 'HIRED');

    this.satisfaction.startTrip({
      routeMeters: this.navigation.totalRouteMeters || m.routeMeters,
      agreedFareINR: m.agreedFareINR,
      fairFareINR: m.fairFareINR,
      usedMeter: m.usedMeter,
      patience: this.activePassenger?.profile?.patience ?? 0.7
    });

    this.stateStore.state.mission.active = { ...m, phase: this.phase };

    this.eventBus.emit(EVENTS.PASSENGER_BOARDED, {
      mission: m,
      passenger: this.activePassenger.profile
    });
  }

  _completeCurrentTrip() {
    const m = this.currentMission;
    const passenger = this.activePassenger;
    if (!m || !passenger) return;

    const finalBaseFare = m.usedMeter ? Math.round(this.liveMeterFareINR) : m.agreedFareINR;
    const summary = this.satisfaction.completeTrip(finalBaseFare);
    const totalEarned = finalBaseFare + summary.tipINR;

    // Credit earnings & stats
    const player = this.stateStore.state.player;
    player.cashINR += totalEarned;
    player.completedRides += 1;
    this.stateStore.save();

    // Speak contextual Hindi arrival & payment dialogue
    const pMeta = {
      name: passenger.profile.name,
      gender: passenger.profile.gender,
      ageGroup: passenger.profile.ageGroup,
      seed: passenger.profile.seed
    };

    if (summary.finalScore < 48) {
      this.dialogue.enqueueById('exp_arrive_angry_01', pMeta, true);
    } else {
      this.dialogue.triggerCategory(DIALOGUE_CATEGORIES.DESTINATION_ARRIVED, pMeta, true);
      this.dialogue.enqueueById('exp_arrive_driver_01', { name: 'आप (ऑटो ड्राइवर)', gender: 'male' }, false);
    }

    // Disembark passenger safely onto left side of auto-rickshaw & walk toward landmark
    const exitWorld = new THREE.Vector3(1.25, 0.05, -0.55).applyMatrix4(this.autoModel.root.matrixWorld);
    const walkAway = new THREE.Vector3(
      m.destinationLandmark.x,
      0.14,
      m.destinationLandmark.z
    );
    passenger.disembarkFromAuto(this.npcManager.root, exitWorld, walkAway);

    this.dialogue.clearActivePassenger();
    this.navigation.clearRoute();
    this.autoModel.updateFareMeter(30, 'FOR HIRE');

    this._tripSummaryBanner = {
      destination: m.destinationLandmark.name,
      baseFare: finalBaseFare,
      tipINR: summary.tipINR,
      totalEarned,
      stars: summary.stars,
      finalScore: summary.finalScore
    };

    clearTimeout(this._summaryTimeout);
    this._summaryTimeout = setTimeout(() => {
      this._tripSummaryBanner = null;
    }, 6500);

    this.eventBus.emit(EVENTS.PASSENGER_DROPPED, {
      mission: m,
      ...summary,
      baseFare: finalBaseFare,
      totalEarned
    });

    this.activePassenger = null;
    this.currentMission = null;
    this.phase = 'IDLE';
    this.stateStore.state.mission.active = null;
  }

  getMissionHUDState() {
    return {
      phase: this.phase,
      mission: this.currentMission,
      nearbyHailingNPC: this.nearbyHailingNPC
        ? {
            name: this.nearbyHailingNPC.profile.name,
            distance: Math.round(this.nearbyHailingNPC.position.distanceTo(this._playerPos))
          }
        : null,
      navigation: this.navigation.getSnapshot(),
      satisfaction: Math.round(this.satisfaction.score),
      liveFareINR: Math.round(this.liveMeterFareINR),
      tripSummaryBanner: this._tripSummaryBanner
    };
  }

  update(dt) {
    if (!this.vehiclePhysics) return;

    this.vehiclePhysics.getPosition(this._playerPos);
    this.vehiclePhysics.getForwardDirection(this._playerFwd);
    const speedKmh = this.vehiclePhysics.getSpeedKmh();

    // Update GPS navigation
    this.navigation.update(
      dt,
      this._playerPos,
      this._playerFwd,
      speedKmh,
      this.phase === 'IN_TRANSIT'
    );

    if (this.phase === 'IDLE') {
      // Periodically detect nearby curbside commuters waving for an auto (~4 Hz)
      this._scanTimer += dt;
      if (this._scanTimer >= 0.25) {
        this._scanTimer = 0;
        this.nearbyHailingNPC = this.npcManager.findNearestHailingPassenger(this._playerPos, 15);
      }
      return;
    }

    if (this.phase === 'DISPATCH_PICKUP' && this.activePassenger) {
      const dist = this.activePassenger.position.distanceTo(this._playerPos);
      if (dist <= 14 && speedKmh < 8) {
        this._openFareNegotiation(this.activePassenger, this.currentMission.destinationLandmark);
      }
      return;
    }

    if (this.phase === 'BOARDING' && this.activePassenger) {
      if (this.activePassenger.isBoarded) {
        this._onPassengerSeated();
      }
      return;
    }

    if (this.phase === 'IN_TRANSIT' && this.currentMission) {
      // 1. Update live passenger satisfaction scoring
      this.satisfaction.update(dt, this._lastTelemetry);

      // 2. Tick official Delhi CNG meter when running by meter
      const distStepKm = (speedKmh / 3600) * dt;
      this.tripDistanceKm += distStepKm;
      if (this.currentMission.usedMeter) {
        this.liveMeterFareINR += distStepKm * 95; // Scaled for Delhi compressed km
        this._meterSyncTimer += dt;
        if (this._meterSyncTimer >= 1.2) {
          this._meterSyncTimer = 0;
          this.autoModel.updateFareMeter(this.liveMeterFareINR, 'HIRED');
        }
      }

      // 3. Check arrival at destination landmark drop-off zone
      const dest = this.currentMission.destinationLandmark.pickupPoint;
      const distToDrop = Math.hypot(this._playerPos.x - dest.x, this._playerPos.z - dest.z);

      // Authentic Hindi cue as auto approaches the stop: "भैया, यहीं रोक दो!"
      if (distToDrop < 36 && !this._nearDropAnnounced) {
        this._nearDropAnnounced = true;
        this.dialogue.triggerCategory(DIALOGUE_CATEGORIES.STOP_HERE, null, false);
      }

      if (distToDrop <= 16.5 && speedKmh < 5.5) {
        this._completeCurrentTrip();
      }
    }
  }

  dispose() {
    this._unsubTelemetry?.();
    window.removeEventListener('keydown', this._onKeyDown);
    clearTimeout(this._summaryTimeout);
    this._closeModal();
  }
}
