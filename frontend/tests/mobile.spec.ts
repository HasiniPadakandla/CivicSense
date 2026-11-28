import { test, expect } from './offline'

test('dashboard and map are usable at the current viewport', async ({
  page,
}, info) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(
    page.getByRole('heading', { name: 'Nava Nagar at a glance' }),
  ).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open map' })).toBeVisible()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual((await page.viewportSize())!.width)
  if (process.env.CIVICSENSE_SCREENSHOTS === '1') {
    await expect(
      page.getByText('Reported coverage', { exact: true }),
    ).toBeVisible()
    await page.screenshot({
      path: '../docs/screenshots/dashboard-' + info.project.name + '.png',
      animations: 'disabled',
    })
  }
  const menu = page.getByRole('button', { name: 'Open menu' })
  if (await menu.isVisible()) await menu.click()
  await page
    .getByRole('navigation', { name: 'Citizen' })
    .getByRole('link', { name: 'Neighborhood Map' })
    .click()
  await expect(
    page.getByRole('heading', { name: '28 issues', exact: true }),
  ).toBeVisible()
  await page
    .getByRole('combobox', { name: 'Severity', exact: true })
    .selectOption('High')
  await expect(
    page.getByRole('heading', { name: '8 issues', exact: true }),
  ).toBeVisible()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual((await page.viewportSize())!.width)
})
