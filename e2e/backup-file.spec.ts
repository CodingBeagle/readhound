import { writeFile } from 'node:fs/promises'

import type { Page } from '@playwright/test'

import { expect, test } from './fixtures.ts'

/** The save picker hands out a file in the origin private file system, which Chromium can write without asking. */
async function stubSavePicker(page: Page) {
  await page.addInitScript(`
    window.showSaveFilePicker = async () => (await navigator.storage.getDirectory()).getFileHandle('readhound-backup.json', { create: true })
  `)
}

const readBackupFile = (page: Page) =>
  page.evaluate<string>(`(async () => {
    const dir = await navigator.storage.getDirectory()
    const file = await (await dir.getFileHandle('readhound-backup.json')).getFile()
    return file.text()
  })()`)

async function addBook(page: Page, title: string) {
  await page.goto('/add/manual')
  await page.getByLabel('Title', { exact: true }).fill(title)
  await page.getByLabel('Author').fill('Johannes V. Jensen')
  await page.getByRole('button', { name: /Save|Add/ }).last().click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
}

const titles = (json: string) => (JSON.parse(json) as { data: { editions: { title: string }[] } }).data.editions.map((e) => e.title).sort()

test('the backup file is kept up to date and brings the library back', async ({ page }, testInfo) => {
  await stubSavePicker(page)
  await addBook(page, 'Kongens Fald')

  await page.goto('/profile?tab=data')
  await page.getByRole('button', { name: 'Choose a backup file' }).click()
  await expect(page.getByText('Backup file saved.')).toBeVisible()
  await expect(page.getByText('Keeping readhound-backup.json up to date.')).toBeVisible()
  expect(titles(await readBackupFile(page))).toEqual(['Kongens Fald'])
  // A save to the file counts as a backup.
  await expect(page.getByText(/^Last backup:/)).toBeVisible()

  // A change is written to the file by itself.
  await addBook(page, 'Himmerlandshistorier')
  await expect.poll(async () => titles(await readBackupFile(page)), { timeout: 10_000 }).toEqual(['Himmerlandshistorier', 'Kongens Fald'])

  // The browser clears the library; the file outside it still has everything.
  const file = testInfo.outputPath('backup.json')
  await writeFile(file, await readBackupFile(page))
  await page.goto('/welcome/')
  await page.evaluate(
    `new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase('readhound')
      request.onsuccess = resolve
      request.onerror = () => reject(request.error)
    })`,
  )
  await page.goto('/profile?tab=data')
  await page.getByLabel('Import backup').setInputFiles(file)
  await page.getByRole('button', { name: 'Replace and import' }).click()
  await expect(page.getByText('Backup imported.')).toBeVisible()
  await page.goto('/library')
  await expect(page.getByText('Kongens Fald')).toBeVisible()
  await expect(page.getByText('Himmerlandshistorier')).toBeVisible()
})

test('Stop leaves the file alone and offers to choose one again', async ({ page }) => {
  await stubSavePicker(page)
  await page.goto('/profile?tab=data')
  await page.getByRole('button', { name: 'Choose a backup file' }).click()
  await expect(page.getByText('Backup file saved.')).toBeVisible()
  await expect(page.getByText('Keeping readhound-backup.json up to date.')).toBeVisible()
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(page.getByText('Readhound no longer updates the file. The file itself is kept.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Choose a backup file' })).toBeVisible()
})

test('when the browser wants permission again, a banner asks for one tap', async ({ page }) => {
  await stubSavePicker(page)
  // Writing is allowed until the test says otherwise; asking again (a tap) allows it.
  await page.addInitScript(`
    window.__filePermission = 'granted'
    FileSystemHandle.prototype.queryPermission = async () => window.__filePermission
    FileSystemHandle.prototype.requestPermission = async () => (window.__filePermission = 'granted')
  `)
  await page.goto('/profile?tab=data')
  await page.getByRole('button', { name: 'Choose a backup file' }).click()
  await expect(page.getByText('Backup file saved.')).toBeVisible()

  await page.evaluate(`window.__filePermission = 'prompt'`)
  await page.getByRole('tab', { name: 'Goals' }).click()
  await page.getByLabel('Pages per week').fill('150')
  await page.getByLabel('Pages per week').press('Enter')
  const banner = page.getByRole('status').filter({ hasText: 'Your backup file has new changes to save.' })
  await expect(banner).toBeVisible({ timeout: 10_000 })
  await banner.getByRole('button', { name: 'Save' }).click()
  await expect(banner).toBeHidden()
  expect(await readBackupFile(page)).toContain('weeklyPagesGoal')
})
