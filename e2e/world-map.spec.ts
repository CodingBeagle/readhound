import { expect, test } from './fixtures.ts'

test('the demo library’s book world, from Home to a book', async ({ page }) => {
  // Midday in November, so Zico is awake and out of his December hat.
  await page.clock.setFixedTime(new Date('2026-11-25T12:00:00+01:00'))
  await page.goto('/demo?start=1&to=%2F')
  await expect(page.getByText('Demo mode: sample data')).toBeVisible()

  const card = page.getByRole('region', { name: 'Your book world' })
  await expect(card).toContainText(/\d+ places/)
  await expect(card.getByTestId('map-zico')).toBeVisible()
  await card.getByRole('link').click()

  await expect(page).toHaveURL(/\/map$/)
  await expect(page.getByRole('heading', { name: 'Book world', level: 1 })).toBeVisible()
  const map = page.getByRole('group', { name: 'Your book world map' })
  // Zico is on his way into the fog, as far as the book last logged is read; that book has no place yet.
  await expect(page.getByTestId('world-map-status')).toContainText(/^Zico is \d+% of the way to the next place, as far as you are through .+\./)
  await expect(map.getByTestId('map-zico')).toBeVisible()
  await expect(map.getByTestId('map-home')).toBeAttached()
  await expect(map.getByTestId('map-fog')).toBeAttached()
  await expect(map.getByTestId('map-travelled')).toBeAttached()
  // What happened on the way: picking one in the list highlights its marker on the map.
  const adventures = page.getByTestId('map-adventures')
  await expect(adventures).toBeVisible()
  const oldest = adventures.getByRole('button').last()
  await oldest.click()
  await expect(oldest).toHaveAttribute('aria-pressed', 'true')
  await expect(map.locator('[data-testid^="map-event-"][aria-pressed="true"]')).toHaveAttribute('aria-label', (await oldest.textContent())!.replace(/^(On the road|By the campfire)/, '').trim())
  // Several kinds of places, chosen by genre.
  for (const kind of ['Castle', 'Tower', 'City', 'Village']) await expect(map.getByRole('link', { name: new RegExp(`^.+: ${kind}, finished `) }).first()).toBeAttached()
  await expect(map.getByTestId('map-year').first()).toBeAttached()

  const dune = map.getByRole('link', { name: /^Dune: Tower, finished / })
  await dune.scrollIntoViewIfNeeded()
  await dune.click()
  await expect(page).toHaveURL(/\/book\//)
  await expect(page.getByRole('heading', { name: 'Dune', level: 1 })).toBeVisible()
})

test('Stats links to the map', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T12:00:00+01:00'))
  await page.goto('/demo?start=1&to=%2Fstats')
  await page.getByRole('link', { name: 'Book world map' }).click()
  await expect(page).toHaveURL(/\/map$/)
  await expect(page.getByRole('group', { name: 'Your book world map' })).toBeVisible()
})
