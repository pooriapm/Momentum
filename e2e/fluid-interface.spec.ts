import { expect, test } from '@playwright/test'

test('navigation changes immediately from a scrolled workspace', async ({ page }) => {
  await page.goto('/en/app/today?preview=1')
  await expect(page.getByRole('button', { name: 'Daily check-in', exact: true })).toHaveCount(1)
  await expect(page.locator('#boot-splash')).toHaveCount(0)
  const path = await page.evaluate(() => {
    const workspace = document.querySelector<HTMLElement>('.app-workspace')!
    workspace.scrollTop = 500
    const plan = document.querySelector<HTMLAnchorElement>('.app-bottom-nav a[href*="/app/plan"]')!
    plan.click()
    return location.pathname
  })
  expect(path).toBe('/en/app/plan')
  await expect(page.getByRole('radio', { name: 'Week', exact: true })).toBeVisible()
})

test('a short sheet drag returns and a long one closes it', async ({ page }) => {
  await page.goto('/en/app/today?preview=1')
  const opener = page.getByRole('button', { name: 'Daily check-in', exact: true })
  await opener.click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible()
  const panel = page.locator('.lg-sheet-panel')
  const top = async () => (await panel.boundingBox())?.y ?? Number.NaN
  const settled = async () => {
    // Several still samples in a row: one dropped frame on a busy machine is not the end of the spring.
    let last = Number.NaN
    let still = 0
    await expect.poll(async () => { const now = await top(); still = Math.abs(now - last) < 0.5 ? still + 1 : 0; last = now; return still }, { intervals: [120] }).toBeGreaterThanOrEqual(4)
    return last
  }
  const rest = await settled()
  const box = (await panel.boundingBox())!
  const x = box.x + box.width / 2
  const drag = async (distance: number, steps: number, hold: number) => {
    await page.mouse.move(x, rest + 10)
    await page.mouse.down()
    await page.mouse.move(x, rest + 10 + distance, { steps })
    await page.waitForTimeout(hold)
    await page.mouse.up()
  }
  await drag(60, 10, 200) // Released without momentum.
  expect(Math.abs(await settled() - rest)).toBeLessThan(1)
  await expect(sheet).toBeVisible()
  await drag(420, 5, 0)
  await expect(sheet).toHaveCount(0)
  await expect(opener).toBeFocused()
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden')
})

test('Plan tabs stay in one row at enlarged text size in both languages', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const locale of ['en', 'fa']) {
    await page.goto(`/${locale}/app/plan?preview=1`)
    await expect(page.getByRole('radiogroup').first().getByRole('radio')).toHaveCount(4)
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
    const layout = await page.getByRole('radiogroup').first().getByRole('radio').evaluateAll((tabs) => tabs.map((tab) => tab.getBoundingClientRect().top))
    expect(new Set(layout).size).toBe(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    const first = page.getByRole('radiogroup').first().getByRole('radio').first()
    await first.focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('radiogroup').first().getByRole('radio').nth(1)).toBeFocused()
    await expect(page.getByRole('radiogroup').first().getByRole('radio').nth(1)).toHaveAttribute('aria-checked', 'true')
  }
})

test('reduced motion and increased contrast keep sheets and navigation usable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' })
  await page.goto('/en/app/today?preview=1')
  await page.getByRole('button', { name: 'Daily check-in', exact: true }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toHaveCSS('transform', 'none')
  await expect(sheet).toHaveCSS('backdrop-filter', 'none')
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
})
