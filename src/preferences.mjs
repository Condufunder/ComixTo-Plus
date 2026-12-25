// SPDX-License-Identifier: GPL-3.0-only
import { chooseChapters, groupName, language, normalized } from './chapters.mjs'

// All chapter decisions and preferences live in this extension's Paperback state.
// Serialize updates so parallel series refreshes do not replace one another.
export function createPreferences() {
  const prefix = 'comixtoplus.v1.'
  const keys = ['one', 'dedupe', 'bridge', 'follow', 'order']
  const recentLimit = 24
  const lastLimit = 128
  let pending = Promise.resolve()
  function queued(fn) {
    const next = pending.then(fn)
    pending = next.catch(() => {})
    return next
  }
  async function read(state, key, fallback) {
    try {
      const raw = await state.retrieve(prefix + key)
      if (raw == null) return fallback
      const value = JSON.parse(raw)
      if (Array.isArray(fallback)) return Array.isArray(value) ? value : fallback
      return typeof value === typeof fallback ? value : fallback
    } catch (_) {
      return fallback
    }
  }
  const write = (state, key, value) =>
    state.store(prefix + key, value == null ? null : JSON.stringify(value))
  const flag = (state, name) => read(state, name, name === 'order' ? '' : true)
  const byId = (list, id) => list.find(item => item.id === String(id))
  const getRecent = state => read(state, 'recent', [])
  const getRules = state => read(state, 'rules', [])
  const getRule = async (state, id) =>
    byId(await getRules(state), id) || { id: String(id), picks: ['', '', ''], all: false }

  async function updateRecent(state, id, patch) {
    const list = await getRecent(state)
    const row = byId(list, id) || { id: String(id), title: '', groups: [] }
    const next = [{ ...row, ...patch }, ...list.filter(r => r.id !== row.id)]
    for (const old of next.slice(recentLimit)) await write(state, 'index.' + old.id, null)
    await write(state, 'recent', next.slice(0, recentLimit))
  }

  function editRule(state, id, edit) {
    return queued(async () => {
      const rules = await getRules(state)
      const row = byId(rules, id) || { id: String(id), picks: ['', '', ''], all: false }
      edit(row)
      const updated = rules.filter(r => r.id !== row.id)
      if (row.all || row.picks.some(Boolean)) updated.push(row)
      await write(state, 'rules', updated)
    })
  }
  const set = (state, key, value) => queued(async () => {
    if (!keys.includes(key)) throw new Error('Unknown setting')
    await write(state, key, value)
    if (key === 'follow' && !value) {
      await write(state, 'last', null)
      for (const item of await getRecent(state)) await write(state, 'index.' + item.id, null)
    }
  })
  const reset = state => queued(async () => {
    const list = await getRecent(state)
    for (const entry of list) await write(state, 'index.' + entry.id, null)
    for (const key of [...keys, 'last', 'rules', 'recent']) await write(state, key, null)
  })
  const noteTitle = (state, id, title) => {
    if (!title) return Promise.resolve()
    return queued(() => updateRecent(state, id, { title: String(title) })).catch(() => {})
  }

  function select(state, id, rows) {
    return queued(async () => {
      const [one, dedupe, bridge, follow, order, rule, last] = await Promise.all([
        ...keys.map(k => flag(state, k)), getRule(state, id), read(state, 'last', [])
      ])
      const names = new Map()
      for (const row of rows) names.set(normalized(row.group), groupName(row.group))
      const priority = [...rule.picks.filter(Boolean), ...order.split(/[>\n]/).map(s => s.trim()).filter(Boolean)]
      const chosen = chooseChapters(rows, {
        one, dedupe, bridge, follow, all: rule.all, priority,
        last: last.filter(item => item.id === String(id)).map(item => [item.lang, item.group])
      })
      // Store only returned chapter IDs and small integer indexes. Never cache pages.
      // Reading still works if the host refuses a state write.
      try {
        await updateRecent(state, id, { groups: Array.from(names.values()).sort() })
        if (follow) {
          const pairs = []
          const codes = new Map()
          const entries = chosen.map(c => {
            const pair = [language(c.langCode), groupName(c.group)]
            const code = JSON.stringify(pair)
            if (!codes.has(code)) { codes.set(code, pairs.length); pairs.push(pair) }
            return [String(c.id), codes.get(code)]
          })
          await write(state, 'index.' + id, [pairs, entries])
        }
      } catch (_) {}
      return chosen
    })
  }

  // Paperback 0.8 reports a chapter details request, not reading progress.
  // Do not infer the group from the most recently opened series.
  function noteChapter(state, id, chapterId) {
    return queued(async () => {
      if (!(await flag(state, 'follow'))) return
      const [pairs, entries] = await read(state, 'index.' + id, [])
      if (!Array.isArray(entries) || !Array.isArray(pairs)) return
      const match = entries.find(entry => entry[0] === String(chapterId))
      if (!match || !pairs[match[1]]) return
      const [lang, group] = pairs[match[1]]
      const last = await read(state, 'last', [])
      const updated = last.filter(row => row.id !== String(id) || row.lang !== lang)
      updated.unshift({ id: String(id), lang, group })
      await write(state, 'last', updated.slice(0, lastLimit))
    }).catch(() => {})
  }

  return { flag, set, reset, noteTitle, select, noteChapter, getRecent, getRule, editRule }
}
