import type { Session } from '@supabase/supabase-js'
import { runtimeConfig } from '../config/runtime'

/** Where supabase-js keeps the session: `sb-<project>-auth-token`. */
function sessionKey() {
  try {
    return `sb-${new URL(runtimeConfig.supabaseUrl).hostname.split('.')[0]}-auth-token`
  } catch {
    return null
  }
}

/**
 * The session saved on this device, without loading the account code or asking the server.
 * supabase-js removes it on sign-out and when the server rejects it, so its presence means
 * "signed in here", even if its access token still has to be renewed.
 */
export function readStoredSession(): Session | null {
  const key = sessionKey()
  if (!key) return null
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Session> | null
    return value?.refresh_token && value.user?.id ? value as Session : null
  } catch {
    return null
  }
}

export function hasStoredSession() {
  return readStoredSession() !== null
}
