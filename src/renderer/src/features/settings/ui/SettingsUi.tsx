import { useId } from 'react'
import { useT } from '@renderer/lib/i18n'
import { useExpertSettings } from './useSetting'

// Building blocks of every settings page. No cards: a group is a heading with
// space above it, its rows are split by hairlines, and each row is the same
// shape (label and a line of description on the left, the control on the
// right). Expert rows and groups render only while "Show expert settings" is on.

export function SettingsPage({
  title,
  sub,
  children
}: {
  title: string
  sub: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="sp">
      <h1 className="sp__title">{title}</h1>
      <p className="sp__sub">{sub}</p>
      {children}
    </div>
  )
}

function ExpertTag(): React.JSX.Element {
  const t = useT()
  return <span className="sp__tag">{t('setExpertTag')}</span>
}

/** A titled group of rows. `expert` hides the whole group until expert settings are on. */
export function Group({
  id,
  title,
  expert = false,
  children
}: {
  id?: string
  title: string
  expert?: boolean
  children: React.ReactNode
}): React.JSX.Element | null {
  const [expertOn] = useExpertSettings()
  const headId = useId()
  if (expert && !expertOn) return null
  return (
    <section className="sg" data-setting={id} aria-labelledby={headId}>
      <h2 className="sg__head" id={headId}>
        {title}
        {expert && <ExpertTag />}
      </h2>
      <div className="sg__rows">{children}</div>
    </section>
  )
}

/**
 * One setting: label and description left, control right. `sub` indents it
 * under the row above (it only exists while that one is on). `children` is the
 * control; `below` is content that needs the full width (a list, a form).
 */
export function Row({
  id,
  label,
  desc,
  expert = false,
  sub = false,
  labelFor,
  children,
  below
}: {
  id?: string
  label: React.ReactNode
  desc?: React.ReactNode
  expert?: boolean
  sub?: boolean
  /** id of a text field the label names */
  labelFor?: string
  children?: React.ReactNode
  below?: React.ReactNode
}): React.JSX.Element | null {
  const [expertOn] = useExpertSettings()
  if (expert && !expertOn) return null
  const Label = labelFor ? 'label' : 'div'
  return (
    <div className="sr" data-setting={id} data-sub={sub || undefined}>
      <div className="sr__main">
        <div className="sr__text">
          <Label className="sr__label" htmlFor={labelFor}>
            {label}
            {expert && <ExpertTag />}
          </Label>
          {desc && <div className="sr__desc">{desc}</div>}
        </div>
        {children !== undefined && <div className="sr__control">{children}</div>}
      </div>
      {below && <div className="sr__below">{below}</div>}
    </div>
  )
}

/** Full-width content in a group (a list of accounts, keys, rules), split like a row. */
export function Block({
  id,
  expert = false,
  children
}: {
  id?: string
  expert?: boolean
  children: React.ReactNode
}): React.JSX.Element | null {
  const [expertOn] = useExpertSettings()
  if (expert && !expertOn) return null
  return (
    <div className="sr sr--block" data-setting={id}>
      {children}
    </div>
  )
}

/** On/off switch; `label` is what a screen reader announces with its state. */
export function Switch({
  checked,
  onChange,
  label,
  disabled = false
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      className="sw"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    />
  )
}

export interface Choice<T extends string> {
  value: T
  label: string
}

/** Two or three choices side by side (radio group). */
export function Segmented<T extends string>({
  value,
  choices,
  onChange,
  label
}: {
  value: T
  choices: readonly Choice<T>[]
  onChange: (next: T) => void
  label: string
}): React.JSX.Element {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {choices.map((c) => (
        <button
          key={c.value}
          type="button"
          role="radio"
          aria-checked={value === c.value}
          onClick={() => onChange(c.value)}
        >
          {c.label}
        </button>
      ))}
    </div>
  )
}

/** A choice from a longer list: plain text with a chevron, no box. */
export function Select<T extends string>({
  value,
  choices,
  onChange,
  label
}: {
  value: T
  choices: readonly Choice<T>[]
  onChange: (next: T) => void
  label: string
}): React.JSX.Element {
  return (
    <select
      className="ssel"
      aria-label={label}
      value={value}
      onChange={(e) => {
        const next = choices.find((c) => c.value === e.target.value)
        if (next) onChange(next.value)
      }}
    >
      {choices.map((c) => (
        <option key={c.value} value={c.value}>
          {c.label}
        </option>
      ))}
    </select>
  )
}

/** An action as accent text ("Change", "Test", "Add a room"). */
export function LinkButton({
  onClick,
  children,
  disabled = false,
  tone = 'accent',
  label
}: {
  onClick: () => void
  children: React.ReactNode
  disabled?: boolean
  tone?: 'accent' | 'danger'
  /** accessible name when the text alone is ambiguous */
  label?: string
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="slink"
      data-tone={tone}
      disabled={disabled}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

/** A quiet line of text inside a group (what happens, why something is hidden). */
export function Note({
  children,
  tone
}: {
  children: React.ReactNode
  tone?: 'danger' | 'success'
}): React.JSX.Element {
  return (
    <p className="snote" data-tone={tone} role={tone === 'danger' ? 'alert' : undefined}>
      {children}
    </p>
  )
}

/** Status line with a coloured dot, like the top bar's AI dot. */
export function StatusLine({
  tone,
  title,
  detail,
  children
}: {
  tone: 'ok' | 'cloud' | 'down' | 'off'
  title: string
  detail?: string
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="sstatus" data-tone={tone}>
      <span className="sstatus__dot" aria-hidden="true" />
      <div className="sstatus__text">
        <div className="sstatus__title">{title}</div>
        {detail && <div className="sstatus__detail">{detail}</div>}
      </div>
      {children}
    </div>
  )
}
