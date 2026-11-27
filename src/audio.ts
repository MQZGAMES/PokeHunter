// Chiptune synth: original songs sequenced with WebAudio, plus procedural SFX.

const NOTE: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
function freq(n: string): number {
  const m = /^([A-G]#?)(\d)$/.exec(n);
  if (!m) return 0;
  const semi = NOTE[m[1]] + (parseInt(m[2]) + 1) * 12;
  return 440 * 2 ** ((semi - 69) / 12);
}

interface Ev {
  step: number;
  len: number;
  f: number;
}
function parse(seq: string): { evs: Ev[]; steps: number } {
  const evs: Ev[] = [];
  let step = 0;
  for (const tok of seq.replace(/\|/g, ' ').split(/\s+/).filter(Boolean)) {
    const [n, l] = tok.split(':');
    const len = l ? parseInt(l) : 1;
    if (n !== '-') evs.push({ step, len, f: freq(n) });
    step += len;
  }
  return { evs, steps: step };
}
function bass(chords: string[], pattern: 'walk' | 'pulse' | 'slow'): string {
  const out: string[] = [];
  const up = (n: string, k: number) => {
    const m = /^([A-G]#?)(\d)$/.exec(n)!;
    const names = Object.keys(NOTE);
    const semi = NOTE[m[1]] + parseInt(m[2]) * 12 + k;
    return names[((semi % 12) + 12) % 12] + Math.floor(semi / 12);
  };
  for (const c of chords) {
    if (pattern === 'walk') out.push(`${c}:2`, `${up(c, 7)}:2`, `${up(c, 12)}:2`, `${up(c, 7)}:2`);
    else if (pattern === 'pulse') out.push(c, up(c, 12), c, up(c, 12), c, up(c, 12), up(c, 7), up(c, 12));
    else out.push(`${c}:4`, `${up(c, 7)}:4`);
  }
  return out.join(' ');
}

interface Song {
  bpm: number;
  lead: string;
  bass: string;
  drums?: string; // k s h - per step
  leadWave?: OscillatorType;
  loop?: boolean;
  harmony?: string;
}

const SONGS: Record<string, Song> = {
  title: {
    bpm: 100,
    lead: 'G5:2 C6:2 E6:4 | D6:2 B5:2 G5:4 | A5:2 C6:2 F6:4 | E6:2 D6:2 C6:4 | G5:2 C6:2 E6:4 | G6:2 F6:2 E6:4 | F6:2 E6:2 D6:2 B5:2 | C6:8',
    bass: bass(['C3', 'G2', 'F2', 'C3', 'C3', 'E3', 'F2', 'C3'], 'slow'),
    drums: 'k - h - s - h - k - h - s - h h',
  },
  town: {
    bpm: 112,
    lead: 'E5 G5 C6 G5 A5:2 G5:2 | F5 A5 C6 A5 G5:4 | E5 G5 C6 E6 D6:2 C6:2 | A5 B5 C6 D6 C6:4 | F5:2 A5:2 G5:2 E5:2 | D5 E5 F5 G5 E5:4 | F5:2 A5:2 G5:2 C6:2 | B5 A5 B5 D6 C6:4',
    bass: bass(['C3', 'F2', 'C3', 'G2', 'F2', 'C3', 'F2', 'G2'], 'walk'),
    drums: 'k - h - s - h -',
  },
  route: {
    bpm: 132,
    lead: 'D5 G5 B5 D6:2 B5 C6 D6 | E6:2 D6 B5 G5:4 | C6:2 B5 A5 G5:2 A5 B5 | A5:6 D5:2 | D5 G5 B5 D6:2 B5 C6 D6 | E6:2 G6 E6 D6:4 | C6 B5 A5 C6 B5 A5 G5 A5 | G5:8',
    bass: bass(['G2', 'C3', 'A2', 'D3', 'G2', 'C3', 'D3', 'G2'], 'walk'),
    drums: 'k - h k s - h -',
  },
  center: {
    bpm: 96,
    lead: 'C6:2 E6:2 G6:2 E6:2 | F6:2 D6:2 B5:4 | C6:2 E6:2 G6:2 C7:2 | B6:2 G6:2 C7:4',
    bass: bass(['C3', 'G2', 'C3', 'G2'], 'slow'),
    leadWave: 'triangle',
  },
  lab: {
    bpm: 104,
    lead: 'A5 C6 E6 C6 D6:2 B5:2 | G5 B5 D6 B5 C6:4 | A5 C6 E6 A6 G6:2 E6:2 | F6 E6 D6 B5 C6:4',
    bass: bass(['A2', 'G2', 'A2', 'F2'], 'walk'),
    leadWave: 'triangle',
    drums: 'k - - - s - - -',
  },
  gym: {
    bpm: 140,
    lead: 'E5 G5 B5 E6 D6:2 B5:2 | C6 E6 G6 E6 D6:4 | E5 G5 B5 E6 F#6:2 G6:2 | A6 G6 F#6 D6 E6:4',
    bass: bass(['E2', 'C3', 'E2', 'D3'], 'pulse'),
    drums: 'k h s h k k s h',
  },
  battle: {
    bpm: 168,
    lead: 'A5 - A5 C6 E6 - D6 C6 | B5 - G5 B5 D6 - C6 B5 | A5 - A5 C6 E6 - G6 E6 | F6:2 E6:2 D6:2 B5:2 | A5 C6 E6 A6 G6 E6 C6 E6 | F6 D6 B5 D6 E6:4 | A5 C6 E6 A6 G6 E6 C6 B5 | A5:2 E5:2 A5:4',
    bass: bass(['A2', 'G2', 'A2', 'D3', 'A2', 'E2', 'A2', 'E2'], 'pulse'),
    drums: 'k h s h k k s h',
    leadWave: 'square',
  },
  trainer: {
    bpm: 176,
    lead: 'D6 - D6 F6 A6 - G6 F6 | E6 - C6 E6 G6 - F6 E6 | D6 F6 A6 D7 C7 A6 F6 A6 | A#6:2 A6:2 G6:2 E6:2 | D6 - D6 F6 A6 - C7 A6 | A#6 G6 E6 G6 A6:4 | D6 F6 A6 D7 C7 A6 F6 E6 | D6:2 A5:2 D6:4',
    bass: bass(['D3', 'C3', 'D3', 'A#2', 'D3', 'A2', 'D3', 'A2'], 'pulse'),
    drums: 'k h s h k s s h',
    leadWave: 'sawtooth',
  },
  victory: {
    bpm: 140,
    lead: 'G5 C6 E6 G6:4 - | E6 F6 G6:2 A6:2 G6:4 | C6:2 G5:2 A5:2 E5:2 | F5:2 G5:2 C6:4',
    bass: bass(['C3', 'C3', 'A2', 'F2'], 'walk'),
    drums: 'k - h - s - h -',
  },
  evolution: {
    bpm: 132,
    lead: 'C5 E5 G5 C6 E6 G6 C7 G6 | D5 F5 A5 D6 F6 A6 D7 A6 | E5 G5 B5 E6 G6 B6 E7 B6 | F5 A5 C6 F6 A6 C7 F7 C7',
    bass: bass(['C3', 'D3', 'E3', 'F3'], 'slow'),
    leadWave: 'triangle',
  },
};

const JINGLES: Record<string, { bpm: number; lead: string; wave?: OscillatorType }> = {
  heal: { bpm: 150, lead: 'C6 E6 G6 C7:2 G6 C7:3' },
  levelup: { bpm: 180, lead: 'G5 C6 E6 G6:2 E6 G6:3' },
  caught: { bpm: 160, lead: 'C6 G5 C6 E6 G6:2 E6 C6:4' },
  badge: { bpm: 140, lead: 'C6 C6 G6:2 E6 F6 G6:2 C7:6' },
  evolved: { bpm: 150, lead: 'C6 E6 G6 C7 E7:2 C7 E7:4' },
  item: { bpm: 170, lead: 'E6 G6 C7:3' },
};

export class Audio {
  ctx: AudioContext | null = null;
  master!: GainNode;
  musicGain!: GainNode;
  sfxGain!: GainNode;
  noise!: AudioBuffer;
  volume = 0.6;
  private current: string | null = null;
  private timer: number | null = null;
  private songStart = 0;
  private nextStep = 0;
  private parsed: { lead: ReturnType<typeof parse>; bass: ReturnType<typeof parse>; drums: string[]; song: Song } | null = null;
  private pending: string | null = null;

  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.32;
      this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.55;
      this.sfxGain.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      this.current = null;
      this.music(p);
    }
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  private tone(f: number, t: number, dur: number, wave: OscillatorType, vol: number, dest: AudioNode, slide = 0) {
    if (!this.ctx || !f) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.setValueAtTime(vol * 0.8, t + Math.max(0.01, dur * 0.6));
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noiseHit(t: number, dur: number, vol: number, type: BiquadFilterType, fr: number, dest: AudioNode) {
    if (!this.ctx) return;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = fr;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  music(id: string | null) {
    if (id === this.current) return;
    if (!this.ctx || this.ctx.state !== 'running') {
      this.pending = id;
      this.current = id;
      return;
    }
    this.stopMusic();
    this.current = id;
    if (!id) return;
    const song = SONGS[id];
    if (!song) return;
    this.parsed = { lead: parse(song.lead), bass: parse(song.bass), drums: (song.drums ?? '').split(/\s+/).filter(Boolean), song };
    this.songStart = this.ctx.currentTime + 0.08;
    this.nextStep = 0;
    this.timer = window.setInterval(() => this.schedule(), 40);
    this.schedule();
  }

  private stopMusic() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.parsed = null;
    if (this.ctx && this.musicGain) {
      // quick fade of any scheduled notes by swapping the gain node
      const old = this.musicGain;
      old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
      setTimeout(() => old.disconnect(), 300);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.32;
      this.musicGain.connect(this.master);
    }
  }

  private schedule() {
    if (!this.ctx || !this.parsed) return;
    const { lead, bass, drums, song } = this.parsed;
    const stepDur = 60 / song.bpm / 2;
    const total = Math.max(lead.steps, bass.steps);
    const horizon = this.ctx.currentTime + 0.25;
    while (this.songStart + this.nextStep * stepDur < horizon) {
      const s = this.nextStep % total;
      const t = this.songStart + this.nextStep * stepDur;
      for (const e of lead.evs) if (e.step === s) this.tone(e.f, t, e.len * stepDur * 0.92, song.leadWave ?? 'square', 0.16, this.musicGain);
      for (const e of lead.evs) if (e.step === s && song.leadWave !== 'triangle') this.tone(e.f * 0.5, t, e.len * stepDur * 0.9, 'triangle', 0.06, this.musicGain);
      for (const e of bass.evs) if (e.step === s) this.tone(e.f, t, e.len * stepDur * 0.85, 'triangle', 0.34, this.musicGain);
      if (drums.length) {
        const d = drums[s % drums.length];
        if (d === 'k') this.tone(140, t, 0.12, 'sine', 0.55, this.musicGain, 0.3);
        if (d === 's') this.noiseHit(t, 0.12, 0.22, 'bandpass', 1800, this.musicGain);
        if (d === 'h') this.noiseHit(t, 0.04, 0.1, 'highpass', 7000, this.musicGain);
      }
      this.nextStep++;
    }
  }

  get currentMusic() {
    return this.current;
  }

  jingle(id: string): number {
    const j = JINGLES[id];
    if (!this.ctx || !j || this.ctx.state !== 'running') return 0;
    const p = parse(j.lead);
    const stepDur = 60 / j.bpm / 2;
    const t0 = this.ctx.currentTime + 0.02;
    for (const e of p.evs) {
      this.tone(e.f, t0 + e.step * stepDur, e.len * stepDur * 0.95, j.wave ?? 'square', 0.2, this.sfxGain);
      this.tone(e.f / 2, t0 + e.step * stepDur, e.len * stepDur * 0.95, 'triangle', 0.15, this.sfxGain);
    }
    return p.steps * stepDur * 1000;
  }

  /** Temporarily duck music for a jingle */
  async jingleDuck(id: string, sleep: (ms: number) => Promise<void>) {
    if (!this.ctx) return;
    const g = this.musicGain;
    g?.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.02);
    const ms = this.jingle(id);
    await sleep(ms + 150);
    if (this.ctx && this.musicGain) this.musicGain.gain.setTargetAtTime(0.32, this.ctx.currentTime, 0.1);
  }

  sfx(id: string) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.005;
    const d = this.sfxGain;
    switch (id) {
      case 'select':
        this.tone(880, t, 0.04, 'square', 0.12, d);
        break;
      case 'confirm':
        this.tone(988, t, 0.05, 'square', 0.14, d);
        this.tone(1318, t + 0.05, 0.07, 'square', 0.14, d);
        break;
      case 'back':
        this.tone(660, t, 0.05, 'square', 0.12, d);
        this.tone(440, t + 0.05, 0.06, 'square', 0.12, d);
        break;
      case 'bump':
        this.tone(110, t, 0.08, 'square', 0.15, d, 0.6);
        break;
      case 'step':
        this.noiseHit(t, 0.05, 0.05, 'bandpass', 2500, d);
        break;
      case 'grass':
        this.noiseHit(t, 0.09, 0.08, 'highpass', 3500, d);
        break;
      case 'door':
        this.tone(330, t, 0.06, 'square', 0.12, d);
        this.tone(262, t + 0.07, 0.1, 'square', 0.12, d);
        break;
      case 'ledge':
        this.tone(300, t, 0.15, 'square', 0.12, d, 2);
        break;
      case 'encounter':
        for (let i = 0; i < 6; i++) this.tone(440 + i * 110, t + i * 0.04, 0.05, 'square', 0.12, d);
        break;
      case 'spot':
        this.tone(1200, t, 0.06, 'square', 0.15, d);
        this.tone(1600, t + 0.07, 0.12, 'square', 0.15, d);
        break;
      case 'hit':
        this.noiseHit(t, 0.18, 0.5, 'lowpass', 1800, d);
        this.tone(160, t, 0.12, 'square', 0.2, d, 0.4);
        break;
      case 'hitSuper':
        this.noiseHit(t, 0.3, 0.6, 'lowpass', 2600, d);
        this.tone(220, t, 0.2, 'sawtooth', 0.22, d, 0.3);
        break;
      case 'hitWeak':
        this.noiseHit(t, 0.12, 0.3, 'lowpass', 900, d);
        break;
      case 'faint':
        this.tone(600, t, 0.5, 'square', 0.16, d, 0.15);
        break;
      case 'throw':
        this.noiseHit(t, 0.25, 0.15, 'bandpass', 1200, d);
        this.tone(500, t, 0.25, 'triangle', 0.1, d, 2.5);
        break;
      case 'ballOpen':
        this.tone(1400, t, 0.2, 'square', 0.12, d, 0.5);
        this.noiseHit(t, 0.2, 0.2, 'highpass', 4000, d);
        break;
      case 'shake':
        this.tone(220, t, 0.05, 'square', 0.18, d);
        this.tone(180, t + 0.08, 0.05, 'square', 0.14, d);
        break;
      case 'click':
        this.tone(1800, t, 0.03, 'square', 0.15, d);
        break;
      case 'stat-up':
        for (let i = 0; i < 5; i++) this.tone(500 + i * 150, t + i * 0.05, 0.06, 'square', 0.1, d);
        break;
      case 'stat-down':
        for (let i = 0; i < 5; i++) this.tone(1100 - i * 150, t + i * 0.05, 0.06, 'square', 0.1, d);
        break;
      case 'heal':
        for (let i = 0; i < 4; i++) this.tone(660 + i * 220, t + i * 0.06, 0.08, 'triangle', 0.15, d);
        break;
      case 'xp':
        this.tone(1000, t, 0.03, 'triangle', 0.06, d);
        break;
      case 'status':
        this.tone(300, t, 0.1, 'sawtooth', 0.1, d, 1.5);
        this.tone(450, t + 0.1, 0.1, 'sawtooth', 0.1, d, 0.7);
        break;
      case 'run':
        for (let i = 0; i < 4; i++) this.noiseHit(t + i * 0.07, 0.05, 0.12, 'bandpass', 2000, d);
        break;
      case 'buy':
        this.tone(1318, t, 0.06, 'square', 0.12, d);
        this.tone(1760, t + 0.06, 0.1, 'square', 0.12, d);
        break;
      case 'evolveFlash':
        this.tone(200, t, 1.2, 'sawtooth', 0.12, d, 6);
        break;
      case 'cry': {
        const base = 300 + Math.random() * 400;
        this.tone(base, t, 0.18, 'sawtooth', 0.12, d, 1.4);
        this.tone(base * 1.3, t + 0.12, 0.2, 'square', 0.1, d, 0.6);
        break;
      }
    }
  }

  /** Species-specific cry */
  cry(seed: number, stage: number) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.01;
    const base = 260 + ((seed * 97) % 500) - stage * 50;
    const d = this.sfxGain;
    this.tone(base, t, 0.16, 'sawtooth', 0.11, d, 1.35);
    this.tone(base * 1.25, t + 0.1, 0.14, 'square', 0.1, d, 0.75);
    this.tone(base * 0.9, t + 0.22, 0.2, 'square', 0.09, d, 0.6);
  }
}

export const audio = new Audio();
