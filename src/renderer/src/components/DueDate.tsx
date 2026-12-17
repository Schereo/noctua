import { dueLabel, useI18n } from '@renderer/lib/i18n'

/** A task's due date as plain words, red when it is past. No badge. */
export function DueDate({ due, done = false }: { due: string; done?: boolean }): React.JSX.Element {
  const lang = useI18n((s) => s.lang)
  const label = dueLabel(lang, due)
  return (
    <time className="due" dateTime={due} data-when={done ? 'done' : label.when} title={due}>
      {label.text}
    </time>
  )
}
