/**
 * Procedural Web Audio API Engine:
 * - Musik latar bergaya Gamelan-Funk elektronik (tangga nada pentatonis Slendro + groove bass & kendang)
 * - Efek suara kartun komedi (dadu, lompat, beli aset, harga naik, subsidi, OTT, bangkrut)
 * - Suara notifikasi Bahasa Indonesia via Web Speech API (id-ID)
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private bgmInterval: number | null = null;
  private step = 0;
  public musicEnabled = true;
  public sfxEnabled = true;
  public voiceEnabled = true;
  private lastVoiceTime = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlockAndStartMusic() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.musicEnabled && !this.bgmInterval) {
      this.startGamelanFunkLoop();
    }
  }

  public setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    if (enabled) {
      this.unlockAndStartMusic();
    } else {
      this.stopMusic();
    }
  }

  public setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled;
  }

  public setVoiceEnabled(enabled: boolean) {
    this.voiceEnabled = enabled;
    if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public stopMusic() {
    if (this.bgmInterval !== null) {
      window.clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
  }

  private startGamelanFunkLoop() {
    this.stopMusic();
    // Skala Slendro ceria (C4, D4, E4, G4, A4, C5, D5, E5)
    const slendro = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
    const melodyPattern = [0, 2, 4, 5, 4, 3, 2, 1, 0, 3, 5, 7, 5, 4, 2, 0];
    const bassPattern = [130.81, 0, 130.81, 146.83, 164.81, 0, 196.0, 0, 130.81, 0, 110.0, 0, 146.83, 0, 196.0, 164.81];

    this.bgmInterval = window.setInterval(() => {
      if (!this.musicEnabled) return;
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;

      const now = ctx.currentTime;
      const idx = this.step % 16;

      // 1. Saron / Bonang metalik ringan (triangle + sine harmonic)
      if (idx % 2 === 0 || idx === 7 || idx === 15) {
        const freq = slendro[melodyPattern[idx]];
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(freq * 2.75, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.045, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.34);

        const overGain = ctx.createGain();
        overGain.gain.setValueAtTime(0.012, now);
        overGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.14);

        osc.connect(gain);
        overtone.connect(overGain);
        overGain.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        overtone.start(now);
        osc.stop(now + 0.36);
        overtone.stop(now + 0.16);
      }

      // 2. Funky synth bass
      const bassFreq = bassPattern[idx];
      if (bassFreq > 0) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bassFreq, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(520, now);
        filter.frequency.exponentialRampToValueAtTime(180, now + 0.16);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.2);
      }

      // 3. Kendang / Gong ringan di hitungan ke-0 & ke-8
      if (idx === 0 || idx === 8) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx === 0 ? 115 : 155, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.18);
      }

      this.step += 1;
    }, 235);
  }

  public playSfx(type: 'dice' | 'hop' | 'buy' | 'hike' | 'subsidy' | 'ott' | 'bankrupt' | 'click' | 'win') {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const tone = (
      freq: number,
      endFreq: number,
      dur: number,
      wave: OscillatorType = 'triangle',
      vol = 0.12,
      delay = 0
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + delay);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + delay + dur);
      }
      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.linearRampToValueAtTime(vol, now + delay + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };

    switch (type) {
      case 'click':
        tone(540, 720, 0.06, 'sine', 0.08);
        break;
      case 'dice':
        for (let i = 0; i < 6; i++) {
          tone(280 + Math.random() * 240, 180, 0.055, 'square', 0.06, i * 0.065);
        }
        break;
      case 'hop':
        tone(320, 560, 0.09, 'sine', 0.09);
        break;
      case 'buy':
        tone(523.25, 523.25, 0.11, 'triangle', 0.12, 0);
        tone(659.25, 659.25, 0.12, 'triangle', 0.12, 0.09);
        tone(783.99, 1046.5, 0.22, 'triangle', 0.14, 0.18);
        break;
      case 'hike':
        // Efek komedi panik naik
        tone(340, 620, 0.18, 'sawtooth', 0.09, 0);
        tone(420, 780, 0.22, 'sawtooth', 0.09, 0.18);
        break;
      case 'subsidy':
        tone(440, 440, 0.1, 'sine', 0.11, 0);
        tone(554.37, 554.37, 0.1, 'sine', 0.11, 0.09);
        tone(659.25, 880, 0.26, 'triangle', 0.14, 0.18);
        break;
      case 'ott':
        // Peluit polisi + sirine komedi
        tone(950, 1380, 0.18, 'square', 0.09, 0);
        tone(1380, 900, 0.18, 'square', 0.09, 0.19);
        tone(950, 1400, 0.2, 'square', 0.09, 0.38);
        break;
      case 'bankrupt':
        // Sad trombone wah-wah-waaah
        tone(311, 293, 0.24, 'sawtooth', 0.1, 0);
        tone(293, 277, 0.24, 'sawtooth', 0.1, 0.25);
        tone(277, 240, 0.48, 'sawtooth', 0.11, 0.5);
        break;
      case 'win':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          tone(f, f * 1.01, 0.22, 'triangle', 0.13, idx * 0.12);
        });
        break;
    }
  }

  public speakIndonesia(text?: string) {
    if (!text || !this.voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    const now = Date.now();
    if (now - this.lastVoiceTime < 1800) return;
    this.lastVoiceTime = now;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'id-ID';
      utter.rate = 1.08;
      utter.pitch = 1.05;
      utter.volume = 0.9;
      const voices = window.speechSynthesis.getVoices();
      const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith('id'));
      if (idVoice) utter.voice = idVoice;
      window.speechSynthesis.speak(utter);
    } catch {
      // Abaikan secara aman jika WebView membatasi TTS
    }
  }
}

export const soundEngine = new SoundEngine();
