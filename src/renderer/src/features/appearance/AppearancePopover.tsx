import { useEffect, useRef } from 'react'
import { usePaper } from '@renderer/stores/paper'
import { useT } from '@renderer/lib/i18n'
import { DensityPicker, ModePicker, ThemePicker } from './AppearanceControls'

/** Quick appearance switch under the top bar's palette button. */
export function AppearancePopover({ onClose }: { onClose: () => void }): React.JSX.Element {
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onDown = (e: MouseEvent): void => {
      const target = e.target as Node | null
      if (target && ref.current?.contains(target)) return
      if (target instanceof Element && target.closest('[data-appearance-trigger]')) return
      onClose()
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [onClose])
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
  }, [])
  return (
    <div
      ref={ref}
      className="appearance-popover overlay-card titlebar-no-drag"
      role="dialog"
      aria-label={t('appearanceHead')}
    >
      <div className="appearance-popover__label">{t('themePickHead')}</div>
      <ThemePicker withDescriptions={false} />
      <div className="appearance-popover__label">{t('modeHead')}</div>
      <ModePicker />
      <div className="appearance-popover__label">{t('densityHead')}</div>
      <DensityPicker />
      <button
        type="button"
        className="appearance-popover__more"
        onClick={() => {
          const paper = usePaper.getState()
          paper.setSetSel('appearance')
          paper.setView('settings')
          onClose()
        }}
      >
        {t('appearanceMore')}
      </button>
    </div>
  )
}
