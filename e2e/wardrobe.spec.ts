import { expect, test } from './fixtures.ts'

test('dress Zico from his wardrobe, and the seasons still win', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-20T12:00:00'))
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Start demo mode' }).click()
  await expect(page.getByText('Demo mode: sample data')).toBeVisible()

  await page.getByRole('link', { name: 'Zico’s wardrobe' }).click()
  await expect(page.getByRole('heading', { name: 'Zico’s wardrobe' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'None' })).toHaveCount(3)
  await page.getByRole('radio', { name: 'Wizard hat' }).click()
  await page.getByRole('radio', { name: 'Sunglasses' }).click()
  await page.getByRole('radio', { name: 'Bow tie' }).click()
  await expect(page.getByRole('radio', { name: 'Wizard hat' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('radio', { name: 'Bow tie' })).toHaveAttribute('aria-checked', 'true')

  await page.goto('/')
  const buddy = page.getByTestId('buddy-art')
  await expect(buddy.getByTestId('hat-wizard')).toBeAttached()
  await expect(buddy.getByTestId('glasses-shades')).toBeAttached()
  await expect(buddy.getByTestId('outfit-bowtie')).toBeAttached()

  // Pyjama time: pyjamas and nightcap over his outfit and hat, glasses stay on.
  await page.goto('/profile?tab=about')
  await page.getByRole('switch', { name: 'Pyjama time' }).click()
  await expect(page.getByRole('switch', { name: 'Pyjama time' })).toBeChecked()
  await page.goto('/')
  await expect(buddy.getByTestId('nightcap')).toBeAttached()
  await expect(buddy.getByTestId('pyjamas')).toBeAttached()
  await expect(buddy.getByTestId('hat-wizard')).toHaveCount(0)
  await expect(buddy.getByTestId('outfit-bowtie')).toHaveCount(0)
  await expect(buddy.getByTestId('glasses-shades')).toBeAttached()

  // December by day: the Santa hat over his own hat, his outfit back on.
  await page.goto('/profile?tab=about')
  await page.getByRole('switch', { name: 'Pyjama time' }).click()
  await expect(page.getByRole('switch', { name: 'Pyjama time' })).not.toBeChecked()
  await page.getByRole('switch', { name: 'December mode' }).click()
  await expect(page.getByRole('switch', { name: 'December mode' })).toBeChecked()
  await page.goto('/')
  await expect(buddy.getByTestId('santa-hat')).toBeAttached()
  await expect(buddy.getByTestId('hat-wizard')).toHaveCount(0)
  await expect(buddy.getByTestId('outfit-bowtie')).toBeAttached()

  // None takes it all off again.
  await page.goto('/wardrobe')
  await page.getByRole('button', { name: 'Take it all off' }).click()
  await expect(page.getByRole('button', { name: 'Take it all off' })).toHaveCount(0)
  await page.goto('/')
  await expect(buddy.getByTestId('glasses-shades')).toHaveCount(0)
  await expect(buddy.getByTestId('outfit-bowtie')).toHaveCount(0)
})
