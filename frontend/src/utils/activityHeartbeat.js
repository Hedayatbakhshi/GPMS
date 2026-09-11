/**
 * Shared inactivity heartbeat (SEC) — the single source of truth for the
 * 'gpms:last-activity' localStorage timestamp that keeps the session alive.
 *
 * The key is shared per browser origin: activity in ANY GPMS tab (or an
 * app-spawned popup window) refreshes it, so a stale/background tab can
 * never log the user out while they work elsewhere in the same browser.
 *
 * The idle manager (hooks/useInactivityLogout) owns the decision logic;
 * this module only reads/writes the timestamp so other entry points — e.g.
 * the official-form print popup forwarding its interactions — cannot drift
 * from the manager's format or key name.
 *
 * Set localStorage 'gpms:idle-debug' = '1' to trace idle-session decisions
 * in the console ([idle] / [auth] prefixed, console.debug).
 */

export const ACTIVITY_KEY = 'gpms:last-activity'
const DEBUG_FLAG_KEY = 'gpms:idle-debug'

/** Record activity `at` (default: now) into the shared heartbeat. */
export function touchActivity(at = Date.now()) {
  try {
    localStorage.setItem(ACTIVITY_KEY, String(at))
  } catch {
    /* storage unavailable (private mode) — in-tab fallback still works */
  }
}

/** The shared heartbeat timestamp, or 0 when missing/unreadable. */
export function readLastActivity() {
  try {
    return Number(localStorage.getItem(ACTIVITY_KEY)) || 0
  } catch {
    return 0
  }
}

/** Debug tracing for the idle/session system (see module docs). */
export function idleDebugEnabled() {
  try {
    return localStorage.getItem(DEBUG_FLAG_KEY) === '1'
  } catch {
    return false
  }
}
