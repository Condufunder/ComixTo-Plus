import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseChapters } from '../src/chapters.mjs'

const ch = (id, chapNum, group = '', volume, langCode = 'en', name = '') =>
  ({ id: String(id), chapNum, group, volume, langCode, name: name || 'Chapter ' + chapNum })
const ids = (rows, opts) => chooseChapters(rows, opts).map(c => c.id)
const examples = [
  ch(8,4), ch(7,3,'First Team',1), ch(6,3),
  ch(4,2), ch(5,2,'First Team',1), ch(1,1), ch(2,1,'First Team',1)
]
test('one row per chapter, missing volume, both upload orders and the first available fallback', () => {
  assert.deepEqual(ids(examples), ['8','7','5','2'])
})
test('order by explicit preference, use a backup for gaps, then return to the preferred group', () => {
  const rows = [ch(1,3,'B'),ch(2,3,'A'),ch(3,2,'B'),ch(4,2,'C'),ch(5,1,'A'),ch(6,1,'B')]
  assert.deepEqual(ids(rows,{priority:[' a ','B'], last:[['en','C']]}), ['2','3','5'])
  assert.equal(ids(rows,{priority:['B','A']}).join(','),'1,3,6')
})
test('normalize group case and spacing, keep punctuation and non-Latin names', () => {
  const rows = [ch(9,1,'Blue Team 2'),ch(10,1,'Blue   TEAM'),ch(11,1,'青')]
  assert.deepEqual(ids(rows,{priority:['blue team']}), ['10'])
  assert.deepEqual(ids(rows,{priority:['青']}), ['11'])
})
test('use a remembered group per language only when enabled, behind ranked teams', () => {
  const rows = [ch(1,1,'A'),ch(2,1,'B'),ch(3,1,'A',1,'fr'),ch(4,1,'B',1,'fr')]
  const last = [['en','B'],['fr','A']]
  assert.deepEqual(ids(rows,{last}), ['2','3'])
  assert.deepEqual(ids(rows,{last,follow:false,priority:['A']}), ['1','3'])
  assert.deepEqual(ids(rows,{last,priority:['B']}), ['2','4'])
})
test('preserve different known volumes and an ambiguous unlabelled chapter, and allow strict volume matching', () => {
  const rows = [ch(1,1,'A',1),ch(2,1,'B',2),ch(3,1,'C'),ch(4,1,'D','01')]
  assert.deepEqual(ids(rows,{priority:['A']}),['1','2','3'])
  assert.equal(ids(examples,{bridge:false}).length,7)
})
test('keep decimals, zero, missing numbers and distinct non-numeric extras', () => {
  const rows = [ch(1,0),ch(2,1),ch(3,1.5),ch(4,'1.50','Team'), ch(5,1.51),
    ch(6,null),ch(7,''),ch(8,'Extra'),ch(9,undefined),ch(10,'Extra'),ch(11,'01.000','Team')]
  assert.deepEqual(ids(rows),['1','11','4','5','6','7','8','9','10'])
})
test('the same ID is never repeated, and separate switches can reveal alternative uploads', () => {
  const rows = [ch(1,1,'A'),ch(1,1,'A'),ch(2,1,'A'),ch(4,1,'B')]
  assert.equal(ids(rows).length,1)
  assert.equal(ids(rows,{one:false}).length,2)
  assert.deepEqual(ids(rows,{one:false,dedupe:false}),['1','2','4'])
  assert.deepEqual(ids(rows,{all:true}),['1','2','4'])
})
test('untagged translation can be explicitly preferred and remains eligible as a fallback', () => {
  assert.deepEqual(ids(examples,{priority:['Ungrouped']}),['8','6','4','1'])
})
test('ties are stable across updates, chapter order follows first appearance, and inputs are not changed', () => {
  const first = Object.freeze(ch(9,8,'A')), second = Object.freeze(ch(11,8,'A'))
  const ordered = Object.freeze([first, ch(13,7), second])
  assert.equal(ids(ordered)[0],ids([second,first])[0])
  assert.deepEqual(ids(ordered).slice(1),['13'])
  assert.deepEqual(ids([]),[])
})
