import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';
import { EVENTS } from '../core/EventBus.js';

/**
 * Multi-Factor Passenger Satisfaction & Driver Reputation Scoring Engine.
 *
 * Continuously evaluates passenger comfort and satisfaction (0–100) across all
 * 7 Delhi ride-quality dimensions:
 *  1. Route Accuracy (wrong-route deviations)
 *  2. Driving Safety (overspeeding, harsh braking, excessive tire slip)
 *  3. Travel Time (meeting realistic Delhi ETA vs long delays)
 *  4. Fare Fairness (official meter / fair quote vs aggressive overcharging)
 *  5. Ride Comfort (smooth steady cruising restores minor stress)
 *  6. Collision Frequency (major impact penalties)
 *  7. Passenger Treatment (polite pick-up/drop-off, avoiding excessive horn spam)
 */
export class SatisfactionEngine {
  constructor({ eventBus, stateStore }) {
    this.eventBus = eventBus;
    this.stateStore = stateStore;

    this.active = false;
    this.score = 100;
    this.metrics = this._createCleanMetrics();
    this.patienceFactor = 0.7; // Individual passenger tolerance (0.35..1.0)
    this.targetTimeSec = 120;
    this.elapsedSec = 0;

    this._lastBroadcastScore = 100;
    this._delayWarned = false;
    this._hornSpamCount = 0;

    this._bindEvents();
  }

  _createCleanMetrics() {
    return {
      collisions: 0,
      wrongRoutes: 0,
      harshBrakes: 0,
      overspeedSec: 0,
      smoothSec: 0,
      fareFairnessOffset: 0
    };
  }

  _bindEvents() {
    this._unsubCollision = this.eventBus.on(EVENTS.VEHICLE_COLLISION, (payload) => {
      if (!this.active) return;
      const sev = payload?.severity01 ?? 0.3;
      this.metrics.collisions += 1;
      const penalty = (10 + sev * 26) * (1.35 - this.patienceFactor * 0.45);
      this._adjustScore(-penalty, 'COLLISION');
    });

    this._unsubWrongRoute = this.eventBus.on(EVENTS.PASSENGER_WRONG_ROUTE, () => {
      if (!this.active) return;
      this.metrics.wrongRoutes += 1;
      const penalty = 11 * (1.3 - this.patienceFactor * 0.35);
      this._adjustScore(-penalty, 'WRONG_ROUTE');
    });

    this._unsubDanger = this.eventBus.on(EVENTS.PASSENGER_DANGEROUS_DRIVING, (payload) => {
      if (!this.active) return;
      this.metrics.harshBrakes += 1;
      const penalty = (payload?.reason === 'HARSH_BRAKE' ? 6.5 : 8.0) * (1.25 - this.patienceFactor * 0.3);
      this._adjustScore(-penalty, 'DANGEROUS_DRIVING');
    });

    this._unsubHorn = this.eventBus.on(EVENTS.VEHICLE_HORN, (payload) => {
      if (!this.active || !payload?.active || payload.source === 'traffic') return;
      this._hornSpamCount += 1;
      if (this._hornSpamCount > 5) {
        this._adjustScore(-1.8, 'HORN_ANNOYANCE');
      }
    });
  }

  /**
   * Begins tracking a new boarded passenger trip.
   */
  startTrip({ routeMeters, agreedFareINR, fairFareINR, usedMeter = false, patience = 0.7 }) {
    this.active = true;
    this.metrics = this._createCleanMetrics();
    this.patienceFactor = THREE.MathUtils.clamp(patience, 0.35, 1.0);
    // Generous realistic Delhi ETA (~22 km/h average urban speed + 25s signal buffer)
    this.targetTimeSec = Math.max(45, (routeMeters / 6.1) + 25);
    this.elapsedSec = 0;
    this._delayWarned = false;
    this._hornSpamCount = 0;

    // Initial score reflects fare fairness negotiation
    let initial = 94;
    if (usedMeter) {
      initial = 100;
      this.metrics.fareFairnessOffset = +6;
    } else if (fairFareINR > 0) {
      const ratio = agreedFareINR / fairFareINR;
      if (ratio <= 1.05) {
        initial = 98;
        this.metrics.fareFairnessOffset = +4;
      } else if (ratio > 1.25) {
        const overchargePenalty = Math.min(18, (ratio - 1.2) * 35);
        initial = Math.round(92 - overchargePenalty);
        this.metrics.fareFairnessOffset = -Math.round(overchargePenalty);
      }
    }

    this.score = THREE.MathUtils.clamp(initial, 45, 100);
    this.stateStore.state.mission.satisfaction = Math.round(this.score);
    this._lastBroadcastScore = Math.round(this.score);

    this.eventBus.emit(EVENTS.PASSENGER_SATISFACTION_CHANGED, {
      satisfaction: Math.round(this.score),
      reason: 'TRIP_START'
    });
  }

  _adjustScore(delta, reason) {
    this.score = THREE.MathUtils.clamp(this.score + delta, 0, 100);
    const rounded = Math.round(this.score);
    this.stateStore.state.mission.satisfaction = rounded;
    if (Math.abs(rounded - this._lastBroadcastScore) >= 1) {
      this._lastBroadcastScore = rounded;
      this.eventBus.emit(EVENTS.PASSENGER_SATISFACTION_CHANGED, {
        satisfaction: rounded,
        reason
      });
    }
  }

  update(dt, telemetry) {
    if (!this.active || !telemetry) return;
    this.elapsedSec += dt;

    // 1. Excessive Speed & Tire Skid Discomfort
    if (telemetry.speedKmh > CONFIG.DIALOGUE.dangerousSpeedKmh) {
      this.metrics.overspeedSec += dt;
      this._adjustScore(-dt * 2.4 * (1.3 - this.patienceFactor * 0.35), 'OVERSPEED');
    } else if ((telemetry.slipRatio || 0) > 0.35 && telemetry.speedKmh > 18) {
      this._adjustScore(-dt * 3.0, 'SKIDDING');
    } else if (telemetry.speedKmh >= 16 && telemetry.speedKmh <= 42) {
      // Smooth, comfortable driving gently reassures nervous passengers
      this.metrics.smoothSec += dt;
      if (this.score < 96) {
        this._adjustScore(dt * 0.45, 'SMOOTH_COMFORT');
      }
    }

    // 2. Travel Time / Impatience Delay Check
    if (this.elapsedSec > this.targetTimeSec) {
      if (!this._delayWarned) {
        this._delayWarned = true;
        this.eventBus.emit(EVENTS.PASSENGER_DELAYED, {
          elapsedSec: Math.round(this.elapsedSec),
          targetTimeSec: Math.round(this.targetTimeSec)
        });
      }
      this._adjustScore(-dt * 0.65 * (1.35 - this.patienceFactor * 0.4), 'DELAY');
    }
  }

  /**
   * Finalizes the trip and returns star rating, tip INR, and reputation adjustment.
   */
  completeTrip(baseFareINR) {
    this.active = false;
    const finalScore = Math.round(this.score);
    const stars = Number(THREE.MathUtils.clamp(1 + (finalScore / 100) * 4, 1.0, 5.0).toFixed(1));

    let tipINR = 0;
    if (finalScore >= 88) {
      tipINR = Math.round(Math.max(15, baseFareINR * 0.16));
    } else if (finalScore >= 72) {
      tipINR = Math.round(Math.max(10, baseFareINR * 0.08));
    }

    // Update rolling player reputation (1.0 - 5.0)
    const player = this.stateStore.state.player;
    const completed = player.completedRides + 1;
    const weight = Math.min(0.22, 1 / (completed + 2));
    player.reputation = Number(
      THREE.MathUtils.clamp(player.reputation * (1 - weight) + stars * weight, 1.0, 5.0).toFixed(2)
    );

    return {
      finalScore,
      stars,
      tipINR,
      reputation: player.reputation,
      metrics: { ...this.metrics },
      elapsedSec: Math.round(this.elapsedSec),
      targetTimeSec: Math.round(this.targetTimeSec)
    };
  }

  cancelTrip() {
    this.active = false;
    this.score = 100;
    this.stateStore.state.mission.satisfaction = 100;
  }

  dispose() {
    this._unsubCollision?.();
    this._unsubWrongRoute?.();
    this._unsubDanger?.();
    this._unsubHorn?.();
  }
}
