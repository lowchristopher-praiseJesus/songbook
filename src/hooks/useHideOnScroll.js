import { useState, useEffect, useRef } from 'react'

const HIDE_AFTER_PX = 40 // stay shown while the reader is still near the top
// Net distance scrolled before the bar reacts, kept as a running total rather
// than per event: auto-scroll and slow finger drags move only a pixel or two
// per scroll event, and a finger dragging up while auto-scroll pushes down
// flips direction every frame. The total is clamped to this range, so a long
// scroll one way never takes long to undo.
const DOWN_RUN_PX = 12
const UP_RUN_PX = 12
// After the reader scrolls up to bring the bar back, keep it up this long even
// if the page moves down again (auto-scroll is still running), so there is
// time to reach the Scroll button and stop it.
const REVEAL_HOLD_MS = 4000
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
  const lastRef = useRef({ target: null, top: 0, run: 0, revealedAt: -Infinity })
  const enabledRef = useRef(enabled)
  const keyRef = useRef(resetKey)
  useEffect(() => { enabledRef.current = enabled }, [enabled])
  useEffect(() => {
    keyRef.current = resetKey
    lastRef.current = { target: null, top: 0, run: 0, revealedAt: -Infinity }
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
      const run = Math.max(-UP_RUN_PX, Math.min(DOWN_RUN_PX, last.run + delta))
      lastRef.current = { ...last, target: t, top, run }
      if (!enabledRef.current) return

      const atEnd = top + t.clientHeight >= t.scrollHeight - END_SLACK_PX
      const now = Date.now()
      if (atEnd) setHidden(false)
      else if (run <= -UP_RUN_PX) {
        lastRef.current.revealedAt = now
        setHidden(false)
      } else if (run >= DOWN_RUN_PX && top > HIDE_AFTER_PX && now - last.revealedAt >= REVEAL_HOLD_MS) {
        setHidden(true)
      }
    }

    el.addEventListener('scroll', onScroll, true)
    return () => el.removeEventListener('scroll', onScroll, true)
  }, [ref])

  return enabled && hiddenOn.hidden && hiddenOn.key === resetKey
}
