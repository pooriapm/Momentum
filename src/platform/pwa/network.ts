import { useSyncExternalStore } from 'react'

const PROBE_TIMEOUT_MS = 15_000
const RETRY_DELAY_MS = 1_000

let online = typeof navigator === 'undefined' ? true : navigator.onLine
const listeners = new Set<() => void>()
let initialized = false
let probeInFlight: Promise<void> | null = null

function notify() {
  listeners.forEach((listener) => listener())
}

function setOnline(nextOnline: boolean) {
  if (online === nextOnline) return
  online = nextOnline
  notify()
}

/** What one request to our own server says about the connection. */
async function probeOnce(): Promise<'reached' | 'slow' | 'failed'> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)
  try {
    // Any answer proves the connection works, an error page included.
    await window.fetch(`/connectivity-check.txt?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
      signal: controller.signal,
    })
    return 'reached'
  } catch {
    return controller.signal.aborted ? 'slow' : 'failed'
  } finally {
    window.clearTimeout(timeout)
  }
}

export function probeConnectivity() {
  if (probeInFlight) return probeInFlight
  probeInFlight = (async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOnline(false)
      return
    }
    if (typeof window === 'undefined' || typeof window.fetch !== 'function') {
      setOnline(true)
      return
    }

    let result = await probeOnce()
    if (result === 'failed' && navigator.onLine) {
      // Confirm a dropped request before taking the whole app offline.
      await new Promise((resolve) => window.setTimeout(resolve, RETRY_DELAY_MS))
      result = await probeOnce()
    }
    if (!navigator.onLine) setOnline(false)
    // A slow connection (a VPN, a weak signal) is still a connection: it changes nothing.
    else if (result !== 'slow') setOnline(result === 'reached')
  })().finally(() => {
    probeInFlight = null
  })
  return probeInFlight
}

export function initializeNetworkState() {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  window.addEventListener('online', () => {
    setOnline(true)
    void probeConnectivity()
  })
  window.addEventListener('offline', () => setOnline(false))
  window.addEventListener('focus', () => { void probeConnectivity() })
  window.setInterval(() => { void probeConnectivity() }, 30_000)
  // Nobody should wait half a minute to be let back in.
  window.setInterval(() => { if (!online) void probeConnectivity() }, 5_000)
  void probeConnectivity()
}

function subscribe(listener: () => void) {
  initializeNetworkState()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useOnlineStatus() {
  return useSyncExternalStore(subscribe, () => online, () => true)
}

export function assertOnline() {
  if (!online) throw new Error('offline_mutation_blocked')
}
