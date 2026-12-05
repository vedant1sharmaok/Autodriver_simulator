/**
 * Decoupled publish-subscribe EventBus for simulation subsystems.
 */
export const EVENTS = Object.freeze({
  ENGINE_READY: 'engine:ready',
  ENGINE_PAUSED: 'engine:paused',
  ENGINE_RESUMED: 'engine:resumed',
  QUALITY_CHANGED: 'graphics:qualityChanged',
  CAMERA_MODE_CHANGED: 'camera:modeChanged',

  VEHICLE_TELEMETRY: 'vehicle:telemetry',
  VEHICLE_COLLISION: 'vehicle:collision',
  VEHICLE_DAMAGED: 'vehicle:damaged',
  VEHICLE_REPAIRED: 'vehicle:repaired',
  VEHICLE_REFUELED: 'vehicle:refueled',
  VEHICLE_HORN: 'vehicle:horn',

  PASSENGER_OFFER: 'passenger:offer',
  PASSENGER_BARGAIN_RESULT: 'passenger:bargainResult',
  PASSENGER_BOARDED: 'passenger:boarded',
  PASSENGER_DROPPED: 'passenger:dropped',
  PASSENGER_WRONG_ROUTE: 'passenger:wrongRoute',
  PASSENGER_DANGEROUS_DRIVING: 'passenger:dangerousDriving',
  PASSENGER_DELAYED: 'passenger:delayed',
  PASSENGER_SATISFACTION_CHANGED: 'passenger:satisfactionChanged',

  DIALOGUE_TRIGGER: 'dialogue:trigger',
  DIALOGUE_SUBTITLE_SHOW: 'dialogue:subtitleShow',
  DIALOGUE_SUBTITLE_HIDE: 'dialogue:subtitleHide',

  NPC_ACCIDENT_WITNESSED: 'npc:accidentWitnessed',
  TRAFFIC_CHALLAN: 'traffic:challan',

  WEATHER_CHANGED: 'world:weatherChanged',
  TIME_OF_DAY_CHANGED: 'world:timeChanged',
  DISTRICT_ENTERED: 'world:districtEntered',

  DRIVER_FACE_UPDATED: 'driver:faceUpdated'
});

export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
  }

  on(eventName, handler) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(handler);
    return () => this.off(eventName, handler);
  }

  once(eventName, handler) {
    const wrapper = (payload) => {
      this.off(eventName, wrapper);
      handler(payload);
    };
    return this.on(eventName, wrapper);
  }

  off(eventName, handler) {
    const set = this.listeners.get(eventName);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) {
      this.listeners.delete(eventName);
    }
  }

  emit(eventName, payload) {
    const set = this.listeners.get(eventName);
    if (!set || set.size === 0) return;
    for (const handler of set) {
      try {
        handler(payload);
      } catch (err) {
        console.error(`[EventBus] Error in listener for "${eventName}":`, err);
      }
    }
  }

  clear() {
    this.listeners.clear();
  }
}
