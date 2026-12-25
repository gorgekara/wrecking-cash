// All sounds are synthesized locally. Continuous motor partials share one
// compressor with filtered tire, steel and impact noise.
export class Sound {
  constructor() {
    this.active = false
  }
  init() {
    if (this.ctx) {
      this.ctx.resume()
      return
    }
    let c = (this.ctx = new AudioContext())
    let master = (this.master = c.createGain()),
      lim = c.createDynamicsCompressor()
    master.connect(lim)
    lim.connect(c.destination)
    master.gain.value = 0
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    let d = this.noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    let motor = c.createBiquadFilter()
    motor.frequency.value = 460
    motor.connect(master)
    this.voices = [1, 1.018, 2, 3.03, 0.5].map((v, i) => {
      let source = c.createOscillator(),
        vol = c.createGain()
      source.type = i < 3 ? 'sawtooth' : 'triangle'
      source.connect(vol)
      vol.gain.value = [0.112, 0.099, 0.056, 0.045, 0.17][i]
      vol.connect(motor)
      source.start()
      return { source, v }
    })
    this.motor = motor
    this.loops = [
      ['bandpass', 1700, 2],
      ['highpass', 4200, 0.3],
      ['bandpass', 720, 4],
    ].map(([type, freq, q]) => {
      let s = c.createBufferSource(),
        f = c.createBiquadFilter(),
        v = c.createGain()
      s.buffer = this.noise
      s.loop = true
      f.type = type
      f.frequency.value = freq
      f.Q.value = q
      v.gain.value = 0
      s.connect(f)
      f.connect(v)
      v.connect(master)
      s.start()
      return { v, f }
    })
    let s = (this.siren = c.createOscillator()),
      v = (this.volume = c.createGain())
    s.type = 'triangle'
    v.gain.value = 0
    s.connect(v)
    v.connect(master)
    s.start()
  }
  enable(active) {
    this.active = active
    if (this.ctx) this.master.gain.setTargetAtTime(active ? 0.56 : 0, this.ctx.currentTime, 0.028)
  }
  resetTow() {
    if (!this.ctx) return
    const gain = this.loops[2].v.gain
    gain.cancelScheduledValues(this.ctx.currentTime)
    gain.setValueAtTime(0, this.ctx.currentTime)
  }
  tick(r) {
    if (!this.active || !this.ctx) return
    let t = this.ctx.currentTime,
      slip = Math.abs(r.slide)
    let rpm =
      34 +
      Math.min(108, r.speed * 3.27) +
      r.drift * 26 +
      Math.sin(r.time * 19) * 1.4 +
      (r.boost ? 26 : 0) -
      r.strain * 19 +
      r.surge * 38
    for (let { source, v } of this.voices) source.frequency.setTargetAtTime(rpm * v, t, 0.052)
    this.motor.frequency.setTargetAtTime(185 + rpm * 2.4, t, 0.075)
    this.loops[0].v.gain.setTargetAtTime(Math.min(0.25, Math.max(0, slip - 3) * 0.026), t, 0.04)
    this.loops[0].f.frequency.setTargetAtTime(840 + slip * 63, t, 0.02)
    this.loops[1].v.gain.setTargetAtTime(Math.min(0.038, r.speed * 0.0013), t, 0.066)
    this.loops[2].v.gain.setTargetAtTime(
      r.v ? 0.049 + Math.min(0.084, Math.max(r.tension, r.second?.tension || 0) * 0.000002) : 0,
      t,
      0.035,
    )
    this.loops[2].f.frequency.setTargetAtTime(
      820 +
        (r.tangle ? 190 + r.tangle.wind * 190 : 0) -
        52 * (r.s?.rank.ballast || 0) -
        r.strain * 380 +
        (r.snag || r.second?.snag ? 450 : 0),
      t,
      0.048,
    )
    let d = 70
    for (let b of r.bodies) if (b.type === 'cop') d = Math.min(d, Math.hypot(b.x - r.p.x, b.z - r.p.z))
    this.siren.frequency.setTargetAtTime(762 + Math.sin(t * 5.4) * 227, t, 0.02)
    this.volume.gain.setTargetAtTime(Math.max(0, 1 - d / 29) * 0.052, t, 0.086)
  }
  note(hz, end, duration, gain, type = 'sine', delay = 0) {
    if (!this.ctx || !this.active) return
    let c = this.ctx,
      t = c.currentTime + delay,
      v = c.createGain(),
      s
    if (type === 'noise') {
      s = c.createBufferSource()
      s.buffer = this.noise
      let f = c.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.setValueAtTime(hz, t)
      f.frequency.exponentialRampToValueAtTime(end, t + duration)
      s.connect(f)
      f.connect(v)
    } else {
      s = c.createOscillator()
      s.type = type
      s.frequency.setValueAtTime(hz, t)
      s.frequency.exponentialRampToValueAtTime(end, t + duration)
      s.connect(v)
    }
    v.gain.setValueAtTime(0.0001, t)
    v.gain.linearRampToValueAtTime(gain, t + 0.006)
    v.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    v.connect(this.master)
    s.start(t)
    s.stop(t + duration + 0.01)
  }
  hit(size = 1) {
    this.note(135, 32, 0.54, 0.86 * size)
    this.note(6800, 95, 0.73, 0.78 * size, 'noise')
    for (let hz of [688, 1113, 1482]) this.note(hz, hz * 0.7, 0.26, 0.093 * size, 'triangle')
    this.note(3200, 220, 0.21, 0.26 * size, 'noise', 0.122)
  }
  collapse(depth) {
    let v = depth > 1 ? 0.72 : 1
    this.note(87, 27, 0.91, 0.42 * v)
    this.note(610, 77, 1.27, 0.71 * v, 'noise')
    for (let i = 0; i < 4; i++) {
      this.note(227 - i * 33, 47, 0.27, 0.165 * v, 'triangle', 0.1 + i * 0.125)
      this.note(1860 - i * 313, 110, 0.38, 0.21 * v, 'noise', 0.12 + i * 0.125)
    }
  }
  chain(wrap) {
    let volume = wrap ? 0.184 : 0.089
    this.note(93, 38, 0.275, volume * 1.63)
    for (let i = 0; i < 3; i++) {
      let hz = [407, 862, 1725][i]
      this.note(hz, hz * 0.85, 0.26, volume * 0.47, 'triangle', 0.023 * i)
    }
    this.note(6200, 1300, 0.24, volume, 'noise')
  }
  money(n) {
    this.note(680 + n * 93, 780 + n * 93, 0.146, 0.147)
    this.note(1240 + n * 114, 1240 + n * 113, 0.29, 0.11, 'sine', 0.085)
  }
  boost() {
    this.note(356, 3300, 0.34, 0.24, 'noise')
    this.note(98, 245, 0.32, 0.074, 'triangle')
  }
}
