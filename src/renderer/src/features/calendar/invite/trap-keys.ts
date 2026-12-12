/** Key handler for a panel: Tab stays inside it, Esc calls `onEscape`. */
export function trapKeys(
  panel: HTMLElement | null,
  onEscape: () => void,
  e: React.KeyboardEvent
): void {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    onEscape()
    return
  }
  if (e.key !== 'Tab' || !panel) return
  const items = [...panel.querySelectorAll<HTMLElement>('button:not(:disabled), textarea, a[href]')]
  if (items.length === 0) return
  const first = items[0]
  const last = items[items.length - 1]
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}
