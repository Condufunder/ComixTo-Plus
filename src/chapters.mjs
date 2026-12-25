// SPDX-License-Identifier: GPL-3.0-only
// Operate on plain chapter records. The Paperback bridge only sees the winners.
export function groupName(value) {
  const name = String(value == null ? '' : value).trim().replace(/\s+/g, ' ')
  return name || 'Ungrouped'
}

export function normalized(value) {
  return groupName(value).normalize('NFKC').toLowerCase()
}

export function language(value) {
  return String(value || 'en').trim().toLowerCase() || 'en'
}

// Normalize decimal strings without floating point rounding or parseInt truncation.
function numberKey(value) {
  if (value == null) return null
  const raw = String(value).trim()
  if (!/^-?\d+(?:\.\d+)?$/.test(raw)) return null
  const parts = raw.replace(/^(-?)0+(?=\d)/, '$1').split('.')
  const fraction = (parts[1] || '').replace(/0+$/, '')
  return fraction ? parts[0] + '.' + fraction : parts[0]
}

function volumeKey(value) {
  const raw = value == null ? '' : String(value).trim().toLowerCase()
  return numberKey(raw) ?? raw
}

function stableId(a, b) {
  a = String(a.id)
  b = String(b.id)
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)
}

export function chooseChapters(records, options = {}) {
  const {
    priority = [], last = [], follow = true, bridge = true,
    one = true, dedupe = true, all = false
  } = options
  const seen = new Set()
  const rows = records.filter(row => {
    if (row.id == null || row.id === '') return true
    const id = String(row.id)
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
  if (all || (!one && !dedupe)) return rows

  const rank = new Map()
  for (const label of priority) {
    if (String(label || '').trim() && !rank.has(normalized(label))) {
      rank.set(normalized(label), rank.size)
    }
  }
  const recent = new Map(last.map(([lang, name]) => [language(lang), normalized(name)]))
  function score(row) {
    const name = normalized(row.group)
    if (rank.has(name)) return rank.get(name)
    if (follow && recent.get(language(row.langCode)) === name) return rank.size
    return rank.size + (String(row.group || '').trim() ? 1 : 2)
  }

  // First collect all explicit volumes, even when they occur on another API page.
  const volumes = new Map()
  const indexed = rows.map((row, index) => {
    const n = numberKey(row.chapNum)
    const key = n == null ? 'extra/' + index : JSON.stringify([language(row.langCode), n])
    const volume = volumeKey(row.volume)
    if (!volumes.has(key)) volumes.set(key, new Set())
    if (volume) volumes.get(key).add(volume)
    return { row, key, volume }
  })

  const winners = new Map()
  for (const { row, key, volume } of indexed) {
    // A single known volume and a missing one can be safely associated for
    // continuous numbering. Multiple explicit volumes remain separate.
    const v = bridge && volumes.get(key).size <= 1 ? '' : volume
    const slot = JSON.stringify([key, v, one ? '' : normalized(row.group)])
    const current = winners.get(slot)
    if (!current || score(row) < score(current) ||
        (score(row) === score(current) && stableId(row, current) < 0)) {
      winners.set(slot, row)
    }
  }
  return Array.from(winners.values())
}
