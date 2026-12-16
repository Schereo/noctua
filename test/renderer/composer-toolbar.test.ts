import { beforeAll, describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MailComposerSurface } from '@renderer/features/composer/MailComposerSurface'
import { useI18n } from '@renderer/lib/i18n'

type Props = Parameters<typeof MailComposerSurface>[0]
const noop = (): void => {}

const render = (over: Partial<Props> = {}): string =>
  renderToStaticMarkup(
    createElement(MailComposerSurface, {
      variant: 'reply',
      document: { text: '', html: '' },
      activity: 'idle',
      recordingSeconds: 0,
      processingSeconds: 0,
      audioBars: [],
      placeholder: 'Write your reply',
      voiceTag: 'Work',
      signatureConfig: null,
      signatureText: '',
      canSend: false,
      onDocumentChange: noop,
      onStartDictation: noop,
      onStopDictation: noop,
      onCancelTransient: noop,
      owl: {
        note: '',
        unused: false,
        onNoteChange: noop,
        onAsk: noop,
        onUndo: noop,
        onTryAgain: noop
      },
      onSend: noop,
      onErrorMessage: noop,
      ...over
    } as Props)
  )

const count = (html: string, needle: string): number => html.split(needle).length - 1

describe('composer toolbar (audit B4)', () => {
  beforeAll(() => useI18n.setState({ lang: 'en' }))

  it('has one primary Send, a labelled Dictate and compact tools in one toolbar', () => {
    const html = render({ onAddFiles: noop })
    expect(count(html, 'composer-action--primary')).toBe(1)
    expect(html).toContain('role="toolbar"')
    expect(html).toContain('>Dictate<')
    expect(count(html, 'composer-action--tool')).toBe(2)
    expect(html).not.toContain('Let the owl write it')
  })

  it('puts the owl bar above the email, labelled as never sent', () => {
    const html = render()
    expect(html).toContain('Only the owl reads this')
    expect(html).toContain('aria-label="Note for the owl, never sent"')
    expect(html.indexOf('owl-bar__input')).toBeLessThan(html.indexOf('mail-composer__editor'))
    // The bar's only buttons ask or listen; none of them is the send action
    const bar = html.slice(
      html.indexOf('class="owl-bar-wrap"'),
      html.indexOf('mail-composer__editor-shell')
    )
    expect(bar).not.toContain('composer-action--primary')
  })

  it('says when a note to the owl is not used yet', () => {
    const owl = {
      note: 'shorter',
      unused: true,
      onNoteChange: noop,
      onAsk: noop,
      onUndo: noop,
      onTryAgain: noop
    }
    expect(render({ owl })).toContain('Your note to the owl is not used yet')
  })

  it('offers Undo and Try again after the owl wrote', () => {
    const html = render({ resultKind: 'generated', document: { text: 'Hi', html: '' } })
    expect(html).toContain('The owl wrote the reply below')
    expect(html).toContain('>Undo<')
    expect(html).toContain('>Try again<')
  })

  it('offers Close for an empty reply and Discard once there is text', () => {
    const empty = render({ onDiscard: noop, onClose: noop })
    expect(empty).toContain('>Close<')
    expect(empty).not.toContain('Discard draft')
    const typed = render({
      onDiscard: noop,
      onClose: noop,
      document: { text: 'Thanks', html: '' }
    })
    expect(typed).toContain('Discard draft')
    expect(typed).not.toContain('>Close<')
  })

  it('keeps the encryption band above the toolbar', () => {
    const html = render({
      securityControl: createElement('div', { className: 'band' }, 'Not encrypted')
    })
    expect(html.indexOf('Not encrypted')).toBeLessThan(html.indexOf('mail-composer__actions'))
  })
})
