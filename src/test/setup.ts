import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

const storage = new Map<string, string>()

const localStorageMock: Storage = {
  get length() {
    return storage.size
  },
  clear() {
    storage.clear()
  },
  getItem(key) {
    return storage.get(key) ?? null
  },
  key(index) {
    return [...storage.keys()][index] ?? null
  },
  removeItem(key) {
    storage.delete(key)
  },
  setItem(key, value) {
    storage.set(key, String(value))
  },
}

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: localStorageMock,
})

Object.defineProperty(window, 'scrollTo', {
  configurable: true,
  value: () => undefined,
})

// Glisse measures its glass with ResizeObserver and opens overlays as native <dialog>s; jsdom has neither.
// jsdom cannot resolve some lengths in Glisse's stylesheet and throws from getComputedStyle. Glisse
// inserts its styles only when no #glisse-styles exists, so an empty placeholder keeps them out of tests.
function holdGlisseStyles() {
  if (document.getElementById('glisse-styles')) return
  const placeholder = document.createElement('style')
  placeholder.id = 'glisse-styles'
  document.head.prepend(placeholder)
}
holdGlisseStyles()

// jsdom throws on container-query lengths (the month line's cells); an empty style stands in for them.
const readStyle = window.getComputedStyle.bind(window)
window.getComputedStyle = (element, pseudo) => {
  try {
    return readStyle(element, pseudo)
  } catch (error) {
    if (error instanceof TypeError && /not iterable/.test(error.message)) return document.createElement('i').style
    throw error
  }
}

if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

if (typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  })
}

if (typeof HTMLDialogElement !== 'undefined') {
  const dialog = HTMLDialogElement.prototype
  dialog.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  dialog.show ??= function (this: HTMLDialogElement) { this.open = true }
  dialog.close ??= function (this: HTMLDialogElement) {
    if (!this.open) return
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
}

afterEach(() => {
  cleanup()
  holdGlisseStyles()
})
