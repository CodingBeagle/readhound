import { expect, test } from '@playwright/test'

test('the landing page introduces Zico and opens the app', async ({ page }) => {
  await page.goto('/welcome/')
  await expect(page.getByRole('heading', { level: 1, name: 'Hi, I’m Zico!' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'First, I sniff out your books' })).toBeAttached()
  await expect(page.getByRole('heading', { name: 'Simple, and yours alone' })).toBeAttached()
  await expect(page.getByRole('heading', { name: 'Snap a page, keep the quote' })).toBeAttached()
  await expect(page.getByRole('heading', { name: 'Hit your goal, week after week' })).toBeAttached()

  // The top sells the features: each tile jumps to its chapter.
  await page.getByTestId('landing-features').getByRole('link', { name: /Photo a page, keep the quote/ }).click()
  await expect(page).toHaveURL(/#quotes$/)
  await expect(page.getByRole('heading', { name: 'Snap a page, keep the quote' })).toBeInViewport()

  await page.getByTestId('landing-open-app').scrollIntoViewIfNeeded()
  await page.getByTestId('landing-open-app').click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).first()).toBeVisible()
})

test('the landing page drops visitors straight into the demo', async ({ page }) => {
  await page.goto('/welcome/')
  await expect(page.getByText('nothing you do there touches your own library').first()).toBeVisible()
  await page.getByTestId('landing-hero-demo').click()
  // No extra step: demo mode starts by itself and opens Home with the sample library.
  await expect(page.getByText('Demo mode: sample data')).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).first()).toBeVisible()
})

test('a chapter opens its part of the app in the demo', async ({ page }) => {
  await page.goto('/welcome/')
  const link = page.getByTestId('landing-demo-stats')
  await link.scrollIntoViewIfNeeded()
  await link.click()
  await expect(page).toHaveURL(/\/stats$/)
  await expect(page.getByText('Demo mode: sample data')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
})

test('the top bar links to the public source code', async ({ page }) => {
  await page.goto('/welcome/')
  await expect(page.getByRole('link', { name: 'View source on GitHub' })).toHaveAttribute('href', 'https://github.com/CodingBeagle/readhound')
})

test('Profile links to the landing page', async ({ page }) => {
  await page.goto('/profile?tab=about')
  await page.getByRole('link', { name: 'Meet Zico and the tour of Readhound' }).click()
  await expect(page).toHaveURL(/\/welcome\/$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hi, I’m Zico!')
})

test('visitors can dress Zico up on the landing page', async ({ page }) => {
  await page.goto('/welcome/')
  const wardrobe = page.getByTestId('landing-wardrobe')
  await wardrobe.scrollIntoViewIfNeeded()
  await expect(page.getByRole('heading', { name: 'Make it yours, and dress me up!' })).toBeVisible()
  await wardrobe.getByRole('button', { name: 'Sunglasses' }).click()
  await wardrobe.getByRole('button', { name: 'Wizard hat' }).click()
  await expect(wardrobe.getByRole('button', { name: 'Wizard hat' })).toHaveAttribute('aria-pressed', 'true')
  // Once the visitor picks, Zico keeps the look instead of modelling more.
  await page.waitForTimeout(3000)
  await expect(wardrobe.getByTestId('hat-wizard')).toBeAttached()
  await expect(wardrobe.getByTestId('glasses-shades')).toBeAttached()
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  // Search engines and link previews read the prerendered page (scripts/landingSeo.ts).
  test('the landing page is readable as plain HTML with search and preview tags', async ({ page }) => {
    await page.goto('/welcome/')
    await expect(page.getByRole('heading', { level: 1, name: 'Hi, I’m Zico!' })).toBeAttached()
    await expect(page.getByRole('heading', { name: 'Simple, and yours alone' })).toBeAttached()
    await expect(page.getByText('Scan a book in from its barcode', { exact: false })).toBeAttached()
    await expect(page).toHaveTitle(/Readhound: free book tracker/)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/welcome\/$/)
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /^https:\/\/.+\/og-image\.png$/)
    const scripts = await page.locator('script[type="application/ld+json"]').allTextContents()
    const [app, faq] = scripts.map((text) => JSON.parse(text) as { '@type'?: string; offers?: { price?: string }; mainEntity?: { name: string; acceptedAnswer: { text: string } }[] })
    expect(app?.['@type']).toBe('WebApplication')
    expect(app?.offers?.price).toBe('0')
    // The FAQ structured data matches the questions shown on the page.
    expect(faq?.['@type']).toBe('FAQPage')
    expect(faq?.mainEntity?.length).toBeGreaterThan(3)
    for (const question of faq?.mainEntity ?? []) {
      await expect(page.getByTestId('landing-faq').getByText(question.name, { exact: true })).toBeAttached()
      await expect(page.getByTestId('landing-faq').getByText(question.acceptedAnswer.text, { exact: true })).toBeAttached()
    }
  })

  // The app shell has nothing to read until it starts, so crawlers are pointed at the landing page.
  test('the app shell asks search engines not to index it and links to the landing page', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow')
    await expect(page.getByRole('link', { name: 'Read about Readhound, the free book tracker' })).toHaveAttribute('href', '/welcome/')
  })
})

test('the landing page starts without console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('/welcome/')
  await expect(page.getByRole('heading', { level: 1, name: 'Hi, I’m Zico!' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
  expect(errors).toEqual([])
})

test('Home links to the tour', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Take the tour' }).click()
  await expect(page).toHaveURL(/\/welcome\/$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hi, I’m Zico!')
})

test('Zico’s thought bubble opens a note from the maker', async ({ page }) => {
  // The bubble bobs gently forever; with reduced motion it holds still for the clicks.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/welcome/')
  const bubble = page.getByTestId('landing-story-bubble')
  await bubble.click()
  const note = page.getByRole('dialog', { name: 'A note from me' })
  await expect(note).toBeVisible()
  await expect(note.getByRole('link', { name: /feedback is always welcome/ })).toHaveAttribute('href', 'https://github.com/CodingBeagle/readhound/issues')
  // Focus starts on the close button and stays inside the note.
  await expect(note.getByRole('button', { name: 'Close the note' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(note.getByRole('link')).toBeFocused()

  // Escape closes it, and focus returns to the bubble.
  await page.keyboard.press('Escape')
  await expect(note).toBeHidden()
  await expect(bubble).toBeFocused()

  // A tap on the dimmed page around the paper closes it too.
  await bubble.click()
  await expect(note).toBeVisible()
  await page.mouse.click(5, 5)
  await expect(note).toBeHidden()

  // And so does the close button.
  await bubble.click()
  await note.getByRole('button', { name: 'Close the note' }).click()
  await expect(note).toBeHidden()
})

test.describe('December on the landing page', () => {
  test('Zico wears his Santa hat, lights hang and snow falls', async ({ page }) => {
    // ?december=1 previews the look in any month.
    await page.goto('/welcome/?december=1')
    await expect(page.getByTestId('landing')).toHaveAttribute('data-festive')
    await expect(page.getByTestId('landing-zico').getByTestId('santa-hat')).toBeAttached()
    await expect(page.getByTestId('landing-lights')).toBeVisible()
    await expect(page.getByTestId('landing-festive-greeting')).toContainText('Happy holiday reading')
    await expect(page.getByTestId('snowfall')).toBeAttached({ timeout: 6000 })
    // Snow never gets in the way of a tap.
    await page.getByTestId('landing-hero-demo').click()
    await expect(page).toHaveURL(/\/demo|\/$/)
  })

  test('with reduced motion the hat and lights stay but no snow falls', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/welcome/?december=1')
    await expect(page.getByTestId('landing-lights')).toBeVisible()
    await page.waitForTimeout(3500)
    await expect(page.getByTestId('snowfall')).toHaveCount(0)
  })

  test('?december=0 shows the everyday page', async ({ page }) => {
    await page.goto('/welcome/?december=0')
    await expect(page.getByRole('heading', { level: 1, name: 'Hi, I’m Zico!' })).toBeVisible()
    await expect(page.getByTestId('landing')).not.toHaveAttribute('data-festive')
    await expect(page.getByTestId('landing-lights')).toHaveCount(0)
    await expect(page.getByTestId('landing-zico').getByTestId('santa-hat')).toHaveCount(0)
  })
})
