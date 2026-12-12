import { useEffect, useState } from 'react'
import { checkShareVersion } from '../lib/shareApi'

/**
 * Watch a share for Push Updates. Checks every `intervalMs` and whenever the
 * page becomes visible again (phones suspend timers while locked).
 *
 * @returns {boolean} true once the server's version is newer than loadedVersion
 */
export function useShareVersionWatch(shareCode, loadedVersion, intervalMs = 60000) {
  const [serverVersion, setServerVersion] = useState(null)

  useEffect(() => {
    if (!shareCode || loadedVersion == null) return undefined
    let cancelled = false

    function check() {
      checkShareVersion(shareCode)
        .then(({ version }) => { if (!cancelled) setServerVersion(version) })
        .catch(() => {}) // offline or expired: keep showing what's loaded
    }
    function onVisible() {
      if (document.visibilityState === 'visible') check()
    }

    const timer = setInterval(check, intervalMs)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [shareCode, loadedVersion, intervalMs])

  return serverVersion != null && loadedVersion != null && serverVersion > loadedVersion
}
