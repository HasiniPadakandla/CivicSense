import { test as base, expect } from '@playwright/test'

export const test = base.extend<{ localOnly: void }>({
  localOnly: [
    async ({ context }, use) => {
      const external: string[] = []
      await context.route('**/*', async (route) => {
        const url = new URL(route.request().url())
        if (
          ['http:', 'https:'].includes(url.protocol) &&
          !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
        ) {
          external.push(url.origin)
          await route.abort('internetdisconnected')
          return
        }
        await route.continue()
      })
      await use()
      expect(
        external,
        'Core workflows must never request external assets or services',
      ).toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
