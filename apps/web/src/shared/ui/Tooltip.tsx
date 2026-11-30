import { cloneElement, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useEscapeToClose } from './Overlays'
import { clampToViewport } from '@/shared/lib/viewport'

// Lightweight, instant tooltip. The app otherwise leans on native `title`, which
// is slow (~1s) and easy to miss; this shows immediately on hover/focus and
// renders in a PORTAL with position:fixed so it's never clipped by a scrolling
// or overflow-hidden ancestor (e.g. the Features list).
//
// Uses cloneElement so it adds NO wrapper element — the child keeps its exact
// classes, margins, and flex behavior.
//
// Position is CLAMPED to the viewport: the tip is measured after render (in a
// layout effect, before paint) and nudged inward so it can't be cut off at a
// window edge — e.g. a badge hugging the left edge of the Features column.

/** Distance from the anchor's edge to the tip. */
const GAP = 6
/** Keep-out from the viewport edges. Was the same constant as GAP, which meant
 *  a safe screen margin and a visual attachment distance could not be tuned
 *  apart. */
const EDGE = 8

/** Marks the element the tip should be POSITIONED against, when that isn't the
 *  whole hover target. A stage fact tile is ~90px tall and hovers as one piece
 *  (a 12px `?` is a poor mouse target), but measuring from the tile's bottom put
 *  the tip most of a tile below the `?` that advertised it — far enough to read
 *  as a detached box. Put this on the mark instead and the tip drops from the
 *  mark, while the whole tile still triggers it.
 *
 *  A string, not a ref, because `Tooltip` clones its child and owns no DOM node
 *  of its own — the lookup is one `querySelector` at hover time, on the element
 *  the pointer already entered. */
export const TOOLTIP_ANCHOR_ATTR = 'data-tooltip-anchor'

/** Gates the tip on something only the live layout knows — the caller's case is a
 *  row title clamped to two lines, where the full text is worth floating ONLY when
 *  the clamp actually cuts it. Measured at hover time, against the element the
 *  pointer entered, because that is the one moment the answer is reliable: at mount
 *  the pane may not have its final width, and a later web-font swap can re-cut a
 *  title without resizing anything an observer would see. */
export type TooltipGate = (el: Element) => boolean

export function Tooltip({
  label,
  placement = 'bottom',
  body,
  showIf,
  children,
}: {
  label: string
  body?: ReactNode
  placement?: 'top' | 'bottom'
  showIf?: TooltipGate
  children: ReactElement
}) {
  const [anchor, setAnchor] = useState<{ top: number; bottom: number; centerX: number } | null>(null)
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const tipId = useId()

  const dismissTimer = useRef<number | undefined>(undefined)
  const cancelDismiss = () => window.clearTimeout(dismissTimer.current)
  useEffect(() => cancelDismiss, [])

  const show = (el: Element) => {
    cancelDismiss()
    if (showIf && !showIf(el)) return
    // Position against the marked sub-element when the child names one; the
    // hover target stays whatever the caller wrapped.
    const r = (el.querySelector(`[${TOOLTIP_ANCHOR_ATTR}]`) ?? el).getBoundingClientRect()
    setAnchor({ top: r.top, bottom: r.bottom, centerX: r.left + r.width / 2 })
    setCoords(null)
  }
  const hide = () => { cancelDismiss(); setAnchor(null); setCoords(null) }
  const leave = () => {
    cancelDismiss()
    if (body) dismissTimer.current = window.setTimeout(hide, 140)
    else hide()
  }
  const rich = Boolean(body)
  useEscapeToClose(hide, rich && Boolean(anchor))

  // Measure the rendered tip and clamp it inside the viewport before paint.
  useLayoutEffect(() => {
    if (!anchor || !tipRef.current) return
    const tip = tipRef.current
    const rect = anchor
    function place() {
      const { width, height } = tip.getBoundingClientRect()
      const left = clampToViewport({ left: rect.centerX, right: rect.centerX }, width, 'center', window.innerWidth, EDGE)
      let top = placement === 'top' ? rect.top - GAP - height : rect.bottom + GAP
      if (top < EDGE) top = rect.bottom + GAP
      if (top + height > window.innerHeight - EDGE) top = Math.max(EDGE, rect.top - GAP - height)
      setCoords(previous => previous?.top === top && previous.left === left ? previous : { top, left })
    }
    place()
    // A mounted code editor can change size after its fonts and token styles arrive.
    if (rich && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(place)
      observer.observe(tip)
      return () => observer.disconnect()
    }
  }, [anchor, placement, label, rich])

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const props = (children as ReactElement<any>).props ?? {}
  const child = cloneElement(children as ReactElement<Record<string, unknown>>, {
    ...(body && anchor ? { 'aria-describedby': [props['aria-describedby'], tipId].filter(Boolean).join(' ') } : {}),
    onKeyDown: (e: { key: string }) => { if (!rich && e.key === 'Escape') hide(); props.onKeyDown?.(e) },
    onMouseEnter: (e: { currentTarget: Element }) => { show(e.currentTarget); props.onMouseEnter?.(e) },
    onMouseLeave: (e: unknown) => { leave(); props.onMouseLeave?.(e) },
    onFocus: (e: { currentTarget: Element }) => { show(e.currentTarget); props.onFocus?.(e) },
    onBlur: (e: unknown) => { hide(); props.onBlur?.(e) },
  })

  return (
    <>
      {child}
      {anchor && createPortal(
        <div
          ref={tipRef}
          className={rich ? 'cl-source-tooltip' : undefined}
          onMouseEnter={rich ? cancelDismiss : undefined}
          onMouseLeave={rich ? leave : undefined}
          role="tooltip"
          id={tipId}
          style={{
            position: 'fixed',
            top: coords?.top ?? anchor.bottom + GAP,
            // Measured at the viewport's left edge: at the anchor, a mark near the
            // right edge leaves the tip a few pixels to shrink into, so it wrapped
            // a word per line and kept that width once clamped back inside.
            left: coords?.left ?? 0,
            // Hidden for the one pre-paint commit before coords are measured, so
            // it never flashes at an unclamped position.
            visibility: coords ? 'visible' : 'hidden',
            zIndex: 300,
            pointerEvents: rich ? 'auto' : 'none',
            maxWidth: rich ? 'calc(100vw - 16px)' : 260,
            padding: rich ? 0 : '4px 8px',
            borderRadius: 6,
            fontSize: 11.5,
            lineHeight: 1.35,
            // `pre-line`, not `normal`, so a label can be a short legend: a verdict
            // line plus one line per symbol it explains. Newlines in the label are
            // kept, everything else still wraps exactly as before.
            whiteSpace: 'pre-line',
            background: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-default)',
            boxShadow: 'var(--shadow-popover)',
          }}
        >
          {rich ? <><div className="cl-source-tooltip-header">{label}</div>{body}</> : label}
        </div>,
        document.body,
      )}
    </>
  )
}

/** Makes the reason on a disabled form control reachable by hover. Native
 *  disabled controls do not reliably receive pointer events, so `title` and a
 *  tooltip cloned directly onto the control both become dead affordances. The
 *  wrapper owns hover while the control stays disabled and out of hit-testing.
 *  Enabled controls remain wrapper-free, preserving their normal layout. */
export function DisabledControlTooltip({
  children,
  wrapperClassName = 'inline-flex',
}: {
  children: ReactElement<{ disabled?: boolean; title?: string; style?: CSSProperties }>
  wrapperClassName?: string
}) {
  const { disabled, title, style } = children.props
  if (!disabled || !title) return children

  return (
    <Tooltip label={title}>
      <span className={wrapperClassName} style={{ cursor: 'help' }}>
        {cloneElement(children, { style: { ...style, pointerEvents: 'none' } })}
      </span>
    </Tooltip>
  )
}
