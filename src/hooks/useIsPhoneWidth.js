import { useState, useEffect } from 'react'

// Same breakpoint as Tailwind's `md` and the rest of the app's
// `window.innerWidth < 768` phone checks.
const PHONE_MAX_WIDTH = 768

/** True while the window is phone-width; follows resizes and rotation. */
export function useIsPhoneWidth() {
  const [isPhone, setIsPhone] = useState(() => window.innerWidth < PHONE_MAX_WIDTH)

  useEffect(() => {
    function onResize() { setIsPhone(window.innerWidth < PHONE_MAX_WIDTH) }
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return isPhone
}
