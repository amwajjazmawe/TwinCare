import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
const rememberPreferenceKey = 'twincare:remember-session'

function readRememberPreference() {
  try {
    return localStorage.getItem(rememberPreferenceKey) !== 'false'
  } catch {
    return true
  }
}

let rememberSession = readRememberPreference()

function readStoredSession(key) {
  try {
    return sessionStorage.getItem(key) ?? localStorage.getItem(key)
  } catch {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }
}

const authStorage = {
  getItem(key) {
    return readStoredSession(key)
  },
  setItem(key, value) {
    const preferredStorage = rememberSession ? localStorage : sessionStorage
    const otherStorage = rememberSession ? sessionStorage : localStorage
    preferredStorage.setItem(key, value)
    otherStorage.removeItem(key)
  },
  removeItem(key) {
    try {
      localStorage.removeItem(key)
    } catch {
      // Continue clearing the session storage if local storage is unavailable.
    }
    try {
      sessionStorage.removeItem(key)
    } catch {
      // Storage may be unavailable in restricted browser contexts.
    }
  },
}

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

export function getRememberSessionPreference() {
  return rememberSession
}

export function setRememberSessionPreference(remember) {
  rememberSession = Boolean(remember)
  try {
    localStorage.setItem(rememberPreferenceKey, String(rememberSession))
  } catch {
    // The current choice still applies for this page even if preference storage is blocked.
  }
}

// Keep the app usable until the project key has been added to .env.local.
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        storage: authStorage,
      },
    })
  : null
