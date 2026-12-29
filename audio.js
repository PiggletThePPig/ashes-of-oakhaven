// audio.js - chiptune sound: two pulse channels, one triangle, one noise, as on an 8-bit console
//
// SONGS: one letter-note per step ("-" holds, "." rests), bars divided by "|". Chords drive the bass and the
// quick broken chords behind the tune. All tunes and effects were written for this game.
const SONGS = {
    Plains: { bpm: 132, chords: 'C G Am F C G F G C G Am Em F C F G', bass: 'bounce', drums: 'light', lead: `
        G5 - E5 C5 D5 - E5 - | D5 - B4 G4 A4 - B4 - | C5 - E5 A5 G5 - E5 - | F5 - E5 D5 C5 - A4 - |
        G4 - C5 E5 G5 - E5 - | F5 E5 D5 - B4 - G4 - | A4 C5 F5 - E5 - D5 - | D5 - - - G4 A4 B4 D5 |
        E5 - G5 - C6 - G5 E5 | D5 - G5 - B5 - G5 - | C6 - B5 A5 E5 - A5 - | G5 - E5 - B4 - E5 - |
        F5 - A5 - C6 - A5 F5 | E5 - G5 - C5 - - - | F5 E5 D5 C5 A4 - B4 C5 | D5 - - . G4 . . .` },
    Forest: { bpm: 100, chords: 'Am Am F E Am C Dm E F G Am Am F Dm E E', bass: 'long', drums: 'soft', lead: `
        A4 - - C5 E5 - D5 C5 | B4 - - A4 E4 - - - | F4 - A4 - C5 - B4 A4 | G#4 - - - E4 - - - |
        A4 - - E5 G5 - F5 E5 | E5 - - D5 C5 - - - | D5 - C5 - A4 - F4 - | E4 - G#4 - B4 - - - |
        C5 - - A4 F5 - E5 D5 | D5 - - B4 G4 - - - | E5 - C5 - A4 - B4 C5 | A4 - - - . . . . |
        F5 - - E5 C5 - A4 - | D5 - - C5 A4 - F4 - | B4 - C5 B4 G#4 - B4 - | E4 - - - . . . .` },
    Desert: { bpm: 116, chords: 'E E F E Am G F E E F E Dm Am F E E', bass: 'bounce', drums: 'sand', lead: `
        E5 - F5 E5 G#5 - F5 E5 | F5 E5 D5 C5 B4 - - - | C5 - D5 C5 F5 - D5 C5 | B4 - - - E4 - - - |
        A5 - G#5 A5 B5 A5 G#5 F5 | G5 - F5 D5 B4 - - - | A5 G5 F5 E5 F5 - C5 - | E5 - - - . . . . |
        B4 - E5 - G#5 - B5 - | C6 - B5 A5 G#5 - F5 - | G#5 A5 G#5 F5 E5 - - - | F5 - E5 D5 A4 - - - |
        E5 - C5 - A4 - C5 E5 | F5 - E5 D5 C5 - A4 - | G#4 - B4 - D5 - F5 - | E5 - - - . . . .` },
    Hills: { bpm: 120, chords: 'Dm C G Dm F C Dm A Bb F C Dm Bb C A Dm', bass: 'march', drums: 'march', lead: `
        D5 - D5 A5 A5 - G5 F5 | E5 - C5 - G4 - - - | B4 - D5 G5 G5 - F5 E5 | D5 - - - A4 - - - |
        F5 - F5 C6 C6 - A5 F5 | G5 - E5 - C5 - - - | D5 E5 F5 G5 A5 - F5 - | E5 - C#5 - A4 - - - |
        Bb5 - A5 G5 F5 - D5 - | A5 - F5 - C5 - - - | G5 - E5 C5 E5 - G5 - | F5 - - - D5 - - - |
        D5 - F5 - Bb5 - A5 G5 | E5 - G5 - C6 - Bb5 A5 | A5 - G5 E5 C#5 - E5 - | D5 - - - . . . .` },
    Mountains: { bpm: 88, chords: 'Bm G D F# Bm G Em F# G A Bm Bm Em G F# F#', bass: 'long', drums: 'soft', lead: `
        F#5 - - - D5 - B4 - | G5 - - F#5 D5 - - - | A5 - - - F#5 - E5 D5 | C#5 - - - - - . . |
        B5 - - A5 F#5 - - - | G5 - F#5 E5 D5 - - - | E5 - G5 - B5 - G5 E5 | F#5 - - - - - . . |
        D5 - - B4 G5 - - F#5 | E5 - - C#5 A5 - - - | F#5 - D5 - B4 - D5 F#5 | B4 - - - - - . . |
        G5 - F#5 - E5 - B4 - | D5 - - - B4 - G4 - | A#4 - C#5 - E5 - F#5 - | F#4 - - - . . . .` },
    town: { bpm: 126, steps: 6, chords: 'F Bb C F Dm Bb C F Bb F C Dm Bb F C F', bass: 'waltz', drums: 'waltz', lead: `
        C5 - F5 - A5 - | Bb5 - A5 - G5 - | E5 - G5 - C5 - | F5 - - - . . | D5 - F5 - A5 - | G5 - F5 - D5 - | E5 - F5 - G5 - | F5 - - - . . |
        D5 - Bb5 - A5 G5 | A5 - F5 - C5 - | G5 - E5 - G5 - | F5 - D5 - . . | Bb4 - D5 - G5 F5 | C5 - F5 - A5 - | G5 - Bb5 - E5 - | F5 - - - . .` },
    battle: { bpm: 164, chords: 'Em Em C D Em Em C B Am Em D G C Am B B', bass: 'drive', drums: 'rock', lead: `
        E5 . E5 G5 . E5 B5 A5 | G5 - F#5 - E5 - D5 - | E5 . E5 G5 . C6 B5 G5 | A5 - F#5 - D5 - F#5 - |
        E5 . E5 G5 . E5 D6 B5 | C6 - B5 - G5 - E5 - | G5 - A5 G5 F#5 - E5 - | D#5 - F#5 - B5 - - - |
        C6 . C6 B5 . A5 E5 A5 | B5 - G5 - E5 - G5 - | A5 . A5 G5 . F#5 D5 F#5 | G5 - B5 - D6 - B5 - |
        C6 - B5 - G5 - E5 - | A5 - G5 - E5 - C5 - | B4 D#5 F#5 B5 A5 - F#5 - | D#5 - - - B4 . B4 .` },
    boss: { bpm: 152, chords: 'Cm Cm Ab G Cm Fm Db G Ab Bb Cm Cm Fm Db G G', bass: 'drive', drums: 'heavy', lead: `
        C5 . C5 . Eb5 D5 C5 . | G5 - F#5 - F5 - D5 - | Eb5 . Eb5 . C5 - Ab5 - | G5 - - - B4 - D5 - |
        C6 - - B5 C6 - G5 - | Ab5 - G5 - F5 - C5 - | Db5 - F5 - Ab5 - F5 - | G5 - F5 - D5 - B4 - |
        C6 - Ab5 - Eb5 - Ab5 - | D6 - Bb5 - F5 - Bb5 - | Eb6 - D6 C6 G5 - Eb5 - | C5 . C5 . G4 . G4 . |
        F5 - Ab5 - C6 - Ab5 - | F5 - Db5 - Ab4 - Db5 - | D5 - G5 - B5 - D6 - | G5 - F5 D5 B4 . G4 .` },
    // Played from the moment an enemy falls until its window is closed
    victory: { bpm: 144, chords: 'C F G C F C Dm G C F G Am F G C C', bass: 'march', drums: 'light', lead: `
        G4 C5 E5 G5 - E5 G5 - | A5 - - F5 A5 C6 - - | B5 - G5 B5 D6 - B5 - | C6 - - - G5 - - - |
        A5 - F5 - C5 - F5 A5 | G5 - E5 - C5 - E5 - | F5 - E5 D5 F5 - A5 - | G5 - - - . . G4 G4 |
        C5 - E5 G5 C6 - G5 - | A5 - F5 A5 C6 - A5 - | B5 - G5 B5 D6 - B5 - | C6 - B5 A5 E5 - - - |
        F5 - A5 - C6 - A5 - | B5 - G5 - D5 - G5 - | C6 - G5 - E5 - G5 - | C6 - - - . . . .` }
};
const FRESH = ['battle', 'boss', 'victory'];     // tunes that start from the top each time; all others carry on from where they stopped
const NOTE_STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function noteHz(name) {
    const m = /^([A-G])([#b]?)(\d)$/.exec(name);
    return m ? 440 * 2 ** ((NOTE_STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12 - 9) / 12) : 0;
}

class SoundManager {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.muted = false;
        this.volume = 0.8;
        this.scene = null;          // which tune belongs to what is on screen
        this.song = null;           // the tune playing now
        this.places = {};           // where each region's tune was left
        this.quietUntil = 0;        // tunes wait while a fanfare plays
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

    // ---- the four voices ----
    wave(kind) {
        if (!this._waves) this._waves = {};
        if (!this._waves[kind]) {
            const duty = { square: 0.5, pulse: 0.25, thin: 0.125 }[kind], n = 40, re = new Float32Array(n), im = new Float32Array(n);
            for (let k = 1; k < n; k++) re[k] = 2 / (k * Math.PI) * Math.sin(k * Math.PI * duty);
            this._waves[kind] = this.ctx.createPeriodicWave(re, im);
        }
        return this._waves[kind];
    }
    noiseBuffer() {
        if (!this._noise) {
            // One-bit noise from a shift register, like the console chips
            const rate = this.ctx.sampleRate, b = this.ctx.createBuffer(1, rate, rate), d = b.getChannelData(0);
            let r = 1;
            for (let i = 0; i < d.length; i++) { if (i % 3 === 0) r = (r >> 1) | (((r ^ (r >> 1)) & 1) << 14); d[i] = r & 1 ? 0.6 : -0.6; }
            this._noise = b;
        }
        return this._noise;
    }
    // One voice: pitch slides in steps from f0 to f1, loudness falls in 8 steps
    voice(kind, t, f0, f1, dur, vol, out = this.outputNode, hold = 0) {
        const c = this.ctx, g = c.createGain(), noise = kind === 'noise';
        const src = noise ? c.createBufferSource() : c.createOscillator(), pitch = noise ? src.playbackRate : src.frequency;
        if (noise) { src.buffer = this.noiseBuffer(); src.loop = true; } else if (kind === 'triangle') src.type = 'triangle'; else src.setPeriodicWave(this.wave(kind));
        const n = f1 && f1 !== f0 ? Math.max(2, Math.min(40, Math.round(dur * 60))) : 1;
        for (let i = 0; i < n; i++) pitch.setValueAtTime(f0 * ((f1 || f0) / f0) ** (n > 1 ? i / (n - 1) : 0), t + dur * i / n);
        for (let i = 0; i < 8; i++) g.gain.setValueAtTime(vol * (1 - Math.max(0, i / 8 - hold) / (1 - hold || 1)), t + dur * i / 8);
        g.gain.setValueAtTime(0, t + dur);
        src.connect(g); g.connect(out);
        src.start(t); src.stop(t + dur + 0.02);
    }
    // A short effect: list of [voice, start, from Hz, to Hz, length, loudness]
    fx(parts) {
        if (this.muted || this.volume <= 0) return;
        this.init();
        if (!this.ctx) return;
        try { const now = this.ctx.currentTime + 0.005; for (const [kind, at, f0, f1, dur, vol] of parts) this.voice(kind, now + at, f0, f1, dur, vol * (vol < 0.15 ? 1.7 : 1.15)); } catch (e) { /* sound is optional */ }
    }
    // A run of notes; the music waits for it when it is a fanfare
    run(notes, gap, dur, vol, kind = 'pulse', quiet = 0) {
        if (quiet && this.ctx) this.pauseMusic(quiet);
        this.fx(notes.map((n, i) => [kind, i * gap, noteHz(n), 0, dur, n ? vol : 0]).filter(p => p[2]));
    }

    // ---- music ----
    setScene(name) {
        this.scene = name;
        if (this.ctx && !this._timer) this._timer = setInterval(() => this.tickMusic(), 90);
    }
    pauseMusic(seconds) { this.stopSong(); this.quietUntil = this.ctx.currentTime + seconds; }
    stopSong() {
        if (!this.song) return;
        const s = this.song, bus = s.bus, t = this.ctx.currentTime;
        // Notes already sent ahead but not heard yet are played again next time
        if (!FRESH.includes(s.name)) this.places[s.name] = Math.max(0, s.step - Math.max(0, Math.ceil((s.at - t) / s.len)));
        bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t); bus.gain.linearRampToValueAtTime(0, t + 0.12);
        setTimeout(() => bus.disconnect(), 400);
        this.song = null;
    }
    tickMusic() {
        if (!this.ctx) return;
        const hidden = typeof document !== 'undefined' && document.hidden, silent = this.muted || this.volume <= 0 || hidden || this.ctx.state !== 'running';
        const want = silent || this.ctx.currentTime < this.quietUntil ? null : this.scene;
        if (this.song && this.song.name !== want) this.stopSong();
        if (!this.song && want && SONGS[want]) this.startSong(want);
        if (this.song) this.playAhead(0.35);
    }
    startSong(name) {
        const def = SONGS[name];
        if (!def.ready) {
            def.ready = true; def.notes = def.lead.split('|').flatMap(b => b.trim().split(/\s+/)); def.bars = def.chords.split(' ');
            def.tones = def.bars.map(ch => { const m = /^([A-G][#b]?)(m?)$/.exec(ch), r = noteHz(m[1] + '3'); return [r, r * 2 ** ((m[2] ? 3 : 4) / 12), r * 2 ** (7 / 12)]; });
        }
        const bus = this.ctx.createGain(), step = FRESH.includes(name) ? 0 : this.places[name] || 0, t = this.ctx.currentTime; bus.connect(this.outputNode);
        if (step) { bus.gain.setValueAtTime(0.06, t); bus.gain.linearRampToValueAtTime(0.42, t + 0.5); } else bus.gain.value = 0.42;
        this.song = { name, def, bus, step, at: this.ctx.currentTime + 0.08, steps: def.steps || 8, len: 30 / def.bpm };
    }
    playAhead(ahead) {
        const s = this.song, end = this.ctx.currentTime + ahead;
        if (s.at < this.ctx.currentTime - 0.5) s.at = this.ctx.currentTime + 0.05;     // after a stall, carry on rather than catch up
        while (s.at < end) { this.playStepOf(s, s.at); s.step++; s.at += s.len; }
    }
    playStepOf(s, t) {
        const { def, bus, len, steps } = s, total = def.notes.length, i = s.step % total, second = Math.floor(s.step / total) % 2, bar = Math.floor(i / steps), k = i % steps, [r, third, fifth] = def.tones[bar % def.tones.length];
        // Tune, with a quiet echo; the second time round it uses the thinner voice
        const n = def.notes[i];
        if (n !== '-' && n !== '.') {
            let hold = 1; while (def.notes[(i + hold) % total] === '-' && i + hold < total) hold++;
            const dur = Math.min(hold * len * 0.94, 1.4);
            this.voice(second ? 'thin' : 'pulse', t, noteHz(n), 0, dur, 0.13, bus, 0.35);
            this.voice('thin', t + len * 1.5, noteHz(n), 0, dur * 0.7, 0.035, bus);
        }
        // Broken chords, two notes per step
        const tones = [r * 2, third * 2, fifth * 2, third * 2];
        for (const h of [0, 1]) this.voice('square', t + h * len / 2, tones[(k * 2 + h) % 4], 0, len * 0.42, def.bass === 'drive' ? 0.03 : 0.034, bus);
        // Bass
        const low = (f, d) => this.voice('triangle', t, f / 2, 0, len * d, 0.3, bus, 0.6);
        const B = def.bass;
        if (B === 'drive') low(k === 7 ? fifth : k % 4 === 3 ? r * 2 : r, 0.85);
        else if (B === 'long') { if (k === 0) low(r, 3.6); else if (k === 4) low(fifth, 3.4); }
        else if (B === 'waltz') { if (k === 0) low(r, 1.9); else if (k === 4) low(fifth, 1.5); }
        else if (B === 'march') { if (k % 2 === 0) low(k === 4 ? fifth : r, 1.2); }
        else if (k === 0 || k === 3) low(r, 1.6); else if (k === 4 || k === 6) low(fifth, 1.4);
        // Drums: K = low thump, S = snare, h = tick
        const D = { light: 'K.h.S.h.', soft: 'K...h...', sand: 'K.hhS.hS', march: 'K.SSK.S.', waltz: 'K.h.h.', rock: 'KhShKKSh', heavy: 'KKShKKSS' }[def.drums][k];
        if (D === 'K') this.voice('triangle', t, 170, 45, 0.11, 0.42, bus);
        if (D === 'S') this.voice('noise', t, 0.9, 0.6, 0.11, 0.09, bus);
        if (D === 'h') this.voice('noise', t, 2.4, 0, 0.035, 0.045, bus);
    }

    // ---- effects ----
    playTone(freq, type = 'square', duration = 0.1, gainVal = 0.1) {
        this.fx([[type === 'triangle' ? 'triangle' : type === 'sine' ? 'triangle' : type === 'square' ? 'square' : 'pulse', 0, freq, 0, duration, gainVal]]);
    }
    playStep() {
        this._foot = !this._foot;
        this.fx([['noise', 0, this._foot ? 0.32 : 0.26, 0.18, 0.045, 0.05]]);
    }
    playClick() { this.fx([['square', 0, 660, 0, 0.03, 0.05], ['square', 0.03, 990, 0, 0.045, 0.05]]); }
    playBossRoar() { this.playDragonRoar(); }
    // style: how the weapon is used (swing, thrust, punch, shoot, sling, cast)
    playAttack(style = 'swing') {
        if (style === 'cast') this.fx([['thin', 0, 500, 1500, 0.12, 0.06], ['pulse', 0.08, 1500, 700, 0.14, 0.05]]);
        else if (style === 'shoot' || style === 'sling') this.fx([['square', 0, 300, 900, 0.05, 0.06], ['noise', 0.04, 2.6, 0.9, 0.12, 0.05]]);
        else if (style === 'punch') this.fx([['noise', 0, 0.8, 0.4, 0.06, 0.05]]);
        else this.fx([['noise', 0, 0.7, 2.2, 0.09, 0.055]]);
    }
    playHit() { this.fx([['noise', 0, 0.7, 0.2, 0.12, 0.13], ['square', 0, 240, 70, 0.11, 0.1]]); }
    playCrit() { this.fx([['square', 0, 1200, 1200, 0.03, 0.1], ['noise', 0.03, 1.4, 0.15, 0.28, 0.2], ['pulse', 0.03, 520, 60, 0.26, 0.15], ['triangle', 0.03, 180, 40, 0.28, 0.4]]); }
    playParry() { this.fx([['thin', 0, 1760, 0, 0.05, 0.1], ['thin', 0.05, 2350, 0, 0.16, 0.09], ['noise', 0, 3, 0, 0.03, 0.08]]); }
    playBlock() { this.fx([['square', 0, 420, 300, 0.05, 0.09], ['thin', 0.03, 1400, 1300, 0.12, 0.07], ['noise', 0, 1.6, 0.8, 0.05, 0.08]]); }
    playHeavyStrike() { this.fx([['noise', 0, 1, 0.12, 0.32, 0.18], ['square', 0, 300, 45, 0.3, 0.14], ['triangle', 0, 140, 38, 0.32, 0.4]]); }
    playDodge() { this.fx([['thin', 0, 420, 1100, 0.1, 0.07], ['noise', 0, 1.2, 2.6, 0.1, 0.03]]); }
    playHurt() { this.fx([['noise', 0, 0.45, 0.12, 0.14, 0.14], ['square', 0, 170, 60, 0.14, 0.12]]); }
    playBleed() { this.fx([['noise', 0, 0.5, 1.3, 0.06, 0.07], ['pulse', 0.03, 260, 130, 0.09, 0.06]]); }
    playStun() { this.fx([0, 1, 2].map(i => ['thin', 0.05 + i * 0.07, 1300 - i * 180, 900 - i * 180, 0.07, 0.07])); }
    playZap() { this.fx([['square', 0, 1900, 200, 0.06, 0.09], ['noise', 0, 3, 0.6, 0.14, 0.12], ['square', 0.06, 1500, 120, 0.09, 0.08]]); }
    playShield() { this.fx([['thin', 0, 900, 1500, 0.08, 0.08], ['triangle', 0, 500, 700, 0.12, 0.2]]); }
    playShatter() { this.fx([['noise', 0, 3, 1.2, 0.2, 0.14], ['thin', 0, 2200, 700, 0.12, 0.09], ['thin', 0.08, 1700, 400, 0.16, 0.08]]); }
    playDefeat() { this.fx([['pulse', 0, 700, 90, 0.3, 0.1], ['noise', 0.12, 0.9, 0.15, 0.3, 0.12]]); }
    playPotion() { this.fx([0, 1, 2, 3, 4].map(i => ['pulse', i * 0.055, 330 * 1.26 ** i, 400 * 1.26 ** i, 0.06, 0.07])); }
    playBuy() { this.run(['B5', 'E6'], 0.07, 0.2, 0.09, 'square'); }
    playQuestFanfare() { this.run(['G4', 'C5', 'E5', 'G5', 'E5', 'G5', 'C6'], 0.085, 0.16, 0.1); this.run(['C4', 'E4', 'G4', 'C5', 'G4', 'C5', 'E5'], 0.085, 0.16, 0.05, 'square'); }
    playEncounter() { this.fx([0, 1, 2, 3, 4, 5].map(i => ['pulse', i * 0.05, i % 2 ? 880 : 440, i % 2 ? 620 : 300, 0.05, 0.08])); }
    playSpellAura(isActive = true) { this.run(isActive ? ['E4', 'A4', 'D5', 'A5', 'D6'] : ['E5', 'B4', 'F#4'], 0.05, 0.13, 0.08, 'thin'); }
    playDragonRoar() { this.fx([['noise', 0, 0.12, 0.45, 0.3, 0.2], ['noise', 0.3, 0.45, 0.07, 0.6, 0.22], ['pulse', 0, 70, 150, 0.3, 0.13], ['pulse', 0.3, 150, 38, 0.6, 0.15]]); }
    playVictory() {
        this.run(['C5', 'C5', 'C5', 'E5', 'G5', 'E5', 'G5', 'C6'], 0.13, 0.24, 0.13, 'pulse', 1.9);
        this.run(['E4', 'E4', 'E4', 'G4', 'C5', 'G4', 'C5', 'E5'], 0.13, 0.24, 0.07, 'square');
        this.run(['C3', 'C3', 'C3', 'C3', 'G3', 'G3', 'G3', 'C3'], 0.13, 0.2, 0.3, 'triangle');
    }
    playGameOver() {
        this.run(['D5', 'C#5', 'C5', 'B4', 'Bb4', 'A4'], 0.24, 0.32, 0.12, 'pulse', 3.4);
        this.run(['F4', 'E4', 'Eb4', 'D4', 'C#4', 'D4'], 0.24, 0.32, 0.07, 'square');
        this.run(['D3', 'D3', 'D3', 'D3', 'A3', 'D3'], 0.24, 0.3, 0.3, 'triangle');
    }
}

window.soundManager = new SoundManager();
