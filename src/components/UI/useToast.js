import { useState, useCallback, useEffect, useRef } from 'react'

export function useToast() {
  const [toasts, setToasts] = useState([])
  const timersRef = useRef({})

  // Clear all timers on unmount
  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach(clearTimeout)
    }
  }, [])

  const dismissToast = useCallback((id) => {
    clearTimeout(timersRef.current[id])
    delete timersRef.current[id]
    setToasts(t => t.filter(x => x.id !== id))
  }, [])

  // options.action = { label, onClick } adds a button (e.g. Undo); such a
  // toast stays up longer so there is time to reach it.
  const addToast = useCallback((message, type = 'error', options = {}) => {
    const id = Date.now()
    const action = options.action ?? null
    setToasts(t => [...t, { id, message, type, action }])
    timersRef.current[id] = setTimeout(() => {
      setToasts(t => t.filter(x => x.id !== id))
      delete timersRef.current[id]
    }, action ? 7000 : 4000)
  }, [])

  return { toasts, addToast, dismissToast }
}
