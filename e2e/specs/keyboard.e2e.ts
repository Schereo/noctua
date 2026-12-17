import { test, expect } from '../support/app'
import {
  btn,
  editor,
  listRow,
  menuShortcut,
  openSettings,
  openThread,
  settingsNav
} from '../support/ui'

/** Keyboard paths through the app, and the single-key shortcut switch (WCAG 2.1.4). */

test.describe('keyboard', () => {
  test('? shows the shortcut help and Esc closes it', async ({ launchApp }) => {
    const { page } = await launchApp()
    await page.keyboard.press('?')
    const help = page.locator('.overlay-card').filter({ hasText: /show this help/i })
    await expect(help).toBeVisible()
    for (const group of ['Read', 'Write', 'Organize', 'Navigate', 'Calendar']) {
      await expect(help).toContainText(group)
    }
    await page.keyboard.press('Escape')
    await expect(help).toHaveCount(0)
  })

  test('the shortcut help is announced as a dialog', async ({ launchApp }) => {
    const { page } = await launchApp()
    await page.keyboard.press('?')
    await expect(page.locator('.overlay-card').filter({ hasText: /show this help/i })).toBeVisible()
    // Screen readers only announce an overlay that has role=dialog (or alertdialog) and a name.
    await expect(page.getByRole('dialog', { name: /keyboard|shortcut/i })).toBeVisible()
  })

  test('⌘1 to ⌘4 switch the views', async ({ launchApp }) => {
    const { page } = await launchApp()
    await page.keyboard.press('ControlOrMeta+3')
    await expect(page.getByText(/tasks — found in your email/i)).toBeVisible()
    await page.keyboard.press('ControlOrMeta+4')
    await expect(btn(page, /^today/i)).toBeVisible()
    await page.keyboard.press('ControlOrMeta+2')
    await expect(page.getByText(/waiting on a reply/i)).toBeVisible()
    await page.keyboard.press('ControlOrMeta+1')
    await expect(listRow(page, 'Jonas Weber')).toBeVisible()
  })

  test('⌘, opens settings from the menu', async ({ launchApp }) => {
    const { app, page } = await launchApp()
    await menuShortcut(app, 'Cmd+,')
    await expect(settingsNav(page)).toBeVisible()
  })

  test('⌘K runs a command from the palette', async ({ launchApp }) => {
    const { page } = await launchApp()
    await page.keyboard.press('ControlOrMeta+k')
    await page
      .getByRole('combobox', { name: /command/i })
      .or(page.getByPlaceholder('Type a command…'))
      .first()
      .fill('go to tasks')
    await page.keyboard.press('Enter')
    await expect(page.getByText(/tasks — found in your email/i)).toBeVisible()
  })

  test('single keys typed in the reply editor stay text', async ({ launchApp }) => {
    const { page } = await launchApp()
    await openThread(page, 'Jonas Weber')
    await page.keyboard.press('r')
    await page.keyboard.type('reset sure, add a flag, use #tags')
    await expect(editor(page)).toContainText('reset sure, add a flag, use #tags')
    await expect(listRow(page, 'Jonas Weber')).toBeVisible()
  })

  test('with single-key shortcuts off, e no longer archives', async ({ launchApp }) => {
    const { page } = await launchApp({ settings: { 'keyboard.singleKeys': '0' } })
    await openThread(page, 'ParcelHub')
    await page.keyboard.press('e')
    await page.waitForTimeout(800)
    await expect(listRow(page, 'ParcelHub')).toBeVisible()
  })

  test('the single-key switch is in the settings', async ({ launchApp }) => {
    const { page } = await launchApp()
    await openSettings(page, 'general')
    await expect(page.getByRole('switch', { name: /^single-key shortcuts$/i })).toBeVisible()
  })

  test('Tab reaches the reply action buttons in a logical order', async ({ launchApp }) => {
    const { page } = await launchApp()
    await openThread(page, 'Jonas Weber')
    await btn(page, /^reply( r)?$/i).focus()
    await page.keyboard.press('Tab')
    const next = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')
    expect(next).toMatch(/^reply all/i)
  })

  test('settings pages can be reached with the keyboard', async ({ launchApp }) => {
    const { page } = await launchApp()
    await page.keyboard.press('ControlOrMeta+,')
    const current = settingsNav(page).locator('[aria-current="page"]')
    await expect(current).toHaveText(/^general$/i)
    await page.keyboard.press('j')
    await expect(current).toHaveText(/^accounts$/i)
    await page.keyboard.press('j')
    await expect(current).toHaveText(/^owl$/i)
    await page.keyboard.press('Escape')
    await expect(listRow(page, 'Jonas Weber')).toBeVisible()
  })

  test('settings search finds a hidden expert setting and opens it', async ({ launchApp }) => {
    const { page } = await launchApp()
    await page.keyboard.press('ControlOrMeta+,')
    await page.getByRole('searchbox', { name: /^search settings$/i }).fill('zero data')
    await page.keyboard.press('Enter')
    await expect(page.locator('.sp__title')).toHaveText(/^owl$/i)
    await expect(page.getByRole('switch', { name: /^zero data retention only$/i })).toBeVisible()
  })
})
