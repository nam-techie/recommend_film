import { afterEach, expect, it, vi } from 'vitest'
import { enterFullscreen, enterNativeVideoFullscreen } from '@/lib/fullscreen'

afterEach(() => { vi.unstubAllGlobals() })

function stage(width = 1920, height = 1080) {
  const element = document.createElement('div'), video = document.createElement('video')
  Object.defineProperties(video, { videoWidth: { value: width }, videoHeight: { value: height } })
  element.append(video)
  element.requestFullscreen = vi.fn(async () => undefined)
  return { element, video }
}

it('turns the screen sideways after entering full screen, but not for an upright video', async () => {
  const lock = vi.fn(async () => undefined)
  vi.stubGlobal('screen', { orientation: { lock } })
  const wide = stage()
  await enterFullscreen(wide.element)
  expect(wide.element.requestFullscreen).toHaveBeenCalledWith({ navigationUI: 'hide' })
  expect(lock).toHaveBeenCalledWith('landscape')
  lock.mockClear()
  await enterFullscreen(stage(1080, 1920).element)
  expect(lock).not.toHaveBeenCalled()
})

it('stays in full screen when the device refuses or lacks the lock', async () => {
  vi.stubGlobal('screen', { orientation: { lock: vi.fn(async () => { throw new Error('NotSupportedError') }) } })
  await expect(enterFullscreen(stage().element)).resolves.toBeUndefined()
  vi.stubGlobal('screen', {})
  await expect(enterFullscreen(stage().element)).resolves.toBeUndefined()
})

it('reports whether the iPhone player opened', () => {
  const { element, video } = stage()
  expect(enterNativeVideoFullscreen(element)).toBe(false)
  const open = vi.fn()
  Object.assign(video, { webkitEnterFullscreen: open })
  expect(enterNativeVideoFullscreen(element)).toBe(true)
  open.mockImplementation(() => { throw new Error('InvalidStateError') })
  expect(enterNativeVideoFullscreen(element)).toBe(false)
})
