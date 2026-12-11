// Line icons of the invitation screens. Decorative: the text beside them
// carries the meaning, so they are hidden from screen readers.

const common = {
  width: 14,
  height: 14,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.4,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false as const,
  className: 'iv-icon'
}

export type IconName =
  | 'mail'
  | 'server'
  | 'info'
  | 'camera'
  | 'check'
  | 'clock'
  | 'warning'
  | 'lock-open'
  | 'chevron'
  | 'trash'

const PATHS: Record<IconName, React.JSX.Element> = {
  mail: (
    <>
      <rect x="1.5" y="3" width="13" height="10" />
      <path d="M1.5 4l6.5 5 6.5-5" />
    </>
  ),
  server: (
    <>
      <rect x="2" y="2.5" width="12" height="4.5" />
      <rect x="2" y="9" width="12" height="4.5" />
      <path d="M4.5 4.75h.01M4.5 11.25h.01" />
    </>
  ),
  info: (
    <>
      <circle cx="8" cy="8" r="6.3" />
      <path d="M8 7.2v4M8 4.8h.01" />
    </>
  ),
  camera: (
    <>
      <rect x="1.5" y="4" width="9" height="8" />
      <path d="M10.5 7l4-2.2v6.4l-4-2.2" />
    </>
  ),
  check: <path d="M3 8.5l3.2 3.2L13 4.5" />,
  clock: (
    <>
      <circle cx="8" cy="8" r="6.3" />
      <path d="M8 4.5V8l2.4 1.6" />
    </>
  ),
  warning: (
    <>
      <path d="M8 2l6.5 11.5h-13z" />
      <path d="M8 6.5v3.2M8 11.6h.01" />
    </>
  ),
  'lock-open': (
    <>
      <rect x="3" y="7" width="10" height="7" />
      <path d="M5.5 7V4.8a2.5 2.5 0 0 1 4.8-1" />
    </>
  ),
  chevron: <path d="M4 6l4 4 4-4" />,
  trash: (
    <>
      <path d="M2.5 4.5h11M6 4.5V2.8h4v1.7M4 4.5l.7 9h6.6l.7-9" />
      <path d="M6.7 7v4M9.3 7v4" />
    </>
  )
}

export function Icon({ name }: { name: IconName }): React.JSX.Element {
  return <svg {...common}>{PATHS[name]}</svg>
}
