import { Tooltip as TooltipPrimitive } from 'radix-ui'

/**
 * GPMS tooltip — Radix UI Tooltip (not a custom implementation), styled with
 * Tailwind to match the app's glass design language: a simple rounded dark
 * box (no arrow, no shadow). Use it for icon-only action buttons; keyboard
 * focus shows the tooltip immediately, pointer hover after `delayDuration`
 * (default 350ms). Radix positions the content with a collision-aware
 * Popper, so it flips/slides to stay inside the viewport.
 *
 * When `content` is falsy the children are returned untouched (no tooltip
 * wrapper), so conditional labels — e.g. `content={canView ? t('...') : null}`
 * — degrade to a plain button.
 *
 * @param {string|number|Element|null} [content]  Tooltip label; falsy = no tooltip.
 * @param {('top'|'right'|'bottom'|'left')} [side='top'] Preferred placement.
 * @param {number} [sideOffset=6] Gap between trigger and tooltip.
 * @param {number} [delayDuration=350] Hover delay in ms (spec: 300–500).
 */
export default function Tooltip({
  content,
  side = 'top',
  sideOffset = 6,
  delayDuration = 350,
  children,
  ...rest
}) {
  if (!content) return children

  return (
    // Provider is required by Radix (Root throws without it); including it
    // here keeps the component self-contained — no app-root wiring needed.
    <TooltipPrimitive.Provider>
      <TooltipPrimitive.Root delayDuration={delayDuration}>
        <TooltipPrimitive.Trigger asChild>
          <span onMouseUp={(e) => e.currentTarget.blur()}>{children}</span>
        </TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side={side}
            sideOffset={sideOffset}
            collisionPadding={8}
            className="z-50 max-w-xs select-none rounded-lg bg-gray-900 px-2.5 py-1.5 text-center text-xs font-medium text-white motion-reduce:animate-none data-[state=delayed-open]:animate-gpms-tip-in data-[state=instant-open]:animate-gpms-tip-in data-[state=closed]:animate-gpms-tip-out"
            {...rest}
          >
            {content}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  )
}
