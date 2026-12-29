import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.resetModules() })

describe('connectivity probes', () => {
  it('recovers a transient probe failure without blocking writes', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('network')).mockResolvedValueOnce({ ok: true }))
    const network = await import('./network')
    await network.probeConnectivity()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(() => network.assertOnline()).not.toThrow()
  })

  it('blocks writes after confirmed failure and unlocks after recovery', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('network'))
    vi.stubGlobal('fetch', fetchMock)
    const network = await import('./network')
    await network.probeConnectivity()
    expect(() => network.assertOnline()).toThrow('offline_mutation_blocked')
    fetchMock.mockResolvedValue({ ok: true })
    await network.probeConnectivity()
    expect(() => network.assertOnline()).not.toThrow()
  })

  it('does not let a late successful probe override a browser disconnection', async () => {
    let finish!: (response: { ok: boolean }) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise(resolve => { finish = resolve })))
    const network = await import('./network')
    const probe = network.probeConnectivity()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    finish({ ok: true })
    await probe
    expect(() => network.assertOnline()).toThrow('offline_mutation_blocked')
  })

  it('keeps a slow connection online', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn((_url: string, { signal }: RequestInit) => new Promise((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
    })))
    const network = await import('./network')
    const probe = network.probeConnectivity()
    await vi.advanceTimersByTimeAsync(20_000)
    await probe
    expect(() => network.assertOnline()).not.toThrow()
  })

  it('counts an error answer from the server as a working connection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502 }))
    const network = await import('./network')
    await network.probeConnectivity()
    expect(() => network.assertOnline()).not.toThrow()
  })

  it('unlocks at once when the browser reconnects', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)))
    const network = await import('./network')
    network.initializeNetworkState()
    window.dispatchEvent(new Event('offline'))
    expect(() => network.assertOnline()).toThrow('offline_mutation_blocked')
    window.dispatchEvent(new Event('online'))
    expect(() => network.assertOnline()).not.toThrow()
  })
})
