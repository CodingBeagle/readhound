import { test } from './fixtures.ts'

test('debug storing and reading file handles', async ({ page, browser }) => {
  console.log('[ver]', browser.version())
  page.on('crash', () => console.log('[page] CRASHED'))
  page.on('close', () => console.log('[page] CLOSED'))
  await page.goto('/welcome/')
  const steps: Record<string, string> = {
    put: `const q = indexedDB.open('dbg', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onsuccess = () => { const tx = q.result.transaction('s', 'readwrite'); tx.objectStore('s').put({ handle: h, name: h.name }, 'k'); tx.oncomplete = () => res('stored'); tx.onerror = () => rej(String(tx.error)) }`,
    get: `const q = indexedDB.open('dbg', 1); q.onsuccess = () => { const r = q.result.transaction('s').objectStore('s').get('k'); r.onsuccess = () => res('read ' + r.result.handle.name + ' ' + r.result.handle.kind); r.onerror = () => rej(String(r.error)) }`,
    clone: `res('cloned ' + structuredClone(h).name)`,
    post: `const c = new MessageChannel(); c.port2.onmessage = (e) => res('posted ' + e.data.name); c.port1.postMessage(h)`,
  }
  for (const [name, body] of Object.entries(steps)) {
    try {
      const r = await page.evaluate(`(async () => {
        const h = await (await navigator.storage.getDirectory()).getFileHandle('x.json', { create: true })
        return await new Promise((res, rej) => { ${body} })
      })()`)
      console.log('[step]', name, r)
    } catch (e) {
      console.log('[step]', name, 'FAILED', String(e).slice(0, 200))
      if (page.isClosed()) return
    }
  }
})
