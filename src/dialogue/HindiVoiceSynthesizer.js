import { ASSET_MANIFEST } from '../core/AssetManifest.js';

/**
 * Dual-Tier Hindi & Hinglish Emotional Voice Synthesizer.
 *
 * Tier 1 (Studio Offline Neural Voice Pack — Zero Browser Dependency):
 *   Attempts to play pre-generated Piper TTS clips from:
 *   `public/assets/audio/hindi_piper/{voicePack}/{lineId}.mp3`
 *   (compatible with Rhasspy Piper voices: `hi_IN-rohan-medium`, `hi_IN-pratham-medium`,
 *    `hi_IN-priyamvada-medium`).
 *
 * Tier 2 (Live Browser Web Speech API — `hi-IN` Indian Hindi Voice):
 *   Automatically discovers installed Indian Hindi voices (separating Male & Female
 *   Indian voices where available) and modulates speaking rate, pitch, and volume
 *   according to the line's emotional delivery (`angry`, `panicked`, `sarcastic`,
 *   `frustrated`, `calm`, `normal`).
 *
 * Tier 3 (Silent / Headless Fallback):
 *   If speech synthesis is blocked or muted, resolves after a realistic reading duration
 *   so subtitles display smoothly and the dialogue queue never stalls.
 */
export class HindiVoiceSynthesizer {
  constructor(stateStore) {
    this.stateStore = stateStore;
    this.supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
    this.voices = [];
    this.maleHindiVoices = [];
    this.femaleHindiVoices = [];
    this.fallbackIndianVoices = [];

    this._activeAudio = null;
    this._activeTimer = null;
    this._audioProbeCache = new Map();
    this.isSpeaking = false;

    if (this.supported) {
      this._refreshVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', () => this._refreshVoices());
    }
  }

  _refreshVoices() {
    if (!this.supported) return;
    const all = window.speechSynthesis.getVoices() || [];
    this.voices = all;

    const hindi = all.filter((v) => /^hi(-|_|$)/i.test(v.lang) || /hindi/i.test(v.name));
    const indianEng = all.filter((v) => /^en-IN/i.test(v.lang) || /india/i.test(v.name));

    const femaleRegex = /female|priya|kalpana|swara|heera|lekha|aditi|neerja|meera|kavya|woman|google हिन्दी/i;
    const maleRegex = /male|hemant|madhur|ravi|prabhat|rohan|pratham|man/i;

    this.femaleHindiVoices = hindi.filter((v) => femaleRegex.test(v.name));
    this.maleHindiVoices = hindi.filter((v) => maleRegex.test(v.name) && !femaleRegex.test(v.name));

    // If the OS provides Hindi voices without gendered names, distribute them across pools
    if (this.femaleHindiVoices.length === 0 && hindi.length > 0) {
      this.femaleHindiVoices = [hindi[0]];
    }
    if (this.maleHindiVoices.length === 0 && hindi.length > 0) {
      this.maleHindiVoices = [hindi[hindi.length > 1 ? 1 : 0]];
    }
    this.fallbackIndianVoices = [...hindi, ...indianEng];
  }

  _selectVoice(gender = 'male', voiceSeed = 0) {
    if (this.voices.length === 0) this._refreshVoices();
    const pool = gender === 'female' ? this.femaleHindiVoices : this.maleHindiVoices;
    if (pool.length > 0) {
      return pool[Math.abs(voiceSeed) % pool.length];
    }
    if (this.fallbackIndianVoices.length > 0) {
      return this.fallbackIndianVoices[Math.abs(voiceSeed) % this.fallbackIndianVoices.length];
    }
    return null;
  }

  /**
   * Computes natural Indian prosody (pitch, speaking rate, loudness) from emotion & gender.
   */
  _getEmotionProsody(emotion, gender, ageGroup = 'adult', voiceSeed = 0) {
    // Individual speaker variance so two passengers never sound identical
    const pitchJitter = ((voiceSeed % 7) - 3) * 0.035;
    let pitch = gender === 'female' ? 1.18 : 0.92;
    if (ageGroup === 'elderly') pitch -= 0.12;
    else if (ageGroup === 'child') pitch += 0.24;

    let rate = ageGroup === 'elderly' ? 0.92 : 1.03;

    switch (emotion) {
      case 'angry':
        rate *= 1.12;
        pitch += 0.08;
        break;
      case 'panicked':
        rate *= 1.20;
        pitch += 0.16;
        break;
      case 'sarcastic':
        rate *= 0.94;
        pitch -= 0.06;
        break;
      case 'frustrated':
        rate *= 1.08;
        pitch += 0.04;
        break;
      case 'calm':
        rate *= 0.96;
        pitch -= 0.02;
        break;
      default:
        break;
    }

    return {
      pitch: Math.min(1.85, Math.max(0.55, pitch + pitchJitter)),
      rate: Math.min(1.45, Math.max(0.75, rate))
    };
  }

  async _tryPlayPiperAudioPack(line, gender, volume) {
    const packDir = gender === 'female' ? 'female_priyamvada' : 'male_rohan';
    const url = `${ASSET_MANIFEST.audio.hindiVoicePackBase}${packDir}/${line.id}.mp3`;

    if (this._audioProbeCache.get(url) === false) return false;

    try {
      if (!this._audioProbeCache.has(url)) {
        const head = await fetch(url, { method: 'HEAD' });
        const ct = head.headers.get('content-type') || '';
        const ok = head.ok && !ct.includes('text/html');
        this._audioProbeCache.set(url, ok);
        if (!ok) return false;
      }

      return await new Promise((resolve) => {
        const audio = new Audio(url);
        audio.volume = volume;
        this._activeAudio = audio;
        audio.onended = () => {
          this._activeAudio = null;
          resolve(true);
        };
        audio.onerror = () => {
          this._activeAudio = null;
          resolve(false);
        };
        audio.play().catch(() => {
          this._activeAudio = null;
          resolve(false);
        });
      });
    } catch {
      this._audioProbeCache.set(url, false);
      return false;
    }
  }

  /**
   * Speaks a Hindi/Hinglish dialogue line and resolves once playback completes.
   * Guarantees non-overlapping playback by stopping any prior utterance cleanly.
   */
  async speak(line, speakerMeta = {}) {
    this.stop();

    const settings = this.stateStore.state.settings;
    const effectiveVolume = Math.min(
      1,
      Math.max(0, (settings.masterVolume ?? 0.85) * (settings.dialogueVolume ?? 1.0))
    );
    const gender = speakerMeta.gender || (line.speaker === 'DRIVER' ? 'male' : 'male');
    const ageGroup = speakerMeta.ageGroup || 'adult';
    const voiceSeed = speakerMeta.seed || 0;

    // Estimated reading duration fallback (ms)
    const fallbackDurationMs = Math.max(2200, Math.min(5400, line.textHi.length * 88));

    if (!settings.hindiVoiceEnabled || effectiveVolume <= 0.01) {
      return this._waitDuration(fallbackDurationMs);
    }

    this.isSpeaking = true;

    try {
      // Tier 1: Studio offline Piper neural audio pack if present
      const playedPiper = await this._tryPlayPiperAudioPack(line, gender, effectiveVolume);
      if (playedPiper) {
        this.isSpeaking = false;
        return;
      }

      // Tier 2: Browser Web Speech API in Hindi (`hi-IN`)
      if (this.supported) {
        const voice = this._selectVoice(gender, voiceSeed);
        const hasHindiVoice = voice && /^hi/i.test(voice.lang);
        const utterText = hasHindiVoice ? line.textHi : line.textHinglish || line.textHi;
        const prosody = this._getEmotionProsody(line.emotion, gender, ageGroup, voiceSeed);

        await new Promise((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            if (this._activeTimer) {
              clearTimeout(this._activeTimer);
              this._activeTimer = null;
            }
            resolve();
          };

          const utter = new SpeechSynthesisUtterance(utterText);
          utter.lang = hasHindiVoice ? voice.lang : 'hi-IN';
          if (voice) utter.voice = voice;
          utter.pitch = prosody.pitch;
          utter.rate = prosody.rate;
          utter.volume = effectiveVolume;
          utter.onend = finish;
          utter.onerror = finish;

          // Safety watchdog in case a mobile WebView drops `onend`
          this._activeTimer = setTimeout(finish, fallbackDurationMs + 2200);

          try {
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utter);
          } catch {
            finish();
          }
        });
      } else {
        await this._waitDuration(fallbackDurationMs);
      }
    } finally {
      this.isSpeaking = false;
    }
  }

  _waitDuration(ms) {
    return new Promise((resolve) => {
      this.isSpeaking = true;
      this._activeTimer = setTimeout(() => {
        this._activeTimer = null;
        this.isSpeaking = false;
        resolve();
      }, ms);
    });
  }

  stop() {
    if (this._activeAudio) {
      this._activeAudio.pause();
      this._activeAudio.currentTime = 0;
      this._activeAudio = null;
    }
    if (this._activeTimer) {
      clearTimeout(this._activeTimer);
      this._activeTimer = null;
    }
    if (this.supported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser cancel errors when idle
      }
    }
    this.isSpeaking = false;
  }

  dispose() {
    this.stop();
  }
}
