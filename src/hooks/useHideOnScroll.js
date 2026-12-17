import { useState, useEffect, useRef } from 'react'

const HIDE_AFTER_PX = 40 // stay shown while the reader is still near the top
// Distance moved in one direction before the bar reacts. Measured over the
// whole run, not per event: auto-scroll and slow finger drags move only a
// pixel or two per scroll event.
const DOWN_RUN_PX = 12
const UP_RUN_PX = 12
const END_SLACK_PX = 4

/**
 * Hide-on-scroll for the phone bottom bar, like Safari's address bar:
 * hidden while the reader scrolls down through a song, shown again when they
 * scroll up, reach the end, or move to another song (`resetKey`).
 *
 * Scroll events don't bubble, so a capture-phase listener on `ref` observes
 * the inner song scroller. While `enabled` is false (a settings panel is
 * open) the bar stays shown and scrolling is only tracked.
 */
export function useHideOnScroll(ref, { enabled = true, resetKey } = {}) {
  // Remember which song the bar was hidden on: once `resetKey` changes the
  // stored key no longer matches, so a new song starts with the bar shown.
  const [hiddenOn, setHiddenOn] = useState({ hidden: false, key: resetKey })
  const lastRef = useRef({ target: null, top: 0, run: 0 })
  const enabledRef = useRef(enabled)
  const keyRef = useRef(resetKey)
  useEffect(() => { enabledRef.current = enabled }, [enabled])
  useEffect(() => {
    keyRef.current = resetKey
    lastRef.current = { target: null, top: 0, run: 0 }
  }, [resetKey])

  useEffect(() => {
    const el = ref.current
    if (!el) return

    // Keep the same state object when nothing changes, so ordinary scrolling
    // doesn't re-render the whole song page on every scroll event.
    const setHidden = (hidden) => setHiddenOn(prev =>
      prev.hidden === hidden && prev.key === keyRef.current ? prev : { hidden, key: keyRef.current })

    function onScroll(e) {
      const t = e.target
      if (!(t instanceof Element)) return
      const top = t.scrollTop
      const last = lastRef.current
      const delta = last.target === t ? top - last.top : 0
      // Signed distance travelled in the current direction; a turn restarts it.
      const run = delta === 0 ? last.run : (Math.sign(delta) === Math.sign(last.run) ? last.run + delta : delta)
      lastRef.current = { target: t, top, run }
      if (!enabledRef.current) return

      const atEnd = top + t.clientHeight >= t.scrollHeight - END_SLACK_PX
      if (atEnd) setHidden(false)
      else if (run >= DOWN_RUN_PX && top > HIDE_AFTER_PX) setHidden(true)
      else if (run <= -UP_RUN_PX) setHidden(false)
    }

    el.addEventListener('scroll', onScroll, true)
    return () => el.removeEventListener('scroll', onScroll, true)
  }, [ref])

  return enabled && hiddenOn.hidden && hiddenOn.key === resetKey
}
