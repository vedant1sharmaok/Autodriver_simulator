import { CONFIG } from '../core/Config.js';
import { EVENTS } from '../core/EventBus.js';

/**
 * Simulator Pause & Live Settings Menu Controller.
 *
 * Provides clean executive-grade modal controls for:
 *  - Resume Shift / Fullscreen 16:9 / Open 4-Angle Driver Face Mapper
 *  - Graphics Quality Presets (`low`, `medium`, `high`, `ultra`) with instant hot-swap
 *  - Camera Mode selection (`THIRD_PERSON`, `FIRST_PERSON`, `INTERIOR_MIRROR`, `ORBIT_INSPECT`)
 *  - Audio Bus sliders (Master, Engine, City Ambience, Hindi Voice, SFX)
 *  - Dialogue Settings (Hindi Voice toggle, Subtitles toggle, Dialogue Frequency)
 *  - Environment Controls (Delhi Morning / Sunset / Night & Clear / Haze / Monsoon Rain)
 *  - Mobile Touch Controls toggle & Steering Mode (Left/Right Buttons vs Virtual Handlebar)
 */
export class MenusManager {
  constructor({
    modalRoot,
    engine,
    audioEngine,
    inputManager,
    faceStudioModal,
    stateStore,
    eventBus
  }) {
    this.modalRoot = modalRoot;
    this.engine = engine;
    this.audioEngine = audioEngine;
    this.inputManager = inputManager;
    this.faceStudioModal = faceStudioModal;
    this.stateStore = stateStore;
    this.eventBus = eventBus;

    this.isOpen = false;
    this.activeTab = 'PAUSE'; // PAUSE | SETTINGS
  }

  togglePause() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open('PAUSE');
    }
  }

  open(tab = 'PAUSE') {
    if (!this.modalRoot) return;
    this.isOpen = true;
    this.activeTab = tab;
    this.engine.pause();
    this.modalRoot.classList.remove('hidden');
    this._render();
  }

  close() {
    if (!this.modalRoot || !this.isOpen) return;
    this.isOpen = false;
    this.modalRoot.classList.add('hidden');
    this.modalRoot.innerHTML = '';
    this.stateStore.save();
    this.engine.resume();
  }

  _render() {
    if (!this.modalRoot) return;
    const s = this.stateStore.state.settings;
    const w = this.stateStore.state.world;

    if (this.activeTab === 'PAUSE') {
      this.modalRoot.innerHTML = `
        <div class="boot-panel menu-modal">
          <div class="boot-badge">DELHI AUTO SIMULATOR • SHIFT PAUSED</div>
          <h2 class="menu-title">SIMULATOR MENU</h2>

          <div class="menu-grid-2">
            <button type="button" id="m-resume" class="sim-btn primary">Resume Driving</button>
            <button type="button" id="m-settings" class="sim-btn secondary">Graphics, Audio & Controls</button>
            <button type="button" id="m-face" class="sim-btn secondary">4-Angle Driver Face Mapper</button>
            <button type="button" id="m-fullscreen" class="sim-btn secondary">Fullscreen 16:9</button>
          </div>

          <div class="menu-section-title">Camera Selection</div>
          <div class="menu-pills">
            ${CONFIG.CAMERA.modes
              .map(
                (m) => `
              <button type="button" class="sim-btn secondary ${s.cameraMode === m ? 'active-pill' : ''}" data-cam="${m}">
                ${m.replace('_', ' ')}
              </button>
            `
              )
              .join('')}
          </div>

          <div class="menu-section-title">Delhi Time & Weather</div>
          <div class="menu-pills">
            <button type="button" class="sim-btn secondary" data-time="9.5">Morning 09:30</button>
            <button type="button" class="sim-btn secondary" data-time="17.6">Golden Hour</button>
            <button type="button" class="sim-btn secondary" data-time="21.5">Delhi Night</button>
            <button type="button" class="sim-btn secondary ${w.weather === 'CLEAR' ? 'active-pill' : ''}" data-weather="CLEAR">Clear</button>
            <button type="button" class="sim-btn secondary ${w.weather === 'HAZE' ? 'active-pill' : ''}" data-weather="HAZE">Delhi Haze</button>
            <button type="button" class="sim-btn secondary ${w.weather === 'MONSOON_RAIN' ? 'active-pill' : ''}" data-weather="MONSOON_RAIN">Monsoon Rain</button>
          </div>
        </div>
      `;

      this.modalRoot.querySelector('#m-resume')?.addEventListener('click', () => this.close());
      this.modalRoot.querySelector('#m-settings')?.addEventListener('click', () => {
        this.activeTab = 'SETTINGS';
        this._render();
      });
      this.modalRoot.querySelector('#m-face')?.addEventListener('click', () => {
        this.close();
        this.faceStudioModal?.open();
      });
      this.modalRoot.querySelector('#m-fullscreen')?.addEventListener('click', () => {
        document.documentElement.requestFullscreen?.().catch(() => {});
      });

      this.modalRoot.querySelectorAll('[data-cam]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.engine.cameraRig.setMode(btn.getAttribute('data-cam'));
          this._render();
        });
      });

      this.modalRoot.querySelectorAll('[data-time]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.engine.environment.setTimeOfDay(Number(btn.getAttribute('data-time')), true);
        });
      });

      this.modalRoot.querySelectorAll('[data-weather]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.engine.environment.setWeather(btn.getAttribute('data-weather'), false);
          this._render();
        });
      });
      return;
    }

    // SETTINGS TAB
    this.modalRoot.innerHTML = `
      <div class="boot-panel menu-modal settings-scroll">
        <div class="boot-badge">SIMULATOR CONFIGURATION</div>
        <h2 class="menu-title">GRAPHICS, AUDIO & CONTROLS</h2>

        <div class="settings-grid">
          <label class="setting-row">
            <span>Graphics Quality Preset</span>
            <select id="set-quality" class="sim-select">
              ${Object.entries(CONFIG.GRAPHICS_PRESETS)
                .map(
                  ([k, v]) =>
                    `<option value="${k}" ${s.graphicsQuality === k ? 'selected' : ''}>${v.label}</option>`
                )
                .join('')}
            </select>
          </label>

          <label class="setting-row">
            <span>Mobile Touch Controls</span>
            <input type="checkbox" id="set-touch-vis" ${this.inputManager?.touchControlsVisible ? 'checked' : ''} />
          </label>

          <label class="setting-row">
            <span>Mobile Steering Style</span>
            <select id="set-mobile-mode" class="sim-select">
              <option value="BUTTONS" ${s.mobileControlMode === 'BUTTONS' ? 'selected' : ''}>Left / Right Buttons</option>
              <option value="WHEEL" ${s.mobileControlMode === 'WHEEL' ? 'selected' : ''}>Virtual Steering Handle</option>
            </select>
          </label>

          <label class="setting-row">
            <span>Hindi Passenger Voice</span>
            <input type="checkbox" id="set-voice" ${s.hindiVoiceEnabled ? 'checked' : ''} />
          </label>

          <label class="setting-row">
            <span>Devanagari / Hinglish Subtitles</span>
            <input type="checkbox" id="set-subs" ${s.subtitlesEnabled ? 'checked' : ''} />
          </label>

          <label class="setting-row">
            <span>Dialogue Frequency</span>
            <select id="set-dial-freq" class="sim-select">
              <option value="0.5" ${s.dialogueFrequency <= 0.6 ? 'selected' : ''}>Low (Quiet)</option>
              <option value="1.0" ${s.dialogueFrequency > 0.6 && s.dialogueFrequency < 1.3 ? 'selected' : ''}>Normal (Authentic Delhi)</option>
              <option value="1.5" ${s.dialogueFrequency >= 1.3 ? 'selected' : ''}>High (Chatty)</option>
            </select>
          </label>

          <label class="setting-row">
            <span>Master Volume (${Math.round(s.masterVolume * 100)}%)</span>
            <input type="range" id="set-vol-master" min="0" max="1" step="0.05" value="${s.masterVolume}" />
          </label>

          <label class="setting-row">
            <span>Engine Volume (${Math.round(s.engineVolume * 100)}%)</span>
            <input type="range" id="set-vol-engine" min="0" max="1" step="0.05" value="${s.engineVolume}" />
          </label>

          <label class="setting-row">
            <span>City Ambience (${Math.round(s.ambienceVolume * 100)}%)</span>
            <input type="range" id="set-vol-amb" min="0" max="1" step="0.05" value="${s.ambienceVolume}" />
          </label>

          <label class="setting-row">
            <span>Hindi Voice Volume (${Math.round(s.dialogueVolume * 100)}%)</span>
            <input type="range" id="set-vol-dial" min="0" max="1" step="0.05" value="${s.dialogueVolume}" />
          </label>
        </div>

        <div class="menu-footer">
          <button type="button" id="set-back" class="sim-btn secondary">Back</button>
          <button type="button" id="set-save-close" class="sim-btn primary">Apply & Resume</button>
        </div>
      </div>
    `;

    this.modalRoot.querySelector('#set-quality')?.addEventListener('change', (e) => {
      const next = e.target.value;
      this.stateStore.state.settings.graphicsQuality = next;
      this.eventBus.emit(EVENTS.QUALITY_CHANGED, next);
    });

    this.modalRoot.querySelector('#set-touch-vis')?.addEventListener('change', (e) => {
      this.inputManager?.setTouchControlsVisible(e.target.checked);
    });

    this.modalRoot.querySelector('#set-mobile-mode')?.addEventListener('change', (e) => {
      this.stateStore.state.settings.mobileControlMode = e.target.value;
      this.inputManager?.rebuildTouchControls();
    });

    this.modalRoot.querySelector('#set-voice')?.addEventListener('change', (e) => {
      this.stateStore.state.settings.hindiVoiceEnabled = e.target.checked;
    });

    this.modalRoot.querySelector('#set-subs')?.addEventListener('change', (e) => {
      this.stateStore.state.settings.subtitlesEnabled = e.target.checked;
    });

    this.modalRoot.querySelector('#set-dial-freq')?.addEventListener('change', (e) => {
      this.stateStore.state.settings.dialogueFrequency = Number(e.target.value);
    });

    const bindVol = (id, key) => {
      this.modalRoot.querySelector(id)?.addEventListener('input', (e) => {
        this.stateStore.state.settings[key] = Number(e.target.value);
        this.audioEngine?.syncVolumes();
      });
    };
    bindVol('#set-vol-master', 'masterVolume');
    bindVol('#set-vol-engine', 'engineVolume');
    bindVol('#set-vol-amb', 'ambienceVolume');
    bindVol('#set-vol-dial', 'dialogueVolume');

    this.modalRoot.querySelector('#set-back')?.addEventListener('click', () => {
      this.activeTab = 'PAUSE';
      this._render();
    });
    this.modalRoot.querySelector('#set-save-close')?.addEventListener('click', () => this.close());
  }
}
