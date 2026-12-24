import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startVocalMonitor } from '@/lib/karaoke-vocal-monitor'

describe('hearing your own voice', () => {
  let amplitude = 0, context: any
  const track = { stop: vi.fn() } as unknown as MediaStreamTrack
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn(), gain: { value: 1, setTargetAtTime: vi.fn() }, frequency: {}, delayTime: {}, threshold: {}, ratio: {}, attack: {} })
  beforeEach(() => {
    vi.useFakeTimers(); amplitude = 0
    context = { state: 'running', sampleRate: 100, currentTime: 0, destination: { speakers: true }, resume: vi.fn(async () => {}), close: vi.fn(async () => { context.state = 'closed' }),
      createBuffer: () => ({ getChannelData: () => new Float32Array(180) }), createAnalyser: () => ({ ...node(), fftSize: 32, getFloatTimeDomainData: (data: Float32Array) => data.fill(amplitude) }) }
    for (const name of ['createBiquadFilter', 'createGain', 'createConvolver', 'createDelay', 'createMediaStreamSource']) context[name] = vi.fn(node)
    context.limiter = node(); context.createDynamicsCompressor = () => context.limiter
    vi.stubGlobal('AudioContext', function () { return context }); vi.stubGlobal('MediaStream', function () {})
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('sends the mic to the speakers and leaves the published track alone when stopped', () => {
    const monitor = startVocalMonitor(track, { volume: 80, reverb: 35 }, vi.fn())
    expect(context.limiter.connect).toHaveBeenCalledWith(context.destination)
    monitor.stop()
    expect(context.close).toHaveBeenCalledOnce(); expect(track.stop).not.toHaveBeenCalled()
  })

  it('cuts out on sustained feedback but not on a short shout', () => {
    const howl = vi.fn(); startVocalMonitor(track, { volume: 80, reverb: 35 }, howl)
    amplitude = 0.9; vi.advanceTimersByTime(500); amplitude = 0.1; vi.advanceTimersByTime(2000)
    expect(howl).not.toHaveBeenCalled()
    amplitude = 0.9; vi.advanceTimersByTime(1000)
    expect(howl).toHaveBeenCalledOnce(); expect(context.close).toHaveBeenCalledOnce()
  })
})
