/** Percentages, except bass/mid/treble in dB (-12..12) and delay in ms. */
export type VocalMix = { volume: number; bass: number; mid: number; treble: number; reverb: number; echo: number; delay: number }
export type VocalTone = Omit<VocalMix, 'volume'>

export const VOCAL_PRESETS: Array<{ name: string; tone: VocalTone }> = [
  { name: 'Mộc', tone: { bass: 0, mid: 0, treble: 0, reverb: 15, echo: 0, delay: 220 } },
  { name: 'Phòng trà', tone: { bass: 4, mid: 0, treble: -2, reverb: 45, echo: 15, delay: 180 } },
  { name: 'Karaoke', tone: { bass: 3, mid: 2, treble: 2, reverb: 45, echo: 55, delay: 240 } },
  { name: 'Sân khấu', tone: { bass: 2, mid: 0, treble: 4, reverb: 85, echo: 40, delay: 340 } },
]

/** Voice → tone controls → dry + room reverb + repeats → limiter. Works on live and offline contexts. */
export function buildVocalChain(context: BaseAudioContext, input: AudioNode) {
  const filter = (type: BiquadFilterType, frequency: number) => { const node = context.createBiquadFilter(); node.type = type; node.frequency.value = frequency; return node }
  const level = (value: number) => { const node = context.createGain(); node.gain.value = value; return node }
  // Rumble below the voice is what usually starts a feedback loop.
  const rumble = filter('highpass', 90), bass = filter('lowshelf', 220), mid = filter('peaking', 1500), treble = filter('highshelf', 4500)
  const master = level(0), reverbLevel = level(0), echoLevel = level(0), repeat = level(0.35), ceiling = level(0.62)

  const length = Math.floor(context.sampleRate * 1.8), room = context.createBuffer(2, length, context.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = room.getChannelData(channel)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
  }
  const reverb = context.createConvolver(); reverb.buffer = room
  const echo = context.createDelay(1)
  const limiter = context.createDynamicsCompressor(); limiter.threshold.value = -16; limiter.ratio.value = 20; limiter.attack.value = 0.002

  input.connect(rumble); rumble.connect(bass); bass.connect(mid); mid.connect(treble)
  treble.connect(master)
  treble.connect(reverb); reverb.connect(reverbLevel); reverbLevel.connect(master)
  treble.connect(echo); echo.connect(repeat); repeat.connect(echo); echo.connect(echoLevel); echoLevel.connect(master)
  // The limiter adds make-up gain, so the ceiling keeps full-volume singing from clipping.
  master.connect(limiter); limiter.connect(ceiling); ceiling.connect(context.destination)

  return (mix: VocalMix) => {
    const glide = (param: AudioParam, value: number) => param.setTargetAtTime(value, context.currentTime, 0.03)
    glide(master.gain, mix.volume / 50)
    glide(bass.gain, mix.bass); glide(mid.gain, mix.mid); glide(treble.gain, mix.treble)
    glide(reverbLevel.gain, mix.reverb / 100); glide(echoLevel.gain, mix.echo / 100 * 0.6); glide(echo.delayTime, mix.delay / 1000)
  }
}

export const HOWL_DB = -6
const HOWL_CHECK_MS = 250, HOWL_CHECKS = 4

/** Plays the singer's own mic back to them. Never stops or changes the published track. */
export function startVocalMonitor(track: MediaStreamTrack, mix: VocalMix, onHowl: () => void, onSilent: (silent: boolean) => void = () => {}) {
  const context = new AudioContext({ latencyHint: 'interactive' }) as AudioContext & { setSinkId?: (id: string) => Promise<void> }
  const source = context.createMediaStreamSource(new MediaStream([track]))
  const set = buildVocalChain(context, source); set(mix)
  const meter = context.createAnalyser(), samples = new Float32Array(meter.fftSize); source.connect(meter)
  // Phones start this paused when the tap is too long ago, and pause it again after a call: the next tap wakes it.
  const wake = () => { if (context.state !== 'running' && context.state !== 'closed') void context.resume().then(() => onSilent(false)).catch(() => {}) }
  const taps = ['touchend', 'click']
  taps.forEach(tap => document.addEventListener(tap, wake)); wake()

  // A voice does not stay this loud for a whole second; speakers feeding the mic do.
  let loud = 0, silent = 0
  const timer = setInterval(() => {
    if (context.state !== 'running') { if (++silent === HOWL_CHECKS) onSilent(true); return }
    silent = 0
    meter.getFloatTimeDomainData(samples)
    const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length)
    loud = 20 * Math.log10(rms || 1e-9) > HOWL_DB ? loud + 1 : 0
    if (loud >= HOWL_CHECKS) { stop(); onHowl() }
  }, HOWL_CHECK_MS)
  const stop = () => { taps.forEach(tap => document.removeEventListener(tap, wake)); clearInterval(timer); source.disconnect(); if (context.state !== 'closed') void context.close().catch(() => {}) }
  /** An empty id means the system's default speaker. */
  const output = async (speakerId: string) => { if (context.state !== 'closed') await context.setSinkId?.(speakerId) }
  return { set, output, stop }
}
