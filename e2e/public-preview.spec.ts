import { expect, test } from '@playwright/test'

const PREVIEW_READY_TIMEOUT_MS = 15_000

test('public shell and Persian in-memory preview remain usable', async ({ page }) => {
  await page.goto('/fa')
  await expect(page.getByRole('heading', { level: 1, name: /یک ماه غذا و تمرین/ })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')

  await page.goto('/fa/app/today?preview=1')
  await expect(page.getByRole('heading', { name: /روز ۱۱ از ۳۰/ })).toBeVisible()
  await expect(page.getByText(/این یک نمونه است و چیزی ذخیره نمی‌شود/)).toBeVisible()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('momentum.appState'))).toBeNull()
})

test('English public routes remain LTR and expose safety restrictions', async ({ page }) => {
  await page.goto('/en')
  await expect(page.getByRole('heading', { level: 1, name: /a month of meals and workouts/i })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')

  await page.goto('/en/safety')
  await expect(page.getByRole('main')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Safety boundary' })).toBeVisible()
  await expect(page.getByText(/does not monitor emergencies/i)).toBeVisible()
})

test('mobile tab navigation returns to the top with the shared motion language', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await page.goto('/en/app/today?preview=1')
  const workspace = page.locator('.app-workspace')
  await expect(page.locator('.today-page')).toBeVisible({ timeout: PREVIEW_READY_TIMEOUT_MS })
  await expect(page.getByRole('heading', { name: /day 11 of 30/i })).toBeVisible()
  await workspace.evaluate((node) => { node.scrollTop = node.scrollHeight })
  await expect.poll(() => workspace.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)

  const navigation = page.getByRole('navigation', { name: 'Primary navigation' })
  await navigation.getByRole('link', { exact: true, name: 'Plan' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('.plan-month')).toBeVisible()
  await expect.poll(() => workspace.evaluate((node) => node.scrollTop)).toBe(0)
  await expect(page.locator('.plan-page')).toHaveCSS('animation-name', 'orbit-glass-fade-in')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await workspace.evaluate((node) => { node.scrollTop = node.scrollHeight })
  await navigation.getByRole('link', { exact: true, name: 'Progress' }).click()
  await expect(page.getByRole('heading', { name: 'Week by week' })).toBeVisible()
  await expect.poll(() => workspace.evaluate((node) => node.scrollTop)).toBe(0)
})

test('preview help keeps the emergency line in both languages without inventing a mailbox', async ({ page }) => {
  await page.goto('/en/app/me?preview=1')
  await page.getByRole('button', { name: 'Help and safety' }).click()
  await expect(page.getByRole('heading', { name: 'Help', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: /email support/i })).toHaveCount(0)
  await expect(page.getByText(/momentum is not an emergency service/i)).toBeVisible()

  await page.goto('/fa/app/me?preview=1')
  await page.getByRole('button', { name: /^راهنما/ }).click()
  await expect(page.getByRole('heading', { name: 'راهنما', exact: true })).toBeVisible()
  await expect(page.getByText(/سرویس اورژانسی نیست/)).toBeVisible()
})

test('public page navigation also returns the browser viewport to the top', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await page.goto('/en')
  const footer = page.locator('.public-footer')
  await footer.scrollIntoViewIfNeeded()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)

  await footer.getByRole('link', { name: 'Pricing' }).click()
  await expect(page.getByRole('heading', { name: /everything is free for now/i })).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await expect(page.locator('.pricing-page')).toHaveCSS('animation-name', 'orbit-glass-fade-in')
})
