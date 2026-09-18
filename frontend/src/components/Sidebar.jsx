import { useEffect, useMemo, useRef, useState } from 'react'

import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { GraduationCap, Info, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useEdgeAutoScroll } from '../hooks/useEdgeAutoScroll'
import { NAV_SECTIONS } from './nav'
import Tooltip from './Tooltip'

const WIDTH_KEY = 'gpms_sidebar_width'
export const MIN_W = 80 // icon rail
export const MAX_W = 400
export const DEFAULT_W = 288 // matches w-72
const LABEL_W = 160 // below this the text labels are hidden

// A section's list of nav links with a gliding active indicator: a soft pill
// sits behind the active row and animates (top/height) to the next active
// row when the route changes. Measured against the <ul> so each section
// keeps its own indicator; hidden when the section has no active link.
// (Uses aria-current="page", which react-router's NavLink sets for us.)
function NavList({ items, showLabels, onClose, t, dir, startIdx = 0, entrance = false }) {
  const ulRef = useRef(null)

  return (
    <ul ref={ulRef} className="relative space-y-0.5">



      {items.map(({ to, label, icon: Icon }, idx) => {
        const delay = `${0.5 + (startIdx + idx) * 0.15}s`
        return (
        <li key={to}>
          <NavLink
            to={to}
            onClick={() => { if (window.innerWidth < 1024) onClose() }}
            className={({ isActive }) =>
              `group relative z-0 flex items-center gap-3 rounded-[11px] px-3 py-2 text-sm font-medium transition-colors ${
                !showLabels ? 'lg:justify-center lg:px-0' : ''
              } ${
                isActive
                  ? 'text-brand-700 dark:text-brand-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon className={`${entrance ? 'shell-element-enter' : ''} h-4.5 w-4.5 shrink-0`} style={entrance ? { animationDelay: delay } : undefined} />
                <span className={`${entrance ? 'shell-element-enter' : ''} truncate ${!showLabels ? 'lg:hidden' : ''}`} style={entrance ? { animationDelay: delay } : undefined}>{t(label)}</span>
              </>
            )}
          </NavLink>
        </li>
        )
      })}
    </ul>
  )
}

// The sidebar's width is owned by Layout (the page column's offset is derived
// from it, so the content re-centers as the rail collapses); persisted here.
export function readWidth() {
  try {
    const raw = localStorage.getItem(WIDTH_KEY)
    if (raw !== null && raw !== '') {
      const n = Number(raw)
      if (Number.isFinite(n)) return Math.min(MAX_W, Math.max(MIN_W, Math.round(n)))
    }
  } catch {
    /* storage unavailable */
  }
  return DEFAULT_W
}

export default function Sidebar({ open, onToggle, onClose, width, onWidthChange, entrance = false, onResizingChange }) {
  const { permissions } = useAuth()
  const { t, dir } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()
  const [dragging, setDragging] = useState(false)
  const dragRef = useRef(null) // { startX, startW, moved, lastW }
  const widthRef = useRef(width)
  const pointerUsedRef = useRef(false) // guards onClick after pointer gestures
  const rafRef = useRef(null) // RAF-throttled state update during drag
  const navScroll = useEdgeAutoScroll({ edgeSize: 80, maxSpeed: 10, easing: 0.16 })
  const navRef = useRef(null)
  const [handlebar, setHandlebar] = useState({ top: 0, height: 0, visible: false })
  const [iconSpin, setIconSpin] = useState(false)

  // ----------------------------------------------------------------------
  // Ctrl+Arrow Up/Down page navigation (global, no hover needed): holding
  // Ctrl and pressing Arrow Down / Arrow Up jumps straight to the
  // next/previous sidebar page (in visual order — nav sections, then the
  // pinned About link at the bottom). Plain arrow keys keep their normal
  // behaviour, and the shortcut is ignored while typing in an editable
  // field (where Ctrl+Arrow normally moves the caret word-by-word).
  // ----------------------------------------------------------------------

  // The visible sidebar pages in DOM order, mirroring the permission filter
  // used to render the nav, plus the always-visible About footer link.
  const kbdTargets = useMemo(() => {
    const links = []
    for (const section of NAV_SECTIONS) {
      for (const item of section.items) {
        if (permissions.includes(item.perm)) links.push(item.to)
      }
    }
    links.push('/about')
    return links
  }, [permissions])

  useEffect(() => {
    function onNavKeyDown(e) {
      // Require Ctrl; ignore Alt/Meta so OS/window shortcuts aren't hijacked.
      if (!e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      // Back off if a focused component already handled the key (e.g. the
      // arrow-scroll areas on tables/modals) — never double-act.
      if (e.defaultPrevented) return
      // Never steal the arrows from an editable field.
      const target = e.target
      const tag = target?.tagName
      if (target?.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (kbdTargets.length === 0) return

      const down = e.key === 'ArrowDown'
      // Start from the current page; if it isn't a sidebar page, Arrow Down
      // goes to the first item and Arrow Up to the last one.
      let idx = kbdTargets.indexOf(location.pathname)
      if (idx === -1) idx = down ? -1 : kbdTargets.length
      const next = idx + (down ? 1 : -1)
      if (next < 0 || next >= kbdTargets.length) return

      e.preventDefault()
      navigate(kbdTargets[next])
      // The mobile drawer closes on navigation, like clicking a link.
      if (window.innerWidth < 1024) onClose?.()
    }
    window.addEventListener('keydown', onNavKeyDown)
    return () => window.removeEventListener('keydown', onNavKeyDown)
  }, [kbdTargets, location.pathname, navigate, onClose])

  // Mirror the width for handlers that need the latest value without re-rendering.
  useEffect(() => {
    widthRef.current = width
  }, [width])

  // Notify parent (Layout) when resizing state changes so it can disable transitions.
  useEffect(() => {
    onResizingChange?.(dragging)
  }, [dragging, onResizingChange])

  const persist = (w) => {
    try {
      localStorage.setItem(WIDTH_KEY, String(w))
    } catch {
      /* storage unavailable — keep state in-memory */
    }
  }

  // Prevent text selection while dragging.
  useEffect(() => {
    if (!dragging) return
    const prev = document.body.style.userSelect
    document.body.style.userSelect = 'none'
    return () => {
      document.body.style.userSelect = prev
    }
  }, [dragging])

  const showLabels = width >= LABEL_W
  // Icon rail: the sidebar is at its minimum width, so every label is hidden.
  const collapsed = width <= MIN_W + 1

  // Track active row across all sections for the persistent handlebar.
  const measureHandlebar = () => {
    const nav = navRef.current
    if (!nav) return
    const active = nav.querySelector('a[aria-current="page"]')
    if (!active) {
      setHandlebar((h) => (h.visible ? { ...h, visible: false } : h))
      return
    }
    const navRect = nav.getBoundingClientRect()
    const activeRect = active.getBoundingClientRect()
    setHandlebar({
      top: activeRect.top - navRect.top + nav.scrollTop,
      height: activeRect.height,
      visible: true,
    })
  }

  // Re-measure after route change (immediate — no transition)
  useEffect(() => {
    // Keyboard navigation may land on a row outside the visible nav area —
    // keep the newly active link in view ('nearest' never scrolls when the
    // row is already visible). Optional-call: jsdom has no scrollIntoView.
    navRef.current?.querySelector('a[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' })
    measureHandlebar()
  }, [location.pathname])

  // After collapse/expand toggle, wait for the CSS width transition to
  // finish before measuring — the nav rows reflow during the 1500ms
  // animation and getBoundingClientRect() returns mid-transition values.
  // We listen for transitionend on the sidebar wrapper and also keep a
  // timeout fallback in case the event doesn't fire.
  useEffect(() => {
    // The nav → aside → wrapper chain; the wrapper carries the width transition.
    const wrapper = navRef.current?.parentElement?.parentElement
    if (!wrapper) { measureHandlebar(); return }

    let done = false
    const finalize = () => {
      if (done) return
      done = true
      measureHandlebar()
    }

    const onTransitionEnd = (e) => {
      if (e.propertyName === 'width') finalize()
    }
    wrapper.addEventListener('transitionend', onTransitionEnd)
    // Fallback: if transitionend doesn't fire (e.g. no transition),
    // measure after a short delay.
    const fallback = setTimeout(finalize, 1600)

    return () => {
      wrapper.removeEventListener('transitionend', onTransitionEnd)
      clearTimeout(fallback)
    }
  }, [showLabels])

  // Standalone consumers that do not provide visibility control still use the
  // resize handle for the legacy width toggle behavior.
  const handleOpen = onToggle ? open : true
  const prevCollapsedRef = useRef(collapsed)

  // Trigger icon morph animation when the rail folds/unfolds (a desktop
  // concern — the drawer's slide is animated by the wrapper instead).
  useEffect(() => {
    if (prevCollapsedRef.current !== collapsed) {
      setIconSpin(true)
      const t = setTimeout(() => setIconSpin(false), 1400)
      return () => clearTimeout(t)
    }
    prevCollapsedRef.current = collapsed
  }, [collapsed])

  const onHandlePointerDown = (e) => {
    pointerUsedRef.current = true
    dragRef.current = { startX: e.clientX, startW: widthRef.current, moved: 0, lastW: widthRef.current }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* pointer already inactive — the button still receives its own events */
    }
    setDragging(true)
  }

  const onHandlePointerMove = (e) => {
    const d = dragRef.current
    if (!d) return
    const delta = dir === 'rtl' ? d.startX - e.clientX : e.clientX - d.startX
    d.moved = Math.max(d.moved, Math.abs(delta))
    const next = Math.round(Math.min(MAX_W, Math.max(MIN_W, d.startW + delta)))
    d.lastW = next
    // Throttle React state updates to animation frames — avoids re-rendering
    // the entire Layout tree on every raw pointermove event.
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null
      onWidthChange(next)
    })
  }

  const onHandlePointerEnd = () => {
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null }
    const d = dragRef.current
    dragRef.current = null
    setDragging(false)
    if (!d) return
    const cur = d.lastW ?? d.startW
    let next
    if (d.moved < 6) {
      // Plain click (no drag) — toggle between the icon rail and the default width.
      next = cur <= MIN_W + 1 ? DEFAULT_W : MIN_W
    } else {
      // Snap when the release point is near either edge.
      next = cur <= MIN_W + 24 ? MIN_W : cur >= MAX_W - 24 ? MAX_W : cur
    }
    onWidthChange(next)
    persist(next)
  }

  // Pointer gesture cancelled (OS gesture takeover, etc.) — keep the current width.
  // No composed click follows a cancel, so release the guard flag.
  const onHandlePointerCancel = () => {
    pointerUsedRef.current = false
    const d = dragRef.current
    dragRef.current = null
    setDragging(false)
    if (d && d.lastW != null) persist(d.lastW)
  }

  // Both collapse affordances — the full-width button at the bottom of the
  // sidebar and the stage handle on its edge — do exactly this: fold the
  // sidebar to the icon rail and back. Below lg there is no rail, so
  // "collapse" there means putting the phone drawer away instead.
  //
  // Desktop has no "hidden sidebar" state at all: the header's drawer button is
  // phone-only and Layout keeps the page offset at the sidebar's width, so
  // folding to the rail can never strand the user with no way back.
  const collapse = () => {
    if (window.innerWidth < 1024) {
      onClose?.()
      return
    }
    const next = collapsed ? DEFAULT_W : MIN_W
    onWidthChange(next)
    persist(next)
  }

  // Keyboard activation (Enter/Space). Pointer gestures set the guard ref so the
  // composed click after a drag/click is ignored instead of double-toggling.
  const onHandleClick = () => {
    if (pointerUsedRef.current) {
      pointerUsedRef.current = false
      return
    }
    collapse()
  }

  // Panel icon points toward the collapse direction; mirrored for RTL (the
  // sidebar sits on the right edge there, so the panel + arrow flip side).
  const CollapseIcon =
    dir === 'rtl' ? (collapsed ? PanelRightOpen : PanelRightClose) : collapsed ? PanelLeftOpen : PanelLeftClose

  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Fixed chrome column: full height, flush with the viewport edge, so it
          reads as one surface with the header beside it. This wrapper owns the
          width (--sidebar-w, resized by dragging) and the slide, which means
          ONE element serves both roles: the desktop sidebar and the phone
          drawer (w-72 there, the stored width from lg up). The collapse handle
          stays a sibling of the <aside> so it can poke past its edge. */}
      <div
        className={`fixed inset-y-0 start-0 z-50 w-72 print:hidden lg:w-[var(--sidebar-w)] ${
          // 300ms + the shared easing matches the page offset transition in
          // Layout, so the rail toggle re-centers the page in one motion.
          dragging ? '' : 'transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none'
        } ${
          // The slide is a PHONE-ONLY concern: from lg up the sidebar is the
          // shell's permanent column and must never be translated away (a
          // phone-width window that opens the nav and is then widened past lg
          // would otherwise leave the column off-screen with nothing left in
          // the header to bring it back). Hence max-lg: — at lg no translate
          // utility applies at all, in either direction.
          handleOpen ? 'translate-x-0' : 'max-lg:-translate-x-full max-lg:rtl:translate-x-full'
        }`}
        style={{ '--sidebar-w': `${width}px` }}
      >
        <aside
            className={`${entrance ? 'sidebar-entrance' : ''} shell-sidebar flex h-full w-full flex-col overflow-hidden`}
        >

        {/* Brand — the sidebar's own top row now (the standalone island is
            gone). Keeps the logo aura (.aurora-hover + .brand-logo) and the
            staggered shell entrance, and collapses to just the logo on the
            icon rail like it always did. `shell-brand-row`'s bottom hairline is
            the header's border continued across the corner (both rows are
            h-16), which is what makes the two read as one surface. */}
        <div
          className={`shell-brand-row aurora-hover relative flex h-16 shrink-0 items-center gap-3 ${
            showLabels ? 'px-5' : 'lg:justify-center lg:px-0'
          }`}
        >
          <span className="brand-logo shell-element-enter flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-sm shadow-brand-600/30">
            <GraduationCap className="h-5 w-5" />
          </span>
          <div className={`min-w-0 flex-1 ${showLabels ? '' : 'lg:hidden'}`}>
            <p className="shell-element-enter truncate text-sm font-bold text-slate-900 dark:text-white">{t('app.short')}</p>
            <p className="shell-element-enter shell-element-enter-delay-1 truncate text-[11px] text-slate-600 dark:text-neutral-400">{t('app.tagline')}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-neutral-800 lg:hidden"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation — filtered by permissions (FR-044). Scrolls internally
            (the sidebar is viewport-height); stable gutter keeps the thin
            scrollbar from shifting content when it appears. */}
        <nav
          ref={(el) => { navScroll.ref.current = el; navRef.current = el; }}
          onMouseMove={navScroll.onMouseMove}
          onMouseLeave={navScroll.onMouseLeave}
          className="sidebar-scroll relative flex-1 space-y-5 overflow-y-auto px-3 py-4 [scrollbar-gutter:stable]"
        >
          {/* Persistent nav-thumb — glides across all sections */}
          <span
            aria-hidden="true"
            className={`nav-thumb ${handlebar.visible ? 'nav-thumb-visible' : ''}`}
            style={{ top: handlebar.top, height: handlebar.height }}
          />
          {/* Persistent handlebar — glides across all sections */}
          <span
            aria-hidden="true"
            className={`nav-handlebar ${handlebar.visible ? 'nav-handlebar-visible' : ''}`}
            style={{ top: handlebar.top, height: handlebar.height }}
          />
          {(() => {
            let globalIdx = 0
            return NAV_SECTIONS.map((section) => {
              const items = section.items.filter((item) => permissions.includes(item.perm))
              if (items.length === 0) return null

              const titleDelay = `${0.5 + globalIdx * 0.15}s`
              const startIdx = globalIdx + 1
              globalIdx += 1 + items.length

              return (
                <div key={section.key}>
                  <p
                    className={`${entrance ? 'shell-element-enter' : ''} px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-500 ${
                      !showLabels ? 'lg:hidden' : ''
                    }`}
                    style={entrance ? { animationDelay: titleDelay } : undefined}
                  >
                    {t(section.key)}
                  </p>
                  <NavList items={items} showLabels={showLabels} onClose={onClose} t={t} dir={dir} startIdx={startIdx} entrance={entrance} />
                </div>
              )
            })
          })()}
        </nav>

        {/* Footer — About Us is app-level info (no permission), so it is
            pinned below the scrollable nav and always visible. */}
        <div className="shrink-0 border-t border-slate-200 p-2.5 dark:border-neutral-800">
          <NavLink
            to="/about"
            onClick={onClose}
            className={({ isActive }) =>
              `about-hover relative z-0 flex items-center gap-2.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors ${
                !showLabels ? 'lg:justify-center lg:px-0' : ''
              } ${
                isActive
                  ? 'text-brand-700 dark:text-brand-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-neutral-100'
              }`
            }
          >
            <Info className={`${entrance ? 'shell-element-enter' : ''} h-4 w-4 shrink-0`} style={entrance ? { animationDelay: '3.8s' } : undefined} />
            <span className={`${entrance ? 'shell-element-enter' : ''} truncate ${!showLabels ? 'lg:hidden' : ''}`} style={entrance ? { animationDelay: '3.8s' } : undefined}>{t('nav.about')}</span>
          </NavLink>

          {/* Collapse control, pinned to the bottom of the sidebar under the
              About link. The stage handle floating on the edge still offers
              the same click (and still drags to resize) — this one is the
              discoverable, full-width version, and it is the only collapse
              affordance below lg, where the handle is hidden. */}
          <button
            type="button"
            onClick={collapse}
            aria-label={collapsed ? t('common.expandMenu') : t('common.collapseMenu')}
            className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded-[11px] border border-slate-200 bg-white/70 text-[12px] font-semibold text-slate-500 transition hover:border-brand-300 hover:bg-white hover:text-slate-900 dark:border-neutral-700 dark:bg-neutral-800/50 dark:text-neutral-400 dark:hover:border-brand-600 dark:hover:text-white"
          >
            <CollapseIcon className={`${entrance ? 'shell-element-enter' : ''} h-4 w-4 shrink-0`} style={entrance ? { animationDelay: '4s' } : undefined} />
            <span className={`${entrance ? 'shell-element-enter' : ''} truncate ${!showLabels ? 'lg:hidden' : ''}`} style={entrance ? { animationDelay: '4s' } : undefined}>
              {collapsed ? t('common.expandMenu') : t('common.collapseMenu')}
            </span>
          </button>
        </div>

        </aside>

        {/* Resize / collapse handle (desktop only) — a floating circular
            button straddling the sidebar's edge, half poking out like a modern
            tab. It is a sibling of the <aside> (which clips its own contents)
            so it can extend past the edge, and it travels with the wrapper
            above when the sidebar slides away. Drag it to resize; a plain
            click collapses to the icon rail / expands back. */}
        <Tooltip content={t('common.resizeHint')}>
          <button
            onPointerDown={onHandlePointerDown}
            onPointerMove={onHandlePointerMove}
            onPointerUp={onHandlePointerEnd}
            onPointerCancel={onHandlePointerCancel}
            onClick={onHandleClick}
            className={`absolute -end-4 top-4 z-50 hidden h-8 w-8 touch-none items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm shadow-slate-900/5 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-105 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400 dark:hover:border-brand-600 dark:hover:bg-brand-950/50 dark:hover:text-brand-300 lg:flex ${
              dragging
                ? 'cursor-col-resize scale-105 border-brand-400 bg-brand-50 text-brand-600 dark:border-brand-500 dark:bg-brand-950/60 dark:text-brand-300'
                : 'cursor-col-resize'
            }`}
            aria-label={collapsed ? t('common.expandMenu') : t('common.collapseMenu')}
          >
            <CollapseIcon className={`h-4 w-4 ${iconSpin ? 'icon-morph' : ''}`} />
          </button>
        </Tooltip>
      </div>
    </>
  )
}
