import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
const html = readFileSync('0.8/index.html','utf8')
const manifest = JSON.parse(readFileSync('0.8/versioning.json','utf8')).sources[0]
test('install button, manual input, manifest and icon have matching locations', () => {
  const target = html.match(/href="(paperback:[^"]+)"/)[1].replaceAll('&amp;', '&')
  const url = new URL(target)
  assert.equal(url.protocol,'paperback:')
  assert.equal(url.hostname.toLowerCase(),'addrepo')
  assert.equal(url.searchParams.get('displayName'),manifest.name)
  assert.equal(url.searchParams.get('url'),'https://condufunder.github.io/ComixTo-Plus/0.8')
  assert.ok(html.includes('value="' + url.searchParams.get('url') + '"'))
  assert.ok(html.includes('Version ' + manifest.version))
  const icon = manifest.id + '/includes/' + manifest.icon
  assert.ok(html.includes('src="./' + icon + '"'))
  const png = readFileSync('0.8/' + icon)
  assert.equal(png.subarray(1,4).toString(),'PNG')
  assert.equal(png.readUInt32BE(16),256)
  assert.equal(png.readUInt32BE(20),256)
})
test('copy action copies a base URL and handles clipboard denial without network access',async () => {
  const script = html.split('<script>')[1].split('</script>')[0]
  let click, copied, fallback
  const input = {value:'base',focus(){},select(){},setSelectionRange(a,b){fallback=[a,b]}}
  const button = {addEventListener(name,fn){assert.equal(name,'click');click=fn}}
  const navigator = {clipboard:{writeText: async v=>{copied=v}}}
  vm.runInNewContext(script,{document:{getElementById:id=>id==='url'?input:button},navigator,setTimeout(){}})
  await click()
  assert.equal(copied,input.value)
  assert.equal(button.textContent,'Copied')
  navigator.clipboard = null
  await click()
  assert.deepEqual(fallback,[0,4])
})
