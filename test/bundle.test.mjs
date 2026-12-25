// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
const raw = readFileSync('0.8/ComixToPlus/source.js','utf8')
const manifest = JSON.parse(readFileSync('0.8/versioning.json','utf8')).sources[0]
function row(id, number, group, volume) {
  return {id, number, group: group ? {name:group} : null, volume, language:'en', createdAtFormatted:'1d'}
}
const first = [row(8,4), row(6,3), row(7,3,'First Team',1), row(4,2)]
const second = [row(5,2,'First Team',1), row(3,1,'Other Team',1), row(2,1,'First Team',1), row(1,1)]
const fakeState = () => {
  const data = new Map()
  return {data, store: async (k,v) => { if (v == null) data.delete(k); else data.set(k,v) }, retrieve: async k => data.get(k)}
}
function load(fixtures = false) {
  const state = fakeState(), calls = [], native = []
  const app = new Proxy({
    createRequestManager: obj => ({ ...obj, schedule: () => { throw Error('Unexpected network access') } }),
    createSourceStateManager: () => state,
    createChapter: row => { native.push(row.id); return Object.freeze(row) }
  },{get:(receiver, name) => receiver[name] || (x => x)})
  const context = {App:app, mockResponse:async (rm,url) => {
    calls.push(url)
    if (url.includes('/chapters?')) return {items: url.includes('page=1&') ? first : second, meta:{lastPage:2}}
    if (url.includes('/chapters/')) return {pages:{baseUrl:'https://example.invalid/', items:[{url:'a.png'}]}}
    throw Error('Unexpected fixture')
  }}
  // In-memory test double only. The published file contains no mocks.
  let script = raw
  if (fixtures) {
    const start = raw.indexOf('async getChapters(mangaId)')
    const end = raw.indexOf('async getHomePageSections(',start)
    assert.ok(start>0 && end>start)
    script = raw.slice(0,start) + raw.slice(start,end).replaceAll('fetchSigned(', 'mockResponse(') + raw.slice(end)
  }
  vm.runInNewContext(script, context,{timeout:2000,codeGeneration:{strings:false,wasm:false}})
  const source = new context.Sources[manifest.id]()
  source.fetchTimed = async () => ({title:'Book 1'})
  return { source, state, calls, native, exported:context.Sources }
}

const find = (items,label) => {
  const item = items.find(e=>e.label===label)
  assert.ok(item, 'Missing UI control ' + label)
  return item
}
const navRows = async nav => {
  const sections = await nav.form.sections()
  return (await Promise.all(sections.map(s=>s.rows()))).flat()
}
const ids = arr => Array.from(arr,x=>x.id)
test('the unmodified install bundle advertises the same source as the manifest',async () => {
  const { exported, source } = load()
  assert.deepEqual(Object.keys(exported),['ComixToPlus','ComixToPlusInfo'])
  const info = exported[manifest.id + 'Info']
  for (const field of ['version','icon','intents','name','author','contentRating','websiteBaseURL']) assert.equal(info[field],manifest[field])
  assert.equal(info.authorWebsite,manifest.website)
  assert.equal(info.description,manifest.desc)
  assert.match(manifest.id,/^[a-zA-Z0-9]+$/)
  const menu = await (await source.getSourceMenu()).rows()
  const controls = await navRows(find(menu,'Chapter Versions'))
  for (const name of ['Match Missing Volumes','Follow Last Read Scanlator','Remove Duplicate Chapters','One Version Only']) {
    assert.equal(await find(controls,name).value.get(),true)
  }
  const empty = await navRows(find(controls,'Series Preferences'))
  assert.ok(find(empty,'No series yet'))
})
test('published code contains no upstream diagnostic reporter or test hooks',()=>{
  assert.doesNotMatch(raw,/telemetry|x-tel-key|hashPath\(|getRM2\(|mockResponse|example\.invalid/i)
  assert.match(raw,/function emit\(\) \{\}/)
})
test('merged batches, missing volumes, priority pickers, refresh, overrides, fallback and reset',async () => {
  const {source,native,calls,state} = load(true)
  const menu = await (await source.getSourceMenu()).rows()
  const controls = await navRows(find(menu,'Chapter Versions'))
  const read = async () => ids(await source.getChapters('book1'))
  await source.getMangaDetails('book1')
  assert.deepEqual(await read(),['8','7','5','2'])
  assert.deepEqual(native,['8','7','5','2'])
  assert.equal(calls.length,2)
  const series = await navRows(find(controls,'Series Preferences'))
  const choices = await navRows(find(series,'Book 1'))
  const firstPick = find(choices,'First choice')
  const labels = await Promise.all(firstPick.options.map(firstPick.labelResolver))
  assert.deepEqual(labels,['Automatic','First Team','Other Team','Ungrouped'])
  await firstPick.value.set(['2'])
  assert.equal((await firstPick.value.get())[0],'2')
  await find(choices,'Second choice').value.set(['1'])
  await find(controls,'Global Priority').value.set('Ungrouped > First Team')
  assert.deepEqual(await read(),['8','7','5','3'])
  await find(choices,'Show All Versions').value.set(true)
  assert.equal((await read()).length,8)
  const details = await source.getChapterDetails('book1','2')
  assert.equal(details.pages[0],'https://example.invalid/a.png')
  await find(choices,'Show All Versions').value.set(false)
  await firstPick.value.set(['0'])
  await find(choices,'Second choice').value.set(['0'])
  await find(controls,'Global Priority').value.set('')
  assert.deepEqual(await read(),['8','7','5','2'])
  await find(menu,'Reset All Settings to Default').onTap()
  assert.equal(Array.from(state.data.keys()).filter(k=>k.startsWith('comixtoplus.')).length,0)
})
test('existing extension filters run before selection and cannot leak blocked groups',async()=>{
  const {source,state} = load(true)
  await state.store('uploaders_toggled',true)
  await state.store('uploaders',['First Team'])
  assert.deepEqual(ids(await source.getChapters('book1')),['8','6','4','3'])
  await state.store('uploaders_whitelisted',true)
  assert.deepEqual(ids(await source.getChapters('book1')),['7','5','2'])
})
