import { test, expect } from './offline'
import { resolve } from 'node:path'

test('citizen submits and joins a duplicate, supports it and saves a simulation', async ({
  page,
}) => {
  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Enter citizen demo' }).click()
  await expect(
    page.getByRole('heading', { name: 'Nava Nagar at a glance' }),
  ).toBeVisible()
  await expect(
    page.getByText('Reported coverage', { exact: true }),
  ).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Citizen' })
    .getByRole('link', { name: 'Report an Issue' })
    .click()
  await page.getByRole('button', { name: 'Use synthetic example' }).click()
  await page
    .getByLabel('Issue photograph')
    .setInputFiles(resolve('public/samples/pothole.jpg'))
  await expect(page.getByAltText('Selected issue photograph')).toBeVisible()
  await page.getByRole('button', { name: 'Analyze photograph' }).click()
  await expect(page.getByText('Manual review', { exact: true })).toBeVisible()
  await page.getByLabel('I approve sharing this issue location').check()
  await page
    .getByRole('combobox', { name: 'Complaint language' })
    .selectOption('te')
  await page.getByRole('button', { name: 'Generate complaint' }).click()
  await expect(page.getByLabel('Complaint title')).toHaveValue('రహదారి నష్టం')
  await page
    .getByRole('button', { name: 'Confirm and check duplicates' })
    .click()
  await expect(
    page.getByText('Pothole near the school gate', { exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Join existing issue' }).click()
  await expect(
    page.getByText('Your report was added to the existing issue.'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Support issue' }).click()
  await expect(page.getByRole('button', { name: 'Supported' })).toBeDisabled()
  await page
    .getByRole('navigation', { name: 'Citizen' })
    .getByRole('link', { name: 'Neighborhood Map' })
    .click()
  await page
    .getByRole('combobox', { name: 'Category', exact: true })
    .selectOption('Road Damage')
  await page.getByLabel('Search by area or issue').fill('school gate')
  await expect(
    page.getByRole('heading', { name: '1 issue', exact: true }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: /Pothole near the school gate/ })
    .click()
  await expect(page.getByRole('link', { name: 'Open issue' })).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Citizen' })
    .getByRole('link', { name: 'What-If Simulator' })
    .click()
  await page.getByLabel(/Pothole near the school gate/).check()
  await page.getByRole('slider', { name: 'Repair budget' }).fill('20000')
  await page.getByRole('button', { name: 'Run simulation' }).click()
  await expect(page.getByText('Over budget')).toBeVisible()
  await expect(page.getByText('points', { exact: false }).first()).toBeVisible()
  await page.getByLabel('Scenario name').fill('School route')
  await page.getByRole('button', { name: 'Save scenario' }).click()
  await page.getByRole('button', { name: /School route/ }).click()
  await expect(
    page.getByRole('heading', { name: 'School route' }),
  ).toBeVisible()
  await page.getByLabel(/Pothole near the school gate/).uncheck()
  await page.getByLabel(/Overflowing bins at the market/).check()
  await page.getByRole('button', { name: 'Run simulation' }).click()
  await expect(
    page.getByText('points difference.', { exact: false }),
  ).toBeVisible()
})

test('reviewer runs a feasible plan and verifies after-photo evidence', async ({
  page,
}) => {
  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Enter reviewer demo' }).click()
  await page
    .getByRole('navigation', { name: 'Municipal' })
    .getByRole('link', { name: 'Priority Planner' })
    .click()
  await page.getByLabel('Repair budget (₹)').fill('50000')
  await page.getByRole('button', { name: 'Optimize repairs' }).click()
  await expect(
    page.getByRole('heading', { name: 'Recommended budget portfolio' }),
  ).toBeVisible()
  const spend = await page
    .getByText('Illustrative spend', { exact: true })
    .locator('../..')
    .locator('strong')
    .textContent()
  expect(Number(spend?.replace(/\D/g, ''))).toBeLessThanOrEqual(50000)
  await page
    .getByRole('navigation', { name: 'Municipal' })
    .getByRole('link', { name: 'Resolution Verification' })
    .click()
  await page.getByRole('link', { name: /Pothole near the school gate/ }).click()
  await page
    .getByLabel('After-repair photograph', { exact: true })
    .setInputFiles(resolve('public/samples/repair.jpg'))
  await page
    .getByRole('button', { name: 'Compare and submit evidence' })
    .click()
  await expect(page.getByText('Pending Review', { exact: true })).toBeVisible()
  await expect(page.getByAltText('Before repair')).toBeVisible()
  await expect(page.getByAltText('After repair')).toBeVisible()
  await page
    .getByLabel('Human review reason')
    .fill('The synthetic repair patch is visible at the same location.')
  await page.getByRole('button', { name: 'Verify repair' }).click()
  await expect(
    page.getByText('Verified by Reviewer', { exact: true }),
  ).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Municipal' })
    .getByRole('link', { name: 'Overview' })
    .click()
  await expect(
    page
      .getByText('Resolved issues', { exact: true })
      .locator('../..')
      .locator('strong'),
  ).toHaveText('5')
  await page
    .getByRole('navigation', { name: 'Municipal' })
    .getByRole('link', { name: 'Issue Management' })
    .click()
  await page
    .getByRole('combobox', { name: 'Status', exact: true })
    .selectOption('Resolved')
  await expect(
    page.getByRole('heading', { name: '5 issues', exact: true }),
  ).toBeVisible()
})

test('a local account can register and sign back in offline', async ({
  page,
}) => {
  await page.goto('/register', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Display name').fill('Nava Resident')
  await page.getByLabel('Email').fill('resident@example.com')
  await page.getByLabel('Password').fill('neighborhood-test-password')
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click()
  await expect(page.getByText('Nava Resident', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Sign out', exact: true }).click()
  await page.getByLabel('Email').fill('resident@example.com')
  await page.getByLabel('Password').fill('neighborhood-test-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByText('Nava Resident', { exact: true })).toBeVisible()
})

test('a citizen creates and switches neighborhoods using a chosen location', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 12.97542, longitude: 77.58937 })
  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Enter citizen demo' }).click()
  const selector = page.getByRole('combobox', { name: 'Select neighborhood' })
  await expect(selector.locator('option:checked')).toHaveText('Nava Nagar')
  await page.getByRole('link', { name: 'Add a neighborhood' }).click()
  await page.getByLabel('Neighborhood name').fill('Test neighborhood')
  await page.getByRole('button', { name: 'Use my location' }).click()
  await expect(page.getByLabel('Latitude')).toHaveValue('12.975')
  await expect(page.getByLabel('Longitude')).toHaveValue('77.589')
  const save = page.getByRole('button', { name: 'Save and select neighborhood' })
  await page.route('**/api/neighborhoods', async (route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({ status: 405, json: { detail: 'Method Not Allowed' } })
    } else {
      await route.fallback()
    }
  })
  await save.click()
  await expect(page.getByRole('alert')).toContainText('Restart CivicSense')
  await expect(page.getByLabel('Neighborhood name')).toHaveValue('Test neighborhood')
  await page.unroute('**/api/neighborhoods')
  await save.click()
  await expect(page.getByRole('heading', { name: 'Test neighborhood' })).toBeVisible()
  await page.reload()
  await expect(selector.locator('option:checked')).toHaveText('Test neighborhood')
  await expect(page.getByRole('heading', { name: 'Test neighborhood' })).toBeVisible()
  await selector.selectOption({ label: 'Nava Nagar' })
  await expect(page.getByRole('heading', { name: 'Nava Nagar' })).toBeVisible()
  await selector.selectOption({ label: 'Test neighborhood' })
  await page.getByRole('link', { name: 'Report an Issue' }).click()
  await expect(page.getByText(/Click the map to place a pin within Test neighborhood/)).toBeVisible()
})
