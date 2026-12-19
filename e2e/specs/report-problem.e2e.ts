import type { ElectronApplication, Page } from '@playwright/test'
import { test, expect } from '../support/app'
import { btn, openSettings } from '../support/ui'

// A crash is kept in the local error log, scrubbed, and only leaves the
// device when the person reviews the report and opens the issue form.

const SECRET = 'nora.brandt@example.org'

async function throwInWindow(page: Page): Promise<void> {
  await page.evaluate((secret) => {
    setTimeout(() => {
      throw new TypeError(`Could not read /Users/nora/Documents/plan.txt for ${secret}`)
    })
  }, SECRET)
}

/** Records what the app would open in the browser instead of opening it. */
async function captureOpenExternal(app: ElectronApplication): Promise<() => Promise<string[]>> {
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { opened: string[] }
    g.opened = []
    shell.openExternal = (async (url: string) => {
      g.opened.push(url)
    }) as typeof shell.openExternal
  })
  return () => app.evaluate(() => (globalThis as unknown as { opened: string[] }).opened.slice())
}

test.describe('report a problem', () => {
  test('a crash shows up scrubbed and opens a prefilled issue only on request', async ({
    launchApp
  }) => {
    const { app, page } = await launchApp()
    const opened = await captureOpenExternal(app)
    await throwInWindow(page)

    await openSettings(page, 'help')
    await btn(page, /^report a problem$/i).click()
    const dialog = page.getByRole('dialog', { name: /report a problem/i })
    await expect(dialog).toBeVisible()
    const preview = dialog.locator('pre')
    await expect(preview).toContainText('TypeError: Could not read <path> for <email>')
    await expect(preview).not.toContainText('nora')
    expect(await opened()).toEqual([])

    await dialog.getByRole('textbox').fill('Changed the date of a meeting')
    await btn(dialog, /open github issue/i).click()
    await expect.poll(opened).toHaveLength(1)
    const [url] = await opened()
    expect(url).toMatch(/^https:\/\/github\.com\/[^/]+\/noctua\/issues\/new\?title=TypeError/)
    const body = decodeURIComponent(url)
    expect(body).toContain('Changed the date of a meeting')
    expect(body).not.toContain('nora')
  })

  test('the Help menu opens the report', async ({ launchApp }) => {
    const { app, page } = await launchApp()
    await app.evaluate(({ Menu }) => {
      const help = Menu.getApplicationMenu()?.items.find((i) => i.label === 'Help')
      help?.submenu?.items.find((i) => /report a problem/i.test(i.label))?.click()
    })
    const dialog = page.getByRole('dialog', { name: /report a problem/i })
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })
})
