import { mkdtempSync, existsSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { test, expect } from '../support/app'
import { btn, listRow, newEmail, openSettings, openThread, showExpertSettings } from '../support/ui'

test.describe('appearance', () => {
  test('Show folders puts every folder in the sidebar', async ({ launchApp }) => {
    const { page } = await launchApp()
    await btn(page, /^show folders/i).click()
    await expect(page.getByRole('navigation', { name: 'Folders', exact: true })).toBeVisible()
    await openThread(page, 'Jonas Weber')
    await expect(
      page.getByRole('toolbar', { name: /email actions|actions/i }).first()
    ).toBeVisible()
    await page.keyboard.press('r')
    await expect(page.locator('.mail-composer')).toBeVisible()
  })

  test('Letterpress in dark sticks after a restart', async ({ launchApp }) => {
    const first = await launchApp()
    await openSettings(first.page, 'general')
    await first.page.getByRole('radio', { name: /^letterpress/i }).click()
    await first.page.getByRole('radio', { name: /^dark$/i }).click()
    const html = first.page.locator('html')
    await expect(html).toHaveAttribute('data-color-theme', 'paper')
    await expect(html).toHaveAttribute('data-mode', 'dark')
    const bg = await first.page
      .locator('.app-frame')
      .evaluate((e) => getComputedStyle(e).backgroundColor)
    expect(isDark(bg), `app background in dark mode: ${bg}`).toBe(true)
    await first.app.close()
    const again = await launchApp({ userDataDir: first.userDataDir })
    await expect(again.page.locator('html')).toHaveAttribute('data-color-theme', 'paper')
    await expect(again.page.locator('html')).toHaveAttribute('data-mode', 'dark')
  })

  test('the theme is picked in Settings, not in the top bar', async ({ launchApp }) => {
    const { page } = await launchApp()
    await expect(page.getByRole('banner').getByRole('button', { name: /appearance/i })).toHaveCount(
      0
    )
    await openSettings(page, 'general')
    await page.getByRole('radio', { name: /^dark$/i }).click()
    await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark')
  })

  test('text size Larger scales every text in the list and the open email', async ({
    launchApp
  }) => {
    const { page } = await launchApp()
    await openThread(page, 'Jonas Weber')
    // Font size of every element with its own text, keyed by a short label.
    const sizes = (): Promise<Record<string, number>> =>
      page.evaluate(() => {
        const out: Record<string, number> = {}
        const roots = [document.querySelector('.list-row'), document.querySelector('.sheet-card')]
        for (const root of roots) {
          if (!root) continue
          for (const el of [root, ...root.querySelectorAll<HTMLElement>('*')]) {
            const text = [...el.childNodes]
              .filter((n) => n.nodeType === 3)
              .map((n) => n.textContent ?? '')
              .join('')
              .trim()
            if (!/[a-z]{2}/i.test(text) || !(el as HTMLElement).getClientRects().length) continue
            out[`${el.tagName.toLowerCase()} "${text.slice(0, 30)}"`] = parseFloat(
              getComputedStyle(el).fontSize
            )
          }
        }
        return out
      })
    const before = await sizes()
    await openSettings(page, 'general')
    await page.getByRole('radio', { name: /^larger$/i }).click()
    await expect(page.locator('[data-text-size]').first()).toHaveAttribute(
      'data-text-size',
      'larger'
    )
    await page.keyboard.press('ControlOrMeta+1')
    await openThread(page, 'Jonas Weber')
    const after = await sizes()
    const stuck = Object.keys(before)
      .filter((k) => k in after && after[k] < before[k] * 1.15)
      .map((k) => `${k}: ${before[k]}px → ${after[k]}px`)
    expect(Object.keys(before).length).toBeGreaterThan(3)
    expect(stuck, 'text that ignores the text size setting').toEqual([])
  })

  test('⌘+ and ⌘0 change and reset the text size', async ({ launchApp }) => {
    const { page } = await launchApp()
    const size = (): Promise<string | null> =>
      page.locator('[data-text-size]').first().getAttribute('data-text-size')
    expect(await size()).toBe('default')
    await page.keyboard.press('ControlOrMeta+Equal')
    await expect.poll(size).toBe('large')
    await page.keyboard.press('ControlOrMeta+0')
    await expect.poll(size).toBe('default')
  })
})

test.describe('privacy', () => {
  test('turning off image blocking loads remote images', async ({ launchApp }) => {
    const { page } = await launchApp()
    await openSettings(page, 'privacy')
    await page.getByRole('switch', { name: /^block remote images$/i }).click()
    await page.keyboard.press('ControlOrMeta+1')
    await openThread(page, 'The Weekly Dispatch')
    await expect(page.getByText(/remote image blocked/i)).toHaveCount(0)
  })

  test('privacy toggles are switches that report their state', async ({ launchApp }) => {
    const { page } = await launchApp()
    await openSettings(page, 'privacy')
    const toggle = page.getByRole('switch', { name: /^remove link tracking$/i })
    const state = (): Promise<string | null> => toggle.getAttribute('aria-checked')
    const before = await state()
    expect(before, 'switch exposes aria-checked').not.toBeNull()
    await toggle.click()
    await expect.poll(state).not.toBe(before)
  })
})

test.describe('accounts', () => {
  test('renaming an account shows the new name in the inbox', async ({ launchApp }) => {
    const { page } = await launchApp()
    await openSettings(page, 'accounts')
    const name = page.getByRole('textbox', { name: /account name/i }).first()
    await name.fill('Office')
    await name.press('Enter')
    await expect(page.locator('main')).toContainText(/saved/i)
    await page.keyboard.press('ControlOrMeta+1')
    await expect(page.getByText('Office').first()).toBeVisible()
  })

  test('sync range is an expert setting and can be changed', async ({ launchApp }) => {
    const { page } = await launchApp()
    await openSettings(page, 'accounts')
    const range = page.getByRole('combobox', { name: /^sync range$/i }).first()
    await expect(range).toHaveCount(0)
    await showExpertSettings(page)
    await openSettings(page, 'accounts')
    await range.selectOption({ label: 'Last year' })
    await expect(range).toHaveValue('365')
  })
})

test.describe('signature', () => {
  test('the built signature is appended on send', async ({ launchApp }) => {
    const { page, world } = await launchApp()
    const mail = world.mail
    await openSignatureEditor(page)
    await page.getByText(/^\+ Title$/).click()
    await expect(page.getByText(/^✓ Title$/)).toBeVisible()
    await newEmail(page, {
      to: ['jonas.weber@acme-corp.example'],
      subject: 'E2E signed',
      body: 'Hello'
    })
    await btn(page, /^send email/i).click()
    await btn(page, /^send now/i).click()
    const sent = await mail.waitForSent((m) => m.parsed.subject === 'E2E signed')
    expect(sent.parsed.text).toMatch(/Hello[\s\S]*Nora Brandt/)
  })
})

test.describe('help', () => {
  test('diagnostics export writes a zip', async ({ launchApp }) => {
    const { app, page } = await launchApp()
    const out = join(mkdtempSync(join(tmpdir(), 'noctua-e2e-diag-')), 'diag.zip')
    await app.evaluate(({ dialog }, p) => {
      dialog.showSaveDialog = (async () => ({
        canceled: false,
        filePath: p
      })) as typeof dialog.showSaveDialog
    }, out)
    await showExpertSettings(page)
    await openSettings(page, 'help')
    await btn(page, /export diagnostics/i).click()
    await expect
      .poll(() => existsSync(out) && statSync(out).size > 0, { timeout: 15_000 })
      .toBe(true)
  })
})

test.describe('language', () => {
  test('switching to German from the command palette translates the UI', async ({ launchApp }) => {
    const { page } = await launchApp()
    await page.keyboard.press('ControlOrMeta+k')
    await page.getByRole('combobox').last().fill('Sprache')
    await page.keyboard.press('Enter')
    await expect(btn(page, /^neue e-mail/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /^Posteingang/ }).first()).toBeVisible()
  })

  test('the German UI shows no English leftovers in the main views', async ({ launchApp }) => {
    const { page } = await launchApp({ lang: 'de' })
    await openThread(page, 'Jonas Weber')
    const text = await page.locator('.topbar, .cmdbar').first().innerText()
    expect(text).not.toMatch(/\b(Reply|Forward|Archive|Delete|Settings|New email)\b/)
    await expect(listRow(page, 'Jonas Weber')).toBeVisible()
  })
})

test.describe('signature accessibility', () => {
  test('signature blocks can be toggled with the keyboard', async ({ launchApp }) => {
    const { page } = await launchApp()
    await openSignatureEditor(page)
    // The block chips must be real buttons (or checkboxes) so Tab and Space reach them.
    await expect(
      page
        .getByRole('button', { name: /^\+ Title$/ })
        .or(page.getByRole('checkbox', { name: /title/i }))
    ).toHaveCount(1)
  })
})

/** Settings › Accounts › Signature › Edit, on the first account. */
async function openSignatureEditor(page: Page): Promise<void> {
  await openSettings(page, 'accounts')
  await page
    .locator('[data-setting="signature"]')
    .first()
    .getByRole('button', { name: /^edit$/i })
    .click()
}

function isDark(rgb: string): boolean {
  const m = rgb.match(/\d+/g)?.map(Number) ?? [255, 255, 255]
  return (m[0] + m[1] + m[2]) / 3 < 100
}
