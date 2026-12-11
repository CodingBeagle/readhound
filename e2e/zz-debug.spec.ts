import { test } from './fixtures.ts'

test('debug the backup file flow', async ({ page, browser }) => {
  console.log('[ver]', browser.version())
  page.on('console', (m) => console.log('[page]', m.type(), m.text().slice(0, 300)))
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)))
  page.on('crash', () => console.log('[page] CRASHED'))
  page.on('close', () => console.log('[page] CLOSED'))
  await page.addInitScript(`
    console.log('init: native picker ' + typeof window.showSaveFilePicker)
    window.showSaveFilePicker = async () => { console.log('stub picker called'); const h = await (await navigator.storage.getDirectory()).getFileHandle('readhound-backup.json', { create: true }); console.log('stub got handle'); return h }
    const rq = FileSystemHandle.prototype.requestPermission
    FileSystemHandle.prototype.requestPermission = async function (d) { console.log('requestPermission'); const r = await rq.call(this, d); console.log('requestPermission -> ' + r); return r }
    const cw = FileSystemFileHandle.prototype.createWritable
    FileSystemFileHandle.prototype.createWritable = async function (o) { console.log('createWritable'); const w = await cw.call(this, o); console.log('createWritable ok'); return w }
  `)
  await page.goto('/profile?tab=data')
  await page.getByRole('button', { name: 'Choose a backup file' }).click()
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r, 500))
    try {
      console.log('[poll]', i, await page.evaluate(`document.body.innerText.includes('Backup file saved.')`))
    } catch (e) {
      console.log('[poll]', i, 'FAILED', String(e).slice(0, 200))
      return
    }
  }
})
