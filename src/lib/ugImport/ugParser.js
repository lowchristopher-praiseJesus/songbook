import { parseContent } from '../parser/contentParser'
import { detectKeyFromContent } from '../parser/chordUtils'
import { isChordLine, mergeChordAboveLyric, toPureChordLine } from '../parser/chordLineUtils'

// Matches [Verse 1], [Chorus], [Bridge], etc. AND ## Verse, ## Chorus etc.
const SECTION_HEADER_RE = /^\[([^\]]+)\]$|^##\s+(.+)$/

function isSectionHeader(line) {
  return SECTION_HEADER_RE.test(line.trim())
}

function toSectionHeader(line) {
  const trimmed = line.trim()
  const m = trimmed.match(SECTION_HEADER_RE)
  if (!m) return null
  const name = (m[1] ?? m[2]).trim()
  return `{c: ${name}}`
}

function isTabHeader(line) {
  return /^\[Tab\]$/i.test(line.trim())
}

// Lines that signal the UG page footer — everything from here is noise
function isFooterLine(trimmed) {
  return /^PrintCreate/i.test(trimmed) ||
    /^Last update:/i.test(trimmed) ||
    /^Please,?\s+rate/i.test(trimmed) ||
    /^Create correction/i.test(trimmed) ||
    /^Report bad tab/i.test(trimmed)
}

// Slug → Title Case, e.g. "blowin-in-the-wind" → "Blowin In The Wind"
function slugToTitle(slug) {
  return slug
    .replace(/-/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())
}

/**
 * Shared content processing pipeline: section headers → chord-above-lyrics → parseContent.
 * Handles both the markdown-from-Firecrawl path and the wiki_tab.content JSON path.
 */
function processContentLines(text) {
  const rawLines = text.split('\n')
  const contentLines = []
  let inTab = false
  let started = false  // don't collect until first section header or chord line

  for (const line of rawLines) {
    const trimmed = line.trim()

    // Footer markers — stop processing
    if (isFooterLine(trimmed)) break

    // [Tab] header → start skipping tablature
    if (isTabHeader(trimmed)) {
      inTab = true
      continue
    }

    // Section header → end tab-skip, mark content started, convert to {c:}
    if (isSectionHeader(trimmed)) {
      inTab = false
      started = true
      const header = toSectionHeader(trimmed)
      if (header) contentLines.push(header)
      continue
    }

    // Start collecting at first chord line even when no section header precedes it
    if (!started) {
      if (!isChordLine(line)) continue
      started = true
    }

    if (inTab) continue

    // Skip H1 and other markdown headings (metadata already extracted)
    if (trimmed.startsWith('# ')) continue
    if (trimmed.match(/^#{1,6}\s/)) continue

    // Skip capo line (already extracted from metadata)
    if (/^capo[:\s]+\d+/i.test(trimmed)) continue

    contentLines.push(line)
  }

  // Chord-above-lyrics → inline [Chord] conversion
  const processedLines = []
  let i = 0
  while (i < contentLines.length) {
    const line = contentLines[i]

    if (line.startsWith('{c:')) {
      processedLines.push(line)
      i++
      continue
    }

    if (isChordLine(line)) {
      const next = contentLines[i + 1]
      const nextIsContent = next !== undefined && !next.startsWith('{c:')

      if (nextIsContent && !isChordLine(next)) {
        const merged = mergeChordAboveLyric(line, next)
        console.log('[ugParser] chord:', JSON.stringify(line))
        console.log('[ugParser] lyric:', JSON.stringify(next))
        console.log('[ugParser] merged:', JSON.stringify(merged))
        processedLines.push(merged)
        i += 2
      } else {
        console.log('[ugParser] pure chord:', JSON.stringify(line), '| next:', JSON.stringify(next))
        processedLines.push(toPureChordLine(line))
        i++
      }
    } else {
      processedLines.push(line)
      i++
    }
  }

  // Strip trailing noise lines (UG end-of-content markers: bare X/x, backticks, empty)
  while (processedLines.length > 0 && /^[xX`\s]*$/.test(processedLines[processedLines.length - 1])) {
    processedLines.pop()
  }

  return processedLines.join('\n')
}

function makeSong(contentString, meta) {
  return { rawText: contentString, meta, sections: parseContent(contentString) }
}

// ---------------------------------------------------------------------------
// Key parsing helpers
// ---------------------------------------------------------------------------

export const KEY_TO_INDEX = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3,
  E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8,
  Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
}
export const FLAT_KEY_NAMES = new Set(['Db', 'Eb', 'F', 'Ab', 'Bb'])

function parseTonality(tonalityName) {
  if (!tonalityName) return { key: 'C', keyIndex: 0, isMinor: false, usesFlats: false }
  const isMinor = tonalityName.endsWith('m')
  const key = isMinor ? tonalityName.slice(0, -1) : tonalityName
  const keyIndex = KEY_TO_INDEX[key] ?? 0
  const usesFlats = FLAT_KEY_NAMES.has(key)
  return { key, keyIndex, isMinor, usesFlats }
}

// ---------------------------------------------------------------------------
// JSON extraction from store.page_data
// ---------------------------------------------------------------------------

/**
 * Walk the HTML string to find and parse the store.page_data JSON blob.
 * Returns the parsed object, or null if not found / not parseable.
 */
function extractStorePageData(html) {
  const marker = html.indexOf('store.page_data')
  if (marker === -1) return extractJsStorePageData(html)

  const eqPos = html.indexOf('=', marker)
  if (eqPos === -1) return null

  const start = html.indexOf('{', eqPos)
  if (start === -1) return null

  // Walk braces, respecting JSON strings, to find the matching close brace
  let depth = 0
  let inString = false
  let escape = false
  let i = start

  while (i < html.length) {
    const ch = html[i]
    if (escape)                    { escape = false; i++; continue }
    if (ch === '\\' && inString)   { escape = true;  i++; continue }
    if (ch === '"')                { inString = !inString; i++; continue }
    if (!inString) {
      if (ch === '{') depth++
      else if (ch === '}' && --depth === 0) break
    }
    i++
  }

  try {
    return JSON.parse(html.slice(start, i + 1))
  } catch {
    return null
  }
}

const HTML_ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: '\u00a0' }

function decodeHtmlEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : m
    }
    return HTML_ENTITIES[e.toLowerCase()] ?? m
  })
}

/**
 * Current UG pages ship their page data HTML-escaped in
 * <div class="js-store" data-content="…">. Returns store.page.data, or null.
 */
function extractJsStorePageData(html) {
  const m = html.match(/class="js-store"[^>]*?\sdata-content="([^"]*)"/)
  if (!m) return null
  try {
    return JSON.parse(decodeHtmlEntities(m[1]))?.store?.page?.data ?? null
  } catch {
    return null
  }
}

/**
 * Build a song from the parsed store.page_data object.
 * Returns null if the required wiki_tab.content field is absent.
 */
function parseFromStoreData(data, url) {
  const tab = data.tab ?? {}
  const rawContent = data.tab_view?.wiki_tab?.content ?? ''
  if (!rawContent) return null

  const title = (tab.song_name ?? '').trim()
    || slugToTitle(url.split('/').filter(Boolean).pop() ?? '')
    || 'Unknown'
  const artist = (tab.artist_name ?? '').trim()
  const capo = parseInt(tab.capo ?? 0, 10) || 0
  const { key, keyIndex, isMinor, usesFlats } = parseTonality(tab.tonality_name)

  // [tab]...[/tab]: UG wraps chord-and-lyric pairs in these as well as real tablature.
  // Keep the contents when they hold [ch] chords; drop pure tablature.
  // Then strip UG's [ch]Chord[/ch] notation → bare chord tokens for chord-above-lyrics detection.
  const content = rawContent
    .replace(/\[tab\]([\s\S]*?)\[\/tab\]/gi, (_, inner) => (/\[ch\]/i.test(inner) ? inner : ''))
    .replace(/\[ch\]/g, '')
    .replace(/\[\/ch\]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')

  console.log('[ugParser] raw wiki_tab.content (first 800 chars):\n' + content.slice(0, 800))
  const contentString = processContentLines(content)
  return makeSong(contentString, {
    title, artist, key, keyIndex, isMinor, usesFlats, capo, capoAppliesAtDisplay: false,
  })
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Primary entry point. Tries to extract song data from the store.page_data
 * JSON blob in the raw HTML; falls back to markdown parsing if unavailable.
 *
 * @param {{ rawHtml: string, markdown: string }} scraped
 * @param {string} [url]
 */
export function parseUGPage({ rawHtml = '', markdown = '' } = {}, url = '') {
  if (rawHtml) {
    const storeData = extractStorePageData(rawHtml)
    if (storeData) {
      const result = parseFromStoreData(storeData, url)
      if (result) return result
    }
  }
  return parseUGMarkdown(markdown, url)
}

/**
 * Markdown-only parser — kept for fallback and backwards compatibility.
 *
 * @param {string} markdown - Raw markdown from Firecrawl /scrape
 * @param {string} [url]    - UG URL (used for slug fallback)
 */
export function parseUGMarkdown(markdown = '', url = '') {
  const h1Match = markdown.match(/^#\s+(.+?)\s+[Cc]hords\s+by\s+(.+)$/m)
  let title, artist
  if (h1Match) {
    title = h1Match[1].trim()
    // Firecrawl's markdown turns artist names into links: [Name](url)/ [Other](url)
    artist = h1Match[2]
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\s*\/\s*/g, ' / ')
      .trim()
  } else {
    const slug = url.split('/').filter(Boolean).pop() ?? ''
    title = slugToTitle(slug) || 'Unknown'
    artist = ''
  }

  const capoMatch = markdown.match(/capo[:\s]+(\d+)/i)
  const capo = capoMatch ? parseInt(capoMatch[1], 10) : 0

  const keyMatch = markdown.match(/Key:\s*([A-G][#b]?m?)/)
  const contentString = processContentLines(markdown)
  const { key, keyIndex, isMinor, usesFlats } = keyMatch
    ? parseTonality(keyMatch[1])
    : detectKeyFromContent(contentString)

  return makeSong(contentString, {
    title, artist, key, keyIndex, isMinor, usesFlats, capo, capoAppliesAtDisplay: false,
  })
}
