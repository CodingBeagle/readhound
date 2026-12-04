import { expect, test } from './fixtures.ts'

test.beforeEach(async ({ page }) => {
  // Midday, so the day never rolls over during a run and Zico is awake.
  await page.clock.setFixedTime(new Date('2026-06-10T12:00:00+02:00'))
})

async function addFinishedBook(page: import('@playwright/test').Page, title: string, pages: string, language: string) {
  await page.goto('/add/manual')
  await page.getByLabel('Title', { exact: true }).fill(title)
  await page.getByLabel('Author').fill('Tove Ditlevsen')
  await page.getByLabel('Page count').fill(pages)
  await page.getByLabel('Language').fill(language)
  await page.getByRole('button', { name: /Save|Add/ }).last().click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  const status = page.getByRole('group', { name: 'Status' })
  await status.getByRole('button', { name: 'Finished' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(status.getByRole('button', { name: 'Finished' })).toHaveAttribute('aria-pressed', 'true')
}

test('build a custom challenge with a rule and a checklist item, and earn its badge', async ({ page }) => {
  await addFinishedBook(page, 'Barndom', '112', 'dan')
  await addFinishedBook(page, 'Gift', '184', 'dan')

  // Profile › Goals links to the challenges.
  await page.goto('/profile')
  await page.getByTestId('challenge-summary').click()
  await expect(page.getByRole('heading', { name: 'Reading challenges' })).toBeVisible()
  await page.getByRole('link', { name: 'New challenge' }).click()
  await page.getByRole('link', { name: /Build your own/ }).click()

  await page.getByLabel('Name').fill('Short Danish summer')
  await page.getByRole('radio', { name: 'Sun' }).click()
  await page.getByRole('radio', { name: 'Teal' }).click()
  await page.getByRole('group', { name: 'When' }).getByRole('button', { name: 'This month' }).click()

  // The books task: two Danish books under 150 pages.
  const books = page.getByTestId('edit-task').first()
  await books.getByLabel('How many').fill('2')
  await books.getByRole('combobox', { name: 'Add a rule' }).selectOption('languages')
  await books.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'Danish' }).click()
  await books.getByRole('combobox', { name: 'Add a rule' }).selectOption('pages')
  await books.getByLabel('At least (pages)').fill('')
  await books.getByLabel('At most (pages)').fill('150')

  // A checklist item without text can't be saved.
  await page.getByRole('button', { name: 'Add a checklist item' }).click()
  await page.getByRole('button', { name: 'Start challenge' }).click()
  await expect(page.getByRole('alert')).toHaveText('Every checklist item needs a text.')
  await page.getByTestId('edit-task').nth(1).getByLabel('What to do').fill('Read on the beach')
  await page.getByRole('button', { name: 'Start challenge' }).click()

  // Only Barndom is under 150 pages.
  await expect(page.getByRole('heading', { name: 'Short Danish summer' })).toBeVisible()
  await expect(page.getByTestId('challenge-header')).toHaveAttribute('data-state', 'active')
  const task = page.getByTestId('challenge-task').first()
  await expect(task.getByTestId('challenge-task-progress')).toHaveText('1 / 2')
  await expect(task.getByRole('list', { name: 'Rules' })).toContainText('Danish')
  await expect(task.getByRole('list', { name: 'Rules' })).toContainText('Up to 150 pages')
  await expect(task).toContainText('Counted: Barndom')

  // Loosen the rule to 200 pages: Gift counts too.
  await page.getByRole('link', { name: 'Edit' }).click()
  await page.getByTestId('edit-task').first().getByLabel('At most (pages)').fill('200')
  await page.getByRole('button', { name: 'Save challenge' }).click()
  await expect(task.getByTestId('challenge-task-progress')).toHaveText('2 / 2')
  await expect(page.getByTestId('challenge-tasks-done')).toHaveText('1 of 2 done')

  // Ticking off the checklist item completes the challenge: a toast and a badge.
  await page.getByRole('checkbox', { name: 'Mark “Read on the beach” as done' }).click()
  await expect(page.getByRole('button', { name: /Challenge complete/ })).toBeVisible()
  await expect(page.getByTestId('challenge-header')).toHaveAttribute('data-state', 'complete')
  await expect(page.getByTestId('challenge-header')).toContainText('Completed Jun 10, 2026')

  // The badge shows in the list and on the Achievements screen.
  await page.goto('/challenges')
  await expect(page.getByRole('region', { name: 'Badges earned' }).getByTestId('challenge-card')).toContainText('Short Danish summer')
  await page.goto('/achievements')
  await expect(page.getByTestId('challenge-summary')).toContainText('1 badge earned')

  // And it can be deleted again.
  await page.goto('/challenges')
  await page.getByTestId('challenge-card').first().click()
  await page.getByRole('button', { name: 'Delete challenge' }).click()
  await page.getByRole('button', { name: 'Yes, delete' }).click()
  await expect(page.getByText('No challenges yet.')).toBeVisible()
})

test('start a ready-made challenge and follow it on Home', async ({ page }) => {
  await addFinishedBook(page, 'Barndom', '112', 'dan')
  await page.goto('/challenges/new')
  await page.getByRole('link', { name: /Quick reads month/ }).click()
  await expect(page.getByLabel('Name')).toHaveValue('Quick reads month')
  await expect(page.getByRole('group', { name: 'When' }).getByRole('button', { name: 'This month' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Start challenge' }).click()
  await expect(page.getByTestId('challenge-task-progress')).toHaveText('1 / 3')
  await expect(page.getByTestId('challenge-header')).toContainText('21 days left')

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Home' }).click()
  const home = page.getByTestId('home-challenges')
  await expect(home.getByTestId('challenge-card')).toContainText('Quick reads month')
  await expect(home.getByTestId('challenge-card')).toContainText('1 / 3')
})
