import { expect, test, type Page } from '@playwright/test'
import { fakeSupabase } from './fake-supabase'

/** Headless Chrome has no push service, so stand in for the browser's side: permission, and the device's address. */
async function fakePush(page: Page, answer: NotificationPermission = 'granted') {
  await page.addInitScript((answer) => {
    let permission: NotificationPermission = 'default'
    let sub: PushSubscription | null = null
    Object.defineProperty(Notification, 'permission', { get: () => permission })
    Notification.requestPermission = async () => (permission = answer)
    const made = {
      endpoint: 'https://push.example/this-phone',
      toJSON: () => ({ endpoint: 'https://push.example/this-phone', keys: { p256dh: 'device-key', auth: 'device-auth' } }),
      unsubscribe: async () => ((sub = null), true),
    } as unknown as PushSubscription
    PushManager.prototype.subscribe = async () => (sub = made)
    PushManager.prototype.getSubscription = async () => sub
  }, answer)
  await page.route('**/api/push', (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(route.request().method() === 'POST' ? { sent: 1 } : { configured: true, publicKey: 'BPublicKeyForTests' }) }),
  )
}

test('turning on phone alerts saves this device, sends a test, and turning off forgets it', async ({ page }) => {
  const { db } = await fakeSupabase(page)
  await fakePush(page)
  await page.goto('/settings')
  const alerts = page.getByRole('region', { name: 'Phone alerts' })
  await alerts.getByRole('button', { name: 'Turn on alerts' }).click()
  await expect(alerts).toContainText('On for this device.')
  expect(db.push_subscriptions).toMatchObject([{ endpoint: 'https://push.example/this-phone', p256dh: 'device-key', auth: 'device-auth', email: 'tester@example.com' }])

  await alerts.getByRole('button', { name: 'Send a test alert' }).click()
  await expect(alerts).toContainText('Test sent')

  await alerts.getByRole('button', { name: 'Turn off' }).click()
  await expect(alerts.getByRole('button', { name: 'Turn on alerts' })).toBeVisible()
  expect(db.push_subscriptions).toEqual([])
})

test('signing out turns off alerts on this device', async ({ page }) => {
  const { db } = await fakeSupabase(page)
  await fakePush(page)
  await page.goto('/settings')
  await page.getByRole('region', { name: 'Phone alerts' }).getByRole('button', { name: 'Turn on alerts' }).click()
  await expect.poll(() => db.push_subscriptions.length).toBe(1)

  await page.getByRole('region', { name: 'Account' }).getByRole('button', { name: 'Sign out' }).click()
  await expect.poll(() => db.push_subscriptions.length).toBe(0)
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).pushManager.getSubscription())).toBeNull()
})

test('saying no to alerts explains how to allow them later', async ({ page }) => {
  await fakeSupabase(page)
  await fakePush(page, 'denied')
  await page.goto('/settings')
  const alerts = page.getByRole('region', { name: 'Phone alerts' })
  await alerts.getByRole('button', { name: 'Turn on alerts' }).click()
  await expect(alerts).toContainText('Alerts are blocked for the tracker')
})

test('the bell points to alerts until they are on', async ({ page }) => {
  await fakeSupabase(page)
  await fakePush(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Notifications', exact: true }).click()
  await page.getByRole('link', { name: 'Get these as alerts on your phone' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await page.getByRole('region', { name: 'Phone alerts' }).getByRole('button', { name: 'Turn on alerts' }).click()
  await page.getByRole('button', { name: 'Notifications', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Notifications' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Get these as alerts on your phone' })).toHaveCount(0)
})

test.describe('on an iPhone in Safari', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' })
  test('explains adding the tracker to the Home Screen first', async ({ page }) => {
    await fakeSupabase(page)
    await page.addInitScript(() => delete (window as { PushManager?: unknown }).PushManager)
    await page.goto('/settings')
    await expect(page.getByRole('region', { name: 'Phone alerts' })).toContainText('tap Share, then Add to Home Screen')
  })
})
