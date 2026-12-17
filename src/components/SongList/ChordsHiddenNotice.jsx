// Tells the reader why a song shows no chords (and no key or capo controls).
// With onShowChords the reader hid them in Settings and can bring them back
// here; without it the song came from a lyrics-only share link, the sender's
// choice, so the note only explains.
export function ChordsHiddenNotice({ onShowChords = null, className = '' }) {
  return (
    <div
      data-chords-hidden-notice
      className={`flex items-center gap-2.5 min-h-[44px] py-1.5 pl-3 pr-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 ${className}`}
    >
      <svg className="w-[18px] h-[18px] shrink-0 text-gray-500 dark:text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /><path d="M3 3l18 18" />
      </svg>
      <span className="flex-1 text-sm leading-snug text-gray-700 dark:text-gray-300">
        {onShowChords ? 'Chords hidden' : 'Lyrics-only copy from the sender'}
      </span>
      {onShowChords && (
        <button
          type="button"
          onClick={onShowChords}
          className="shrink-0 h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-400 cursor-pointer"
        >
          Show chords
        </button>
      )}
    </div>
  )
}
