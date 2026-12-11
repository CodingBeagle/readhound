import { test } from './fixtures.ts'

test('debug file handles', async ({ page }) => {
  page.on('console', (m) => console.log('[page]', m.text()))
  page.on('crash', () => console.log('[page] CRASHED'))
  page.on('close', () => console.log('[page] CLOSED'))
  await page.goto('/welcome/')
  for (const step of ['opfs', 'write', 'idb']) {
    try {
      const r = await page.evaluate(`(async () => {
        const dir = await navigator.storage.getDirectory()
        const h = await dir.getFileHandle('x.json', { create: true })
        if ('${step}' === 'opfs') return 'got ' + h.name + ' q=' + (h.queryPermission ? await h.queryPermission({mode:'readwrite'}) : 'none')
        if ('${step}' === 'write') { const w = await h.createWritable(); await w.write('hi'); await w.close(); return 'wrote ' + (await (await h.getFile()).text()) }
        return await new Promise((res, rej) => { const q = indexedDB.open('dbg', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onsuccess = () => { const tx = q.result.transaction('s', 'readwrite'); tx.objectStore('s').put(h, 'k'); tx.oncomplete = () => res('stored'); tx.onerror = () => rej(String(tx.error)) }; q.onerror = () => rej(String(q.error)) })
      })()`)
      console.log('[step]', step, r)
    } catch (e) {
      console.log('[step]', step, 'FAILED', String(e).slice(0, 300))
      return
    }
  }
})
