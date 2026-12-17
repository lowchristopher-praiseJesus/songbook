export function ToastContainer({ toasts, onDismiss }) {
  return (
    <div
      className="fixed bottom-[calc(88px+env(safe-area-inset-bottom,0px))] md:bottom-4 right-4 left-4 md:left-auto z-50 flex flex-col items-end gap-2 pointer-events-none"
      role="status"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map(t => (
        <div
          key={t.id}
          role={t.type === 'error' ? 'alert' : 'status'}
          className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg text-white text-sm max-w-sm
            ${t.type === 'error' ? 'bg-red-600' : 'bg-green-600'}`}
        >
          <span>{t.message}</span>
          {t.action && (
            <button
              type="button"
              onClick={() => { t.action.onClick(); onDismiss?.(t.id) }}
              className="-my-1.5 -mr-2 h-9 px-3 rounded-md bg-white/20 hover:bg-white/30 font-semibold focus:outline-none focus:ring-2 focus:ring-white cursor-pointer"
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
