export type VocalMonitorSettings = { volume: number; reverb: number }

/** Voice → dry + room reverb + a soft repeat → limiter. Works on live and offline contexts. */
export function buildVocalChain(context: BaseAudioContext, input: AudioNode) {
  // Rumble below the voice is what usually starts a feedback loop.
  const rumble = context.createBiquadFilter(); rumble.type = 'highpass'; rumble.frequency.value = 90
  const master = context.createGain(), wet = context.createGain()

  const length = Math.floor(context.sampleRate * 1.8), room = context.createBuffer(2, length, context.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = room.getChannelData(channel)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
  }
  const reverb = context.createConvolver(); reverb.buffer = room
  const echo = context.createDelay(1); echo.delayTime.value = 0.22
  const repeat = context.createGain(); repeat.gain.value = 0.3
  const echoLevel = context.createGain(); echoLevel.gain.value = 0.6
  const limiter = context.createDynamicsCompressor(); limiter.threshold.value = -10; limiter.ratio.value = 12; limiter.attack.value = 0.002

  input.connect(rumble)
  rumble.connect(master)
  rumble.connect(reverb); reverb.connect(wet)
  rumble.connect(echo); echo.connect(repeat); repeat.connect(echo); echo.connect(echoLevel); echoLevel.connect(wet)
  wet.connect(master); master.connect(limiter); limiter.connect(context.destination)

  return (settings: VocalMonitorSettings) => {
    master.gain.setTargetAtTime(settings.volume / 100, context.currentTime, 0.03)
    wet.gain.setTargetAtTime(settings.reverb / 100, context.currentTime, 0.03)
  }
}

export const HOWL_DB = -6
const HOWL_CHECK_MS = 250, HOWL_CHECKS = 4

/** Plays the singer's own mic back to them. Never stops or changes the published track. */
export function startVocalMonitor(track: MediaStreamTrack, settings: VocalMonitorSettings, onHowl: () => void) {
  const context = new AudioContext({ latencyHint: 'interactive' })
  const source = context.createMediaStreamSource(new MediaStream([track]))
  const set = buildVocalChain(context, source); set(settings)
  const meter = context.createAnalyser(), samples = new Float32Array(meter.fftSize); source.connect(meter)
  void context.resume().catch(() => {})

  // A voice does not stay this loud for a whole second; speakers feeding the mic do.
  let loud = 0
  const timer = setInterval(() => {
    meter.getFloatTimeDomainData(samples)
    const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length)
    loud = 20 * Math.log10(rms || 1e-9) > HOWL_DB ? loud + 1 : 0
    if (loud >= HOWL_CHECKS) { stop(); onHowl() }
  }, HOWL_CHECK_MS)
  const stop = () => { clearInterval(timer); source.disconnect(); if (context.state !== 'closed') void context.close().catch(() => {}) }
  return { set, stop }
}
