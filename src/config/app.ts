export const APP_CONFIG = {
  name: 'Momentum',
  wordmark: 'MOMENTUM',
  version: __APP_VERSION__,
  tagline: 'هر روز منظم، هر ماه جلوتر',
  /** The .ir site serves Iran: accounts and onboarding start with it. */
  homeCountry: 'IR',
  monthlyPlanDays: 30,
  locale: 'fa-IR',
  storageNamespace: 'momentum',
  planFile: {
    extension: '.json',
    mimeType: 'application/json',
    maxBytes: 1024 * 1024,
  },
} as const

const namespace = APP_CONFIG.storageNamespace

export const STORAGE_KEYS = {
  appState: `${namespace}.appState`,
  stagingState: `${namespace}.appState.staging`,
  recoveryState: `${namespace}.appState.recovery`,
  secondRecoveryState: `${namespace}.appState.recovery.2`,
  quarantinedState: `${namespace}.appState.quarantine`,
  uiState: `${namespace}.uiState`,
} as const
