// audio.js - Web Audio API Synthesizer for 8-bit retro sound effects
class SoundManager {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.muted = false;
        this.volume = 0.8;
        this._loadPrefs();
    }

    _loadPrefs() {
        try {
            if (typeof localStorage === 'undefined') return;
            const raw = localStorage.getItem('ashes_of_oakhaven_audio_v1');
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (typeof parsed.muted === 'boolean') this.muted = parsed.muted;
            if (typeof parsed.volume === 'number' && !isNaN(parsed.volume)) {
                this.volume = Math.max(0, Math.min(1, parsed.volume));
            }
        } catch (e) {}
    }

    _savePrefs() {
        try {
            if (typeof localStorage === 'undefined') return;
            localStorage.setItem('ashes_of_oakhaven_audio_v1', JSON.stringify({
                muted: this.muted,
                volume: this.volume
            }));
        } catch (e) {}
    }

    init() {
        if (!this.ctx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (AudioContext) {
                this.ctx = new AudioContext();
                this.masterGain = this.ctx.createGain();
                this.masterGain.gain.value = this.muted ? 0 : this.volume;
                this.masterGain.connect(this.ctx.destination);
            }
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    get outputNode() {
        return this.masterGain || (this.ctx ? this.ctx.destination : null);
    }

    setVolume(vol) {
        const clamped = Math.max(0, Math.min(1, Number(vol)));
        if (isNaN(clamped)) return this.volume;
        this.volume = clamped;
        if (clamped > 0 && this.muted) {
            this.muted = false;
        } else if (clamped === 0) {
            this.muted = true;
        }
        if (this.masterGain) {
            this.masterGain.gain.value = this.muted ? 0 : this.volume;
        }
        this._savePrefs();
        return this.volume;
    }

    toggleMute() {
        this.muted = !this.muted;
        if (this.masterGain) {
            this.masterGain.gain.value = this.muted ? 0 : this.volume;
        }
        this._savePrefs();
        return this.muted;
    }

    // Returns `true` when sound is enabled (unmuted), `false` when muted
    toggle() {
        this.toggleMute();
        return !this.muted;
    }

    playTone(freq, type = 'square', duration = 0.1, gainVal = 0.1) {
        if (this.muted || this.volume <= 0) return;
        this.init();
        if (!this.ctx) return;

        try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();

            osc.type = type;
            osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

            gain.gain.setValueAtTime(gainVal, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);

            osc.connect(gain);
            gain.connect(this.outputNode);

            osc.start();
            osc.stop(this.ctx.currentTime + duration);
        } catch (e) {
            // Audio context failed or blocked by policy
        }
    }

    playStep() {
        this.playTone(140 + Math.random() * 40, 'triangle', 0.05, 0.03);
    }

    playClick() {
        this.playTone(520, 'triangle', 0.06, 0.05);
    }

    playBossRoar() {
        this.playDragonRoar();
    }

    playAttack() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(320, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(90, this.ctx.currentTime + 0.12);
            gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.12);
            osc.connect(gain);
            gain.connect(this.outputNode);
            osc.start();
            osc.stop(this.ctx.currentTime + 0.12);
        } catch (e) {}
    }

    playHit() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(110, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.16);
            gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.16);
            osc.connect(gain);
            gain.connect(this.outputNode);
            osc.start();
            osc.stop(this.ctx.currentTime + 0.16);
        } catch (e) {}
    }

    playCrit() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            // Explosive crunchy bass hit
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(420, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(50, this.ctx.currentTime + 0.28);
            gain.gain.setValueAtTime(0.22, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.28);
            osc.connect(gain);
            gain.connect(this.outputNode);
            osc.start();
            osc.stop(this.ctx.currentTime + 0.28);
        } catch (e) {}
    }

    playParry() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            // Sharp metallic deflect clash
            const osc1 = this.ctx.createOscillator();
            const osc2 = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc1.type = 'triangle';
            osc2.type = 'square';
            osc1.frequency.setValueAtTime(880, this.ctx.currentTime);
            osc2.frequency.setValueAtTime(1320, this.ctx.currentTime);
            gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.22);
            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(this.outputNode);
            osc1.start();
            osc2.start();
            osc1.stop(this.ctx.currentTime + 0.22);
            osc2.stop(this.ctx.currentTime + 0.22);
        } catch (e) {}
    }

    playHeavyStrike() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            // Heavy weapon cleave + boom
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(280, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(45, this.ctx.currentTime + 0.32);
            gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.32);
            osc.connect(gain);
            gain.connect(this.outputNode);
            osc.start();
            osc.stop(this.ctx.currentTime + 0.32);
        } catch (e) {}
    }

    playDodge() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(400, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(800, this.ctx.currentTime + 0.15);
            gain.gain.setValueAtTime(0.06, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);
            osc.connect(gain);
            gain.connect(this.outputNode);
            osc.start();
            osc.stop(this.ctx.currentTime + 0.15);
        } catch (e) {}
    }

    playPotion() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            [320, 480, 640].forEach((freq, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + idx * 0.08);
                gain.gain.setValueAtTime(0.07, now + idx * 0.08);
                gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.1);
                osc.connect(gain);
                gain.connect(this.outputNode);
                osc.start(now + idx * 0.08);
                osc.stop(now + idx * 0.08 + 0.1);
            });
        } catch (e) {}
    }

    playBuy() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, now + idx * 0.06);
                gain.gain.setValueAtTime(0.08, now + idx * 0.06);
                gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.12);
                osc.connect(gain);
                gain.connect(this.outputNode);
                osc.start(now + idx * 0.06);
                osc.stop(now + idx * 0.06 + 0.12);
            });
        } catch (e) {}
    }

    playQuestFanfare() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            [440, 554.37, 659.25, 880].forEach((freq, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(freq, now + idx * 0.12);
                gain.gain.setValueAtTime(0.09, now + idx * 0.12);
                gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.2);
                osc.connect(gain);
                gain.connect(this.outputNode);
                osc.start(now + idx * 0.12);
                osc.stop(now + idx * 0.12 + 0.2);
            });
        } catch (e) {}
    }

    playEncounter() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            [220, 261.63, 329.63, 440].forEach((freq, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(freq, now + idx * 0.07);
                gain.gain.setValueAtTime(0.07, now + idx * 0.07);
                gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.12);
                osc.connect(gain);
                gain.connect(this.outputNode);
                osc.start(now + idx * 0.07);
                osc.stop(now + idx * 0.07 + 0.12);
            });
        } catch (e) {}
    }

    playSpellAura(isActive = true) {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            const freqs = isActive ? [329.63, 440, 587.33, 880] : [659.25, 493.88, 369.99];
            freqs.forEach((freq, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + idx * 0.06);
                gain.gain.setValueAtTime(0.08, now + idx * 0.06);
                gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.16);
                osc.connect(gain);
                gain.connect(this.outputNode);
                osc.start(now + idx * 0.06);
                osc.stop(now + idx * 0.06 + 0.16);
            });
        } catch (e) {}
    }

    playDragonRoar() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(140, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(45, this.ctx.currentTime + 0.8);
            gain.gain.setValueAtTime(0.18, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.8);
            osc.connect(gain);
            gain.connect(this.outputNode);
            osc.start();
            osc.stop(this.ctx.currentTime + 0.8);
        } catch (e) {}
    }

    playVictory() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
            const times = [0, 0.15, 0.3, 0.45, 0.7, 0.85];
            const now = this.ctx.currentTime;
            notes.forEach((freq, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, now + times[idx]);
                gain.gain.setValueAtTime(0.12, now + times[idx]);
                gain.gain.exponentialRampToValueAtTime(0.001, now + times[idx] + 0.35);
                osc.connect(gain);
                gain.connect(this.outputNode);
                osc.start(now + times[idx]);
                osc.stop(now + times[idx] + 0.35);
            });
        } catch (e) {}
    }

    playGameOver() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const notes = [293.66, 277.18, 261.63, 246.94];
            const now = this.ctx.currentTime;
            notes.forEach((freq, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(freq, now + idx * 0.25);
                gain.gain.setValueAtTime(0.12, now + idx * 0.25);
                gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.25 + 0.35);
                osc.connect(gain);
                gain.connect(this.outputNode);
                osc.start(now + idx * 0.25);
                osc.stop(now + idx * 0.25 + 0.35);
            });
        } catch (e) {}
    }
}

window.soundManager = new SoundManager();
