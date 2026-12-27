import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startVocalMonitor, VOCAL_PRESETS } from '@/lib/karaoke-vocal-monitor'
import { pickDevices } from '@/hooks/useKaraokeAudio'

describe('hearing your own voice', () => {
  let amplitude = 0, context: any
  const mix = { volume: 80, ...VOCAL_PRESETS[2].tone }
  const track = { stop: vi.fn() } as unknown as MediaStreamTrack
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn(), gain: { value: 1, setTargetAtTime: vi.fn() }, frequency: {}, delayTime: { setTargetAtTime: vi.fn() }, threshold: {}, ratio: {}, attack: {} })
  beforeEach(() => {
    vi.useFakeTimers(); amplitude = 0
    context = { state: 'running', sampleRate: 100, currentTime: 0, destination: { speakers: true }, resume: vi.fn(async () => {}), close: vi.fn(async () => { context.state = 'closed' }),
      createBuffer: () => ({ getChannelData: () => new Float32Array(180) }), createAnalyser: () => ({ ...node(), fftSize: 32, getFloatTimeDomainData: (data: Float32Array) => data.fill(amplitude) }) }
    for (const name of ['createBiquadFilter', 'createGain', 'createConvolver', 'createDelay', 'createMediaStreamSource']) context[name] = vi.fn(node)
    context.createDynamicsCompressor = node; context.setSinkId = vi.fn(async () => {})
    vi.stubGlobal('AudioContext', function () { return context }); vi.stubGlobal('MediaStream', function () {})
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('sends the mic to the speakers and leaves the published track alone when stopped', () => {
    const monitor = startVocalMonitor(track, mix, vi.fn())
    expect(context.createGain.mock.results.some(({ value }: any) => value.connect.mock.calls.some(([to]: any) => to === context.destination))).toBe(true)
    void monitor.output('headset'); expect(context.setSinkId).toHaveBeenCalledWith('headset')
    monitor.stop()
    expect(context.close).toHaveBeenCalledOnce(); expect(track.stop).not.toHaveBeenCalled()
  })

  it('cuts out on sustained feedback but not on a short shout', () => {
    const howl = vi.fn(); startVocalMonitor(track, mix, howl)
    amplitude = 0.9; vi.advanceTimersByTime(500); amplitude = 0.1; vi.advanceTimersByTime(2000)
    expect(howl).not.toHaveBeenCalled()
    amplitude = 0.9; vi.advanceTimersByTime(1000)
    expect(howl).toHaveBeenCalledOnce(); expect(context.close).toHaveBeenCalledOnce()
  })

  it('says so when the phone keeps it silent, and the next tap wakes it', async () => {
    const silent = vi.fn(); context.state = 'suspended'; context.resume = vi.fn(() => new Promise(() => {}))
    const monitor = startVocalMonitor(track, mix, vi.fn(), silent)
    vi.advanceTimersByTime(1000); expect(silent).toHaveBeenLastCalledWith(true)
    context.resume = vi.fn(async () => { context.state = 'running' })
    document.dispatchEvent(new Event('touchend')); await Promise.resolve(); await Promise.resolve()
    expect(silent).toHaveBeenLastCalledWith(false)
    monitor.stop(); context.resume.mockClear(); context.state = 'suspended'; document.dispatchEvent(new Event('touchend'))
    expect(context.resume).not.toHaveBeenCalled()
  })

  it('lists each real device once and names the system default', () => {
    const device = (deviceId: string, label: string) => ({ kind: 'audiooutput' as const, deviceId, label })
    const list = pickDevices([device('default', 'Default - Headset Earphone (AB17X USB Audio)'), device('communications', 'Communications - Headset'), device('a', 'Headset Earphone'), device('b', 'Speakers'), device('', '')], 'audiooutput')
    expect(list.system).toBe('Theo máy: Headset Earphone (AB17X USB Audio)'); expect(list.options.map(item => item.deviceId)).toEqual(['a', 'b'])
  })
})
