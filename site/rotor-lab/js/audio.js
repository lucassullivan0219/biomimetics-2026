/* Rotor-lab listening demo: turns the simulated spectra of js/noise.js into sound with the Web Audio API.
   Auditory illustration of the model only, not a recording:
   - broadband layer: one looping white-noise buffer through parallel 1/3-octave band-pass filters
     (BiquadFilter, Q = 4.32), each band's gain set from the simulated unweighted band SPL;
   - tonal layer: the first harmonics of the Gutin loading tones (m·B·RPM/60) as sine oscillators with the
     simulated tone SPL;
   - levels are relative: the baseline rotor's total SPL is played at about -18 dBFS and every other design is
     scaled by its SPL difference to the baseline, so a 3 dB quieter design really plays 3 dB quieter;
   - a DynamicsCompressor in front of the output stops clipping; gain and pitch changes glide (50 ms) so
     switching A/B does not click.
   No audio files are loaded. Works in the browser as window.LabAudio. */
(function (root) {
  'use strict';
  var REF_DBFS = -18, TC = 0.05, NH = 5, FMAX = 16000;

  function dbsum(a) { var s = 0; for (var i = 0; i < a.length; i++) if (isFinite(a[i])) s += Math.pow(10, a[i] / 10); return 10 * Math.log10(Math.max(s, 1e-30)); }

  /* spec: {freq:[Hz], spl:[dB, unweighted, per 1/3-octave band, broadband + tones], tones:[{f, spl}] (optional)}.
     If tones are given, their energy is taken out of the band they fall in so it is not played twice. */
  function split(spec) {
    var freq = spec.freq, bb = spec.spl.slice(), tones = (spec.tones || []).filter(function (t) { return isFinite(t.f) && isFinite(t.spl) && t.f > 20; });
    var ed = freq.map(function (f) { return f * Math.pow(2, -1 / 6); });
    tones.forEach(function (t) {
      var j = -1; for (var k = 0; k < freq.length; k++) if (t.f >= ed[k]) j = k;
      if (j >= 0 && t.f < freq[j] * Math.pow(2, 1 / 6)) {
        var rest = Math.pow(10, bb[j] / 10) - Math.pow(10, t.spl / 10);
        bb[j] = 10 * Math.log10(Math.max(rest, Math.pow(10, bb[j] / 10) * 1e-3));
      }
    });
    return { freq: freq, bb: bb, tones: tones.slice(0, NH), total: dbsum(spec.spl) };
  }

  function Engine() { this.ctx = null; this.mode = 'off'; this.specs = { base: null, design: null }; }

  Engine.prototype._build = function () {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) throw new Error('Web Audio API not available');
    var ctx = this.ctx = new AC(), sr = ctx.sampleRate;
    var len = 2 * sr, buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    var src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    this.master = ctx.createGain(); this.master.gain.value = 0;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 6; comp.ratio.value = 12; comp.attack.value = 0.003; comp.release.value = 0.25;
    this.master.connect(comp); comp.connect(ctx.destination);
    var freq = (this.specs.base || this.specs.design).freq;
    this.bands = freq.map(function (f) {
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 4.32;
      var g = ctx.createGain(); g.gain.value = 0;
      src.connect(bp); bp.connect(g); g.connect(this.master);
      // white noise (power 1/3) through a 1/3-octave band keeps about bw/(sr/2) of it; normalise so that
      // gain = band rms amplitude
      var bw = f * (Math.pow(2, 1 / 6) - Math.pow(2, -1 / 6));
      return { f: f, g: g, norm: f < Math.min(FMAX, sr / 2 * 0.9) ? 1 / Math.sqrt((1 / 3) * bw / (sr / 2)) : 0 };
    }, this);
    this.osc = [];
    for (var h = 0; h < NH; h++) {
      var o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.value = 100; og.gain.value = 0;
      o.connect(og); og.connect(this.master); o.start(); this.osc.push({ o: o, g: og });
    }
    src.start();
  };

  /* Give the two spectra to compare (call again whenever the design or RPM changes). */
  Engine.prototype.setSpectra = function (base, design) {
    this.specs.base = base ? split(base) : null;
    this.specs.design = design ? split(design) : null;
    if (this.ctx && this.mode !== 'off') this._apply();
  };

  Engine.prototype._apply = function () {
    var sp = this.specs[this.mode] || this.specs.base;
    if (!sp) return;
    var ref = this.specs.base ? this.specs.base.total : sp.total;
    var t = this.ctx.currentTime, g0 = Math.pow(10, REF_DBFS / 20);
    this.bands.forEach(function (b, j) {
      var v = isFinite(sp.bb[j]) ? g0 * Math.pow(10, (sp.bb[j] - ref) / 20) * b.norm : 0;
      b.g.gain.setTargetAtTime(v, t, TC);
    });
    this.osc.forEach(function (o, h) {
      var tn = sp.tones[h];
      var a = tn ? g0 * Math.pow(10, (tn.spl - ref) / 20) * Math.SQRT2 : 0;
      if (tn) o.o.frequency.setTargetAtTime(Math.min(tn.f, FMAX), t, TC);
      o.g.gain.setTargetAtTime(a, t, TC);
    });
    this.master.gain.setTargetAtTime(1, t, TC);
  };

  /* mode: 'off' | 'base' | 'design'. Must first be called from a click (browsers block audio until then). */
  Engine.prototype.setMode = function (mode) {
    this.mode = mode;
    if (mode === 'off') {
      if (this.ctx) {
        var c = this.ctx, me = this; this.master.gain.setTargetAtTime(0, c.currentTime, TC);
        // suspend after the fade, unless a later click turned the sound on again meanwhile
        setTimeout(function () { if (me.mode === 'off' && c.state === 'running') c.suspend().catch(function () {}); }, 300);
      }
      return Promise.resolve();
    }
    if (!this.specs.base && !this.specs.design) return Promise.resolve();
    if (!this.ctx) this._build();
    var self = this;
    return this.ctx.resume().then(function () { if (self.mode !== 'off') self._apply(); }); // a quick later 'off' wins
  };

  /* Level the listener should hear relative to the baseline (dB), for the button label. */
  Engine.prototype.delta = function () {
    var b = this.specs.base, d = this.specs.design;
    return b && d ? d.total - b.total : NaN;
  };

  root.LabAudio = { Engine: Engine, split: split };
})(typeof window !== 'undefined' ? window : this);
