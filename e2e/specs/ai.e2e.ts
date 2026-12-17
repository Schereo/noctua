import type { Locator, Page } from '@playwright/test'
import { test, expect } from '../support/app'
import { btn, editor, newEmail, openSettings, openThread, showExpertSettings } from '../support/ui'
import { STUB_TEXT } from '../stubs/llm'

/**
 * AI features under each provider setup. The model is the LLM stub, so a
 * task can check both what the app shows and which provider it asked.
 */

const OPENROUTER_KEY_HINT = /openrouter/i

/** The arrow button of the owl bar on top of every composer. */
const askOwl = (page: Page): Locator => page.locator('.owl-bar__ask')
/** The owl bar's note field: only the owl reads it. */
const owlNote = (page: Page): Locator => page.getByRole('textbox', { name: /note for the owl/i })

/** Settings › Accounts › Relearn style (an expert row): Relearn now. */
async function openRelearn(page: Page): Promise<void> {
  await showExpertSettings(page)
  await openSettings(page, 'accounts')
  await btn(page, /^relearn now$/i).click()
}

test.describe('style relearning', () => {
  test('with Ollama for writing it learns from Ollama', async ({ launchApp, llm }) => {
    const { page } = await launchApp({ ai: 'ollama', llm })
    await openRelearn(page)
    await expect.poll(() => llm.chats().length, { timeout: 20_000 }).toBeGreaterThan(0)
    expect(llm.chats()[0].model).toBe('stub-chat:8b')
    await page.waitForTimeout(1500)
    await expect(page.locator('main')).not.toContainText(OPENROUTER_KEY_HINT)
  })

  test('with Ollama failing it does not blame a missing OpenRouter key', async ({
    launchApp,
    llm
  }) => {
    llm.failWith = 500
    const { page } = await launchApp({ ai: 'ollama', llm })
    await openRelearn(page)
    await page.waitForTimeout(4000)
    await expect(page.locator('main')).not.toContainText(OPENROUTER_KEY_HINT)
  })

  test('with OpenRouter and no key it says the key is missing', async ({ launchApp }) => {
    const { page } = await launchApp({ ai: 'openrouter-nokey' })
    await openRelearn(page)
    await expect(page.locator('main')).toContainText(/openrouter.*no key|no key.*openrouter/i)
  })

  test('without any AI it explains what to set up', async ({ launchApp }) => {
    const { page } = await launchApp({ ai: 'none' })
    await openRelearn(page)
    await expect(page.locator('main')).toContainText(/settings → owl|pick|choose|set up/i)
  })
})

test.describe('writing with the owl', () => {
  test('reply: the owl writes from the note in the owl bar with the writing model', async ({
    launchApp,
    llm
  }) => {
    const { page } = await launchApp({ ai: 'ollama', llm })
    await openThread(page, 'Jonas Weber')
    await page.keyboard.press('r')
    await owlNote(page).fill('yes, thursday')
    await askOwl(page).click()
    await expect(editor(page)).toContainText(STUB_TEXT, { timeout: 20_000 })
    const req = llm.chats().find((r) => r.messages.some((m) => m.content.includes('yes, thursday')))
    expect(req, 'a drafting request carried the note').toBeTruthy()
    expect(req!.model).toBe('stub-chat:8b')
    await expect(page.getByText(/the owl wrote the reply below/i)).toBeVisible()
    await btn(page, /^undo$/i).click()
    await expect(editor(page)).not.toContainText(STUB_TEXT)
  })

  test('⌘↵ in the owl bar asks the owl and never sends', async ({ launchApp, llm }) => {
    const { page, world } = await launchApp({ ai: 'ollama', llm })
    await openThread(page, 'Jonas Weber')
    await page.keyboard.press('r')
    await editor(page).click()
    await page.keyboard.type('Thanks Jonas, looks good.')
    await page.keyboard.press('ControlOrMeta+j')
    await expect(owlNote(page)).toBeFocused()
    await page.keyboard.type('say yes, but Monday')
    await page.keyboard.press('ControlOrMeta+Enter')
    await expect(editor(page)).toContainText(STUB_TEXT, { timeout: 20_000 })
    const req = llm
      .chats()
      .find((r) => r.messages.some((m) => m.content.includes('say yes, but Monday')))
    expect(req, 'the note went to the owl').toBeTruthy()
    expect(
      req!.messages.some((m) => m.content.includes('Thanks Jonas, looks good.')),
      'the email text went along as the draft to revise'
    ).toBe(true)
    await page.waitForTimeout(2000)
    expect(world.mail.sent, 'nothing typed in the owl bar sends').toHaveLength(0)
    await expect(editor(page)).not.toContainText('say yes, but Monday')
  })

  test('new email: Enter in the owl bar drafts from the note', async ({ launchApp, llm }) => {
    const { page } = await launchApp({ ai: 'ollama', llm })
    await newEmail(page, { to: ['jonas.weber@acme-corp.example'], subject: 'Lunch' })
    await owlNote(page).click()
    await page.keyboard.type('ask jonas for lunch friday')
    await page.keyboard.press('Enter')
    await expect(editor(page)).toContainText(STUB_TEXT, { timeout: 20_000 })
  })

  test('a failing model leaves the notes in place and says so', async ({ launchApp, llm }) => {
    llm.failWith = 500
    const { page } = await launchApp({ ai: 'ollama', llm })
    await openThread(page, 'Jonas Weber')
    await page.keyboard.press('r')
    await page.keyboard.type('my notes stay')
    await askOwl(page).click()
    await expect(page.locator('.toast-host, .mail-composer')).toContainText(
      /couldn.t|fail|error|not reachable|try again/i,
      { timeout: 20_000 }
    )
    await expect(editor(page)).toContainText('my notes stay')
  })

  test('OpenRouter without a key: writing explains instead of failing silently', async ({
    launchApp
  }) => {
    const { page } = await launchApp({ ai: 'openrouter-nokey' })
    await openThread(page, 'Jonas Weber')
    await page.keyboard.press('r')
    await page.keyboard.type('notes')
    const write = askOwl(page)
    if (await write.isEnabled()) await write.click()
    await expect(page.locator('.toast-host, .mail-composer')).toContainText(/openrouter|no key/i)
  })

  test('Local only blocks an external writing provider and says why', async ({
    launchApp,
    llm
  }) => {
    const { page } = await launchApp({ ai: 'custom', llm, localOnly: true })
    await openThread(page, 'Jonas Weber')
    await page.keyboard.press('r')
    await page.keyboard.type('notes')
    const write = askOwl(page)
    if (await write.isEnabled()) await write.click()
    await expect(page.locator('.toast-host, .mail-composer')).toContainText(/local only/i, {
      timeout: 15_000
    })
    expect(llm.chats(), 'no request may leave the machine under Local only').toHaveLength(0)
  })

  test('a custom cloud provider sends its API key', async ({ launchApp, llm }) => {
    const { page } = await launchApp({ ai: 'custom', llm })
    await openThread(page, 'Jonas Weber')
    await page.keyboard.press('r')
    await page.keyboard.type('ok')
    await askOwl(page).click()
    await expect(editor(page)).toContainText(STUB_TEXT, { timeout: 20_000 })
    expect(llm.chats().at(-1)!.auth).toBe('Bearer stub-cloud-key')
  })
})

test.describe('asking the owl', () => {
  test('search finds a mail by word', async ({ launchApp }) => {
    const { page } = await launchApp()
    await page.keyboard.press('/')
    await page.keyboard.type('budget')
    const hit = page.getByRole('option', { name: /Q4 budget draft/ })
    await expect(hit).toBeVisible()
    await hit.click()
    await expect(page.locator('.sheet-card')).toContainText('Q4 budget')
  })

  test('a question gets an answer from the model', async ({ launchApp, llm }) => {
    llm.reply = (r) => (r.json ? '{}' : 'The budget is due Friday noon.')
    const { page } = await launchApp({ ai: 'ollama', llm })
    await page.keyboard.press('/')
    await page.keyboard.type('when is the budget due?')
    await page.keyboard.press('Enter')
    await expect(page.locator('main')).toContainText('The budget is due Friday noon.', {
      timeout: 30_000
    })
  })

  test("summarize thread (S) shows the owl's gist", async ({ launchApp }) => {
    const { page } = await launchApp()
    await openThread(page, 'Jonas Weber')
    await page.keyboard.press('Shift+S')
    await expect(page.locator('.toast-host')).toContainText(
      'Jonas needs your review of the Q4 budget draft by Friday noon.'
    )
  })
})

test.describe('AI status in the top bar', () => {
  const status = (page: Page): Locator => page.locator('.ai-status')

  test('a local model that answers is a green dot that opens on hover', async ({
    launchApp,
    llm
  }) => {
    const { page } = await launchApp({ ai: 'ollama', llm })
    await expect(status(page)).toHaveAttribute('data-tone', 'local')
    await expect(status(page)).toHaveAccessibleName(/local AI, ready/i)
    await expect(page.locator('.ai-status__text')).not.toBeVisible()
    await status(page).hover()
    await expect(page.locator('.ai-status__text')).toBeVisible()
    await expect(page.locator('.ai-status__text')).toContainText('Local AI')
  })

  test('a cloud model is purple and named', async ({ launchApp, llm }) => {
    const { page } = await launchApp({ ai: 'custom', llm })
    await expect(status(page)).toHaveAttribute('data-tone', 'cloud')
    await expect(status(page)).toHaveAccessibleName(/cloud AI: Custom cloud, ready/i)
  })

  test('a model that does not answer is red', async ({ launchApp, llm }) => {
    llm.modelsDown = true
    const { page } = await launchApp({ ai: 'ollama', llm })
    await expect(status(page)).toHaveAttribute('data-tone', 'down', { timeout: 20_000 })
    await expect(status(page)).toHaveAccessibleName(/Ollama \(local\) not reachable/i)
  })
})

test.describe('AI settings', () => {
  test('adding an OpenAI-compatible provider lists its models', async ({ launchApp, llm }) => {
    const { page } = await launchApp({ ai: 'none' })
    await showExpertSettings(page)
    await openSettings(page, 'owl')
    await btn(page, /add provider/i).click()
    await page.getByPlaceholder('Ollama').fill('Stub server')
    await page.getByPlaceholder('http://localhost:11434/v1').fill(llm.baseUrl)
    await btn(page, /^test connection$/i).click()
    await expect(page.locator('main')).toContainText(/2 models|stub-chat:8b/, { timeout: 15_000 })
    await btn(page, /^save$/i).click()
    await expect(
      page.getByRole('combobox').filter({ hasText: 'Stub server' }).first()
    ).toBeAttached()
  })

  test('the owl page says where it thinks and with which model', async ({ launchApp, llm }) => {
    const { page } = await launchApp({ ai: 'ollama', llm })
    await openSettings(page, 'owl')
    await expect(page.locator('.sstatus')).toContainText('stub-chat:8b')
    await expect(page.getByRole('radio', { name: /^on this mac$/i })).toHaveAttribute(
      'aria-checked',
      'true'
    )
  })

  test('switching the owl off hides what it does and pauses drafting', async ({
    launchApp,
    llm
  }) => {
    const { page } = await launchApp({ ai: 'ollama', llm })
    await openSettings(page, 'owl')
    await expect(page.getByRole('switch', { name: /^follow-up reminders$/i })).toBeVisible()
    await page.getByRole('radio', { name: /^off$/i }).click()
    await expect(page.locator('.sstatus')).toContainText(/the owl is off/i)
    await expect(page.getByRole('switch', { name: /^follow-up reminders$/i })).toHaveCount(0)
    await page.getByRole('radio', { name: /^on this mac$/i }).click()
    await expect(page.getByRole('switch', { name: /^follow-up reminders$/i })).toBeVisible()
  })
})
