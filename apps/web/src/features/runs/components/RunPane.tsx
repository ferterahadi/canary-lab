import type { ReactNode } from 'react'

export function RunPane({
  heading,
  actions,
  scroll = true,
  children,
}: {
  heading: string
  actions?: ReactNode
  /** `false` for panes that own their own scroller (xterm, agent timeline). */
  scroll?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      <header className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-default)]">
        <h2 className="m-0 max-w-full shrink-0 truncate text-[13px] font-semibold" title={heading}>{heading}</h2>
        {actions && <div className="flex min-w-0 items-center justify-end gap-2">{actions}</div>}
      </header>
      <RunPaneBody scroll={scroll}>{children}</RunPaneBody>
    </div>
  )
}

function RunPaneBody({ scroll, padded, children }: { scroll: boolean; padded?: boolean; children: ReactNode }) {
  return (
    <div
      className={`min-h-0 flex-1 ${scroll ? 'overflow-y-auto scrollbar-thin' : 'overflow-hidden rounded-md'}${padded ? ' p-4' : ''}`}
      style={scroll ? { scrollbarGutter: 'stable' } : undefined}
    >
      {children}
    </div>
  )
}

/** The dialog supplies its own heading and padding for embedded content. */
export function Frame({ framed, children }: { framed: boolean; children: ReactNode }) {
  return framed ? (
    <div className="flex h-full min-h-0 flex-col">
      <RunPaneBody scroll padded>{children}</RunPaneBody>
    </div>
  ) : <>{children}</>
}
