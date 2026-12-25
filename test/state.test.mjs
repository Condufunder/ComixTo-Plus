import test from 'node:test'
import assert from 'node:assert/strict'
import { createPreferences } from '../src/preferences.mjs'

const state = () => {
  const data = new Map()
  return { data, retrieve: async k => data.get(k), store: async (k,v) => {
    if (v == null) data.delete(k)
    else data.set(k, v)
  } }
}
const rows = [{ id:'11', group:'A', chapNum:1 }, { id:'22', group:'B', chapNum:1 }]
test('last opened group is scoped to one series, persists and can be forgotten', async () => {
  const s = state(), p = createPreferences()
  await p.set(s, 'one', false)
  await p.select(s, '1', rows)
  await p.select(s, '2', rows)
  await p.noteChapter(s, '1', 22)
  await p.set(s, 'one', true)
  const fresh = createPreferences()
  assert.equal((await fresh.select(s,'1',rows))[0].group, 'B')
  assert.equal((await fresh.select(s,'2',rows))[0].group, 'A')
  await fresh.noteChapter(s, '1', 'missing')
  assert.equal((await fresh.select(s,'1',rows))[0].group, 'B')
  await fresh.set(s,'follow',false)
  assert.equal((await fresh.select(s,'1',rows))[0].group, 'A')
  await fresh.set(s,'follow',true)
  assert.equal((await fresh.select(s,'1',rows))[0].group, 'A')
})
test('per-title picks and the full-list override survive concurrent refreshes', async () => {
  const p = createPreferences(), s = state()
  await Promise.all([p.noteTitle(s, '1', 'First'),p.select(s,'1',rows),p.noteTitle(s,'2','Other'),p.select(s,'2',rows)])
  const titles = await p.getRecent(s)
  assert.equal(titles.length, 2)
  assert.equal(titles.find(t=>t.id==='1').title, 'First')
  assert.deepEqual(titles[1].groups, ['A','B'])
  await p.set(s, 'order', 'C > B > A')
  await p.editRule(s, '1', r => { r.picks[0] = 'A' })
  assert.equal((await p.select(s,'1',rows))[0].group, 'A')
  assert.equal((await p.select(s,'2',rows))[0].group, 'B')
  await p.editRule(s, '1', r => { r.all = true })
  assert.equal((await p.select(s,'1',rows)).length,2)
  assert.equal((await p.select(s,'2',rows)).length,1)
  await p.reset(s)
  assert.equal(s.data.size,0)
})
test('bounded local indexes, long term choices kept, broken caches fail open', async () => {
  const s = state(), p = createPreferences()
  await p.editRule(s, '0', r => { r.picks[0] = 'B' })
  for (let i=0;i<27;i++) await p.select(s, String(i), rows)
  assert.equal((await p.getRecent(s)).length,24)
  assert.equal([...s.data.keys()].filter(k=>k.includes('.index.')).length,24)
  assert.equal((await p.select(s,'0',rows))[0].group,'B')
  s.store = async () => { throw Error('Read only') }
  assert.equal((await p.select(s,'0',rows)).length,1)
  await p.noteChapter(s, '0', 22)
})
