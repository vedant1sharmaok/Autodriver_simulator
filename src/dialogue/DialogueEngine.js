import { CONFIG } from '../core/Config.js';
import { EVENTS } from '../core/EventBus.js';
import {
  DIALOGUE_CATEGORIES,
  HINDI_DIALOGUE_LINES,
  FARE_BARGAIN_SCRIPT,
  getDialogueById,
  getDialoguesByCategory
} from './HindiDialogueLibrary.js';

/**
 * Context-Aware Delhi Hindi/Hinglish Dialogue Orchestrator.
 *
 * Responsibilities:
 *  - Listens to live simulation events (collision, speeding, harsh braking,
 *    wrong-route navigation, fare bargaining, traffic jams, delays, smooth driving,
 *    arrival, police challans, district landmarks).
 *  - Maintains a priority queue preventing overlapping voices.
 *  - Enforces per-line anti-repeat cooldowns & configurable dialogue frequency.
 *  - Drives seated passenger speaking animations (`NPCAnimator.setSpeaking`).
 *  - Emits subtitle events & renders crisp Devanagari + Hinglish subtitles in
 *    `#hud-subtitle-slot`.
 */
export class DialogueEngine {
  constructor({ eventBus, stateStore, voiceSynthesizer, subtitleContainer = null }) {
    this.eventBus = eventBus;
    this.stateStore = stateStore;
    this.voice = voiceSynthesizer;
    this.subtitleContainer = subtitleContainer;

    /** @type {Array<{ line: any, speakerMeta: any, customDisplayName?: string }>} */
    this.queue = [];
    this.isProcessing = false;
    this.currentActiveEntry = null;

    // Cooldown tracking (seconds)
    this.simTime = 0;
    this.lastGlobalSpokeTime = -99;
    /** @type {Map<string, number>} */
    this.lastLineSpokeTime = new Map();

    // Active passenger reference (bound by MissionManager in CHUNK 011 or preview)
    this.activePassengerNPC = null;
    this.activePassengerMeta = {
      name: 'दिल्ली यात्री',
      gender: 'female',
      ageGroup: 'adult',
      seed: 1
    };

    // Driving behavior monitors for automatic contextual feedback
    this._speedingTimer = 0;
    this._smoothDrivingTimer = 0;
    this._trafficStuckTimer = 0;
    this._landmarkCooldown = 0;
    this._demoLineIndex = 0;

    this._bindSimulationEvents();
  }

  setActivePassenger(npcController) {
    this.activePassengerNPC = npcController || null;
    if (npcController?.profile) {
      this.activePassengerMeta = {
        name: npcController.profile.name,
        gender: npcController.profile.gender,
        ageGroup: npcController.profile.ageGroup,
        seed: npcController.profile.seed
      };
    }
  }

  clearActivePassenger() {
    if (this.activePassengerNPC?.animator) {
      this.activePassengerNPC.animator.setSpeaking(false);
    }
    this.activePassengerNPC = null;
  }

  _bindSimulationEvents() {
    // 1. Direct manual / mission trigger
    this._unsubDirect = this.eventBus.on(EVENTS.DIALOGUE_TRIGGER, (payload) => {
      if (!payload) return;
      if (payload.lineId) {
        this.enqueueById(payload.lineId, payload.speakerMeta, Boolean(payload.interrupt));
      } else if (payload.category) {
        this.triggerCategory(payload.category, payload.speakerMeta, Boolean(payload.interrupt));
      }
    });

    // 2. Vehicle Collision -> Immediate panicked/angry passenger accident reaction
    this._unsubCollision = this.eventBus.on(EVENTS.VEHICLE_COLLISION, (payload) => {
      if (!payload || (payload.severity01 || 0) < 0.14) return;
      this._smoothDrivingTimer = 0;

      if (this.activePassengerNPC || this.stateStore.state.mission.active) {
        if (payload.otherType === 'traffic_vehicle' && Math.random() < 0.55) {
          this.enqueueById('ctx_accident_02', this.activePassengerMeta, true);
        } else {
          this.triggerCategory(DIALOGUE_CATEGORIES.ACCIDENT, this.activePassengerMeta, true);
        }
      } else if (payload.severity01 > 0.25) {
        // Unoccupied auto hits something near bystanders -> Delhi street bystander scolds driver
        this.triggerCategory(DIALOGUE_CATEGORIES.BYSTANDER_REACTION, {
          name: 'राहगीर',
          gender: 'male',
          ageGroup: 'adult',
          seed: Math.floor(this.simTime)
        });
      }
    });

    // 3. Harsh Braking / Dangerous Driving -> Immediate safety warning (includes "घिन हमें भी आती है आपसे।")
    this._unsubDanger = this.eventBus.on(EVENTS.PASSENGER_DANGEROUS_DRIVING, (payload) => {
      if (!this.activePassengerNPC && !this.stateStore.state.mission.active) return;
      this._smoothDrivingTimer = 0;
      const cat =
        payload?.reason === 'HARSH_BRAKE'
          ? DIALOGUE_CATEGORIES.HARSH_BRAKE
          : DIALOGUE_CATEGORIES.DANGEROUS_DRIVING;
      this.triggerCategory(cat, this.activePassengerMeta, payload?.reason === 'HARSH_BRAKE');
    });

    // 4. Wrong Route Detection -> Immediate navigation complaint
    this._unsubWrongRoute = this.eventBus.on(EVENTS.PASSENGER_WRONG_ROUTE, () => {
      this._smoothDrivingTimer = 0;
      this.triggerCategory(DIALOGUE_CATEGORIES.WRONG_ROUTE, this.activePassengerMeta, false);
    });

    // 5. Delay / Impatience Trigger
    this._unsubDelay = this.eventBus.on(EVENTS.PASSENGER_DELAYED, () => {
      this.triggerCategory(DIALOGUE_CATEGORIES.IMPATIENT_DELAY, this.activePassengerMeta, false);
    });

    // 6. Traffic Police Challan -> Stern police dialogue
    this._unsubChallan = this.eventBus.on(EVENTS.TRAFFIC_CHALLAN, (payload) => {
      this.triggerCategory(
        DIALOGUE_CATEGORIES.POLICE_CHALLAN,
        {
          name: `ट्रैफिक पुलिस (${payload?.officerName || 'हवलदार'})`,
          gender: 'male',
          ageGroup: 'adult',
          seed: 7
        },
        true
      );
    });

    // 7. Landmark Cultural Chatter when passing India Gate, CP, or Chandni Chowk with passenger
    this._unsubDistrict = this.eventBus.on(EVENTS.DISTRICT_ENTERED, ({ district }) => {
      if (!this.activePassengerNPC || this._landmarkCooldown > 0) return;
      let lineId = null;
      if (district.id === 'lutyens_india_gate') lineId = 'exp_lm_indiagate';
      else if (district.id === 'old_delhi_chandni') lineId = 'exp_lm_chandni';
      else if (district.id === 'connaught_place') lineId = 'exp_lm_cp';
      if (lineId) {
        this._landmarkCooldown = 65;
        this.enqueueById(lineId, this.activePassengerMeta, false);
      }
    });

    // 8. Monitor live vehicle telemetry for excessive speed, traffic jams & smooth driving praise
    this._unsubTelemetry = this.eventBus.on(EVENTS.VEHICLE_TELEMETRY, (tel) => {
      if (!this.activePassengerNPC && !this.stateStore.state.mission.active) return;

      if (tel.speedKmh > CONFIG.DIALOGUE.dangerousSpeedKmh) {
        this._speedingTimer += 0.066;
        this._smoothDrivingTimer = 0;
        if (this._speedingTimer >= 2.2) {
          this._speedingTimer = -5.0; // Grace gap before next speed complaint
          const cat =
            Math.random() < 0.55
              ? DIALOGUE_CATEGORIES.EXCESSIVE_SPEED
              : DIALOGUE_CATEGORIES.DANGEROUS_DRIVING;
          this.triggerCategory(cat, this.activePassengerMeta, false);
        }
      } else {
        this._speedingTimer = Math.max(0, this._speedingTimer - 0.05);
      }

      if (tel.speedKmh < 3.5) {
        this._trafficStuckTimer += 0.066;
        if (this._trafficStuckTimer >= 12.0) {
          this._trafficStuckTimer = -14.0;
          const cat =
            Math.random() < 0.6
              ? DIALOGUE_CATEGORIES.TRAFFIC_JAM
              : DIALOGUE_CATEGORIES.IMPATIENT_DELAY;
          this.triggerCategory(cat, this.activePassengerMeta, false);
        }
      } else {
        this._trafficStuckTimer = Math.max(0, this._trafficStuckTimer - 0.12);
      }

      if (tel.speedKmh >= 18 && tel.speedKmh <= 42 && (tel.slipRatio || 0) < 0.18) {
        this._smoothDrivingTimer += 0.066;
        if (this._smoothDrivingTimer >= 26.0) {
          this._smoothDrivingTimer = -30.0;
          this.triggerCategory(DIALOGUE_CATEGORIES.POSITIVE_DRIVING, this.activePassengerMeta, false);
        }
      }
    });
  }

  /**
   * Plays the authentic multi-turn Hindi fare bargaining conversation between
   * passenger and driver (preserving exact user-supplied dialogue).
   */
  playFareBargainSequence(passengerMeta = null) {
    const pMeta = passengerMeta || this.activePassengerMeta;
    const dMeta = { name: 'आप (ऑटो ड्राइवर)', gender: 'male', ageGroup: 'adult', seed: 99 };

    // Clear lower-priority chatter so bargaining plays cleanly in order
    this.queue = [];
    for (const step of FARE_BARGAIN_SCRIPT) {
      const line = getDialogueById(step.lineId);
      if (!line) continue;
      this.queue.push({
        line,
        speakerMeta: step.speaker === 'DRIVER' ? dMeta : pMeta,
        bypassCooldown: true
      });
    }
    this._pumpQueue();
  }

  /**
   * Picks a fresh, non-recently-repeated line from a dialogue category respecting
   * configurable frequency and anti-repeat cooldowns.
   */
  triggerCategory(category, speakerMeta = null, interrupt = false) {
    const freq = Math.max(0.25, this.stateStore.state.settings.dialogueFrequency ?? 1.0);
    const minGap = CONFIG.DIALOGUE.minCooldownSeconds / freq;

    if (!interrupt && this.simTime - this.lastGlobalSpokeTime < minGap) {
      return false;
    }

    const candidates = getDialoguesByCategory(category);
    if (candidates.length === 0) return false;

    const repeatCooldown = CONFIG.DIALOGUE.repeatLineCooldownSeconds / freq;
    const fresh = candidates.filter((line) => {
      const last = this.lastLineSpokeTime.get(line.id);
      return last === undefined || this.simTime - last >= repeatCooldown;
    });

    const pool = fresh.length > 0 ? fresh : candidates;
    // Prefer mandatory Devanagari lines slightly so player hears all iconic Delhi lines
    const mandatoryPool = pool.filter((l) => l.mandatory);
    const pickFrom = mandatoryPool.length > 0 && Math.random() < 0.72 ? mandatoryPool : pool;
    const chosen = pickFrom[Math.floor(Math.random() * pickFrom.length)];

    return this.enqueueLine(chosen, speakerMeta || this.activePassengerMeta, interrupt);
  }

  enqueueById(lineId, speakerMeta = null, interrupt = false) {
    const line = getDialogueById(lineId);
    if (!line) return false;
    return this.enqueueLine(line, speakerMeta || this.activePassengerMeta, interrupt);
  }

  enqueueLine(line, speakerMeta = {}, interrupt = false) {
    if (!line) return false;

    // Prevent queueing exact duplicate already waiting or playing
    if (this.currentActiveEntry?.line.id === line.id) return false;
    if (this.queue.some((q) => q.line.id === line.id)) return false;

    const entry = {
      line,
      speakerMeta: {
        name:
          speakerMeta.name ||
          (line.speaker === 'DRIVER'
            ? 'आप (ऑटो ड्राइवर)'
            : line.speaker === 'POLICE'
              ? 'दिल्ली ट्रैफिक पुलिस'
              : 'यात्री'),
        gender: speakerMeta.gender || (line.speaker === 'DRIVER' ? 'male' : 'female'),
        ageGroup: speakerMeta.ageGroup || 'adult',
        seed: speakerMeta.seed ?? 1
      }
    };

    if (interrupt) {
      this.voice.stop();
      this.queue.unshift(entry);
    } else {
      // Cap queue length to 3 so stale complaints never pile up
      if (this.queue.length >= 3) {
        this.queue.sort((a, b) => b.line.priority - a.line.priority);
        if (entry.line.priority <= this.queue[this.queue.length - 1].line.priority) {
          return false;
        }
        this.queue.pop();
      }
      this.queue.push(entry);
      this.queue.sort((a, b) => b.line.priority - a.line.priority);
    }

    this._pumpQueue();
    return true;
  }

  /**
   * Cycles through the 20 mandatory Hindi dialogues on demand (QA test shortcut `[V]`).
   */
  triggerNextMandatorySample() {
    const mandatory = HINDI_DIALOGUE_LINES.filter((l) => l.mandatory);
    const line = mandatory[this._demoLineIndex % mandatory.length];
    this._demoLineIndex += 1;
    this.enqueueLine(
      line,
      {
        name: this._demoLineIndex % 2 === 0 ? 'नेहा गुप्ता (यात्री)' : 'राजेश शर्मा (यात्री)',
        gender: this._demoLineIndex % 2 === 0 ? 'female' : 'male',
        ageGroup: 'adult',
        seed: this._demoLineIndex
      },
      true
    );
  }

  async _pumpQueue() {
    if (this.isProcessing) return;
    this.isProcessing = true;

    while (this.queue.length > 0) {
      const entry = this.queue.shift();
      this.currentActiveEntry = entry;
      this.lastGlobalSpokeTime = this.simTime;
      this.lastLineSpokeTime.set(entry.line.id, this.simTime);

      this._showSubtitle(entry);
      if (entry.line.speaker === 'PASSENGER' && this.activePassengerNPC?.animator) {
        this.activePassengerNPC.animator.setSpeaking(true);
      }

      await this.voice.speak(entry.line, entry.speakerMeta);

      if (this.activePassengerNPC?.animator) {
        this.activePassengerNPC.animator.setSpeaking(false);
      }
      this._hideSubtitle();
      this.currentActiveEntry = null;

      // Brief natural conversational pause between consecutive utterances
      if (this.queue.length > 0) {
        await new Promise((r) => setTimeout(r, 320));
      }
    }

    this.isProcessing = false;
  }

  _showSubtitle(entry) {
    const payload = {
      speakerName: entry.speakerMeta.name,
      speakerRole: entry.line.speaker,
      textHi: entry.line.textHi,
      textHinglish: entry.line.textHinglish,
      emotion: entry.line.emotion
    };
    this.eventBus.emit(EVENTS.DIALOGUE_SUBTITLE_SHOW, payload);

    if (!this.subtitleContainer || !this.stateStore.state.settings.subtitlesEnabled) return;

    const accentByRole =
      entry.line.speaker === 'DRIVER'
        ? '#43b572'
        : entry.line.speaker === 'POLICE'
          ? '#e05347'
          : '#e6b122';

    this.subtitleContainer.innerHTML = `
      <div style="
        display: inline-block;
        padding: 10px 18px;
        background: rgba(11, 15, 20, 0.88);
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-left: 4px solid ${accentByRole};
        border-radius: 8px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
        backdrop-filter: blur(6px);
      ">
        <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.06em; color: ${accentByRole}; margin-bottom: 3px; text-transform: uppercase;">
          ${payload.speakerName} • ${payload.emotion}
        </div>
        <div style="font-size: 17px; font-weight: 600; color: #f4f7fa; line-height: 1.35;">
          “${payload.textHi}”
        </div>
        <div style="font-size: 11px; color: #a7b4c2; margin-top: 2px;">
          ${payload.textHinglish}
        </div>
      </div>
    `;
  }

  _hideSubtitle() {
    this.eventBus.emit(EVENTS.DIALOGUE_SUBTITLE_HIDE, {});
    if (this.subtitleContainer) {
      this.subtitleContainer.innerHTML = '';
    }
  }

  update(dt) {
    this.simTime += dt;
    if (this._landmarkCooldown > 0) {
      this._landmarkCooldown = Math.max(0, this._landmarkCooldown - dt);
    }
  }

  dispose() {
    this._unsubDirect?.();
    this._unsubCollision?.();
    this._unsubDanger?.();
    this._unsubWrongRoute?.();
    this._unsubDelay?.();
    this._unsubChallan?.();
    this._unsubDistrict?.();
    this._unsubTelemetry?.();
    this.voice.stop();
    this.queue = [];
    this._hideSubtitle();
  }
}
