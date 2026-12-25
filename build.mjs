// SPDX-License-Identifier: GPL-3.0-only
// Build a separate 0.8 extension from a pinned, unmodified ComixTo distribution.
// All changes are guarded by the input digest and exact, single-use anchors.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { Script } from 'node:vm'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))

const pinned = 'db6f52604ab2d86a4c68da77aca4c67e23ccdac4'
const remote = 'https://raw.githubusercontent.com/acepilot147/pb-extensions/' + pinned + '/0.8/ComixTo/source.js'
const digest = 'ff0d437dd5eddc6cbe53d7db69bd93f14388101c071ebdad6aa11cb0bc70f7d9'
const pkg = JSON.parse(await readFile('package.json', 'utf8'))
const id = 'ComixToPlus'
const site = 'https://github.com/Condufunder/ComixTo-Plus'
const desc = 'One release per chapter, preferred groups, automatic fallback and per-series choices. Based on ComixTo by acepilot147 and AthK.'
const manifest = {
  buildTime: '2026-12-25T09:24:46.514Z',
  sources: [{
    id, name: 'ComixTo Plus', author: 'Condufunder', desc, website: site,
    contentRating: 'EVERYONE', version: pkg.version, icon: 'icon-plus.png',
    tags: [{text:'English', type:'info'}], websiteBaseURL: 'https://comix.li', intents:53
  }],
  builtWith: {toolchain:'0.8.7',types:'0.8.7'}
}

async function input() {
  if (process.argv[2]) return readFile(process.argv[2], 'utf8')
  const response = await fetch(remote, {signal: AbortSignal.timeout(30000)})
  if (!response.ok) throw Error('Upstream HTTP ' + response.status)
  return response.text()
}
let source = await input()
if (createHash('sha256').update(source).digest('hex') !== digest) throw Error('Unexpected upstream file')
function once(anchor, replacement) {
  const i = source.indexOf(anchor)
  if (i < 0 || i !== source.lastIndexOf(anchor)) throw Error('Missing or ambiguous anchor: ' + anchor.slice(0,80))
  source = source.slice(0, i) + replacement + source.slice(i + anchor.length)
}
function region(start, stop, replacement) {
  const i = source.indexOf(start), j = source.indexOf(stop, i + start.length)
  if (i < 0 || j < i) throw Error('Missing block: ' + start)
  once(source.slice(i,j), replacement)
}
const modules = []
for (const name of ['chapters','preferences','menu']) {
  const text = await readFile('src/' + name + '.mjs', 'utf8')
  modules.push(text.replace(/^import .+$/gm,'').replace(/^export function /gm,'function '))
}
const plus = [
  '  const chapterPlus = (() => {',
  ...modules,
  'const prefs = createPreferences()',
  'return { ...prefs, menu: state => chapterMenu(App, keepAlive, prefs, state) }',
  '  })()',''
].join('\n')

// No upstream diagnostic endpoint, API token or event body in the install file.
region('  // src/ComixTo/Telemetry.ts', '  // src/ComixTo/UserErrors.ts',
       '  // No outbound request reports in Plus.\n  function emit() {}\n\n')
once('    ComixTo: () => ComixTo,\n    ComixToInfo: () => ComixToInfo',
     '    ComixToPlus: () => ComixTo,\n    ComixToPlusInfo: () => ComixToInfo')
region('  var ComixToInfo = {', '    contentRating: import_types.ContentRating.', plus + [
  '  var ComixToInfo = {',
  '    version: ' + JSON.stringify(pkg.version) + ',',
  '    name: "ComixTo Plus",',
  '    icon: "icon-plus.png",',
  '    author: "Condufunder",',
  '    authorWebsite: ' + JSON.stringify(site) + ',',
  '    description: ' + JSON.stringify(desc) + ',',''
].join('\n'))

once('          groupSettings(this.stateManager),', '          chapterPlus.menu(this.stateManager),\n          groupSettings(this.stateManager),')
once('        await stateManager.store("trending_limit", null);',
     '        await chapterPlus.reset(stateManager);\n        await stateManager.store("trending_limit", null);')
once('      return this.parser.parseMangaDetails(result, mangaId);',
     '      await chapterPlus.noteTitle(this.stateManager, mangaId, result.title);\n      return this.parser.parseMangaDetails(result, mangaId);')

// Keep the original filters, combine all pages, and create native objects only for the winners.
once('          App.createChapter({\n            id: chap.id.toString(),',
     '          ({\n            id: chap.id.toString(),')
once('      return parsed;\n    }\n    async getChapterDetails(mangaId, chapterId) {',
     '      const chosen = await chapterPlus.select(this.stateManager, mangaId, parsed);\n' +
     '      return chosen.map(row => App.createChapter(row));\n    }\n    async getChapterDetails(mangaId, chapterId) {')
once('      return this.parser.parseChapterDetails(result, mangaId, chapterId);',
     '      const details = this.parser.parseChapterDetails(result, mangaId, chapterId);\n' +
     '      if (result.pages?.items?.length) await chapterPlus.noteChapter(this.stateManager, mangaId, chapterId);\n' +
     '      return details;')
source = '// ComixTo Plus ' + pkg.version + ' | GPL-3.0 | Modified 2026-12-25 for Condufunder\n' +
  '// Based on ComixTo 1.9.36 by acepilot147 and AthK. See LICENSE and README.md for sources.\n' + source
if (/telemetry[._-]|x-tel-key|TELEMETRY_KEY/i.test(source)) throw Error('Diagnostics still present')
new Script(source, { filename: 'source.js' })
await mkdir('0.8/' + id + '/includes', { recursive: true })
await writeFile('0.8/' + id + '/source.js', source)
await writeFile('0.8/versioning.json', JSON.stringify(manifest,null,2) + '\n')
console.log('Built ' + id + ' v' + pkg.version)
