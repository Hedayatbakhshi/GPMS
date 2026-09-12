/**
 * Skeleton loaders — shimmer placeholders shown while data loads. Pure CSS
 * (no animation library): a moving gradient tile over the base fill.
 * Mirrors the glass-card aesthetic used across the app.
 */

export function Skeleton({ className = '' }) {
  return <div aria-hidden className={`skeleton relative overflow-hidden rounded-md bg-slate-100 dark:bg-neutral-800 ${className}`} />
}

export function SkeletonText({ lines = 1, className = '' }) {
  return (
    <div className={`space-y-2 ${className}`}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className={`h-3.5 ${i === lines - 1 && lines > 1 ? 'w-2/3' : 'w-full'}`} />
      ))}
    </div>
  )
}

export function SkeletonCard({ className = '' }) {
  return (
    <div className={`card p-5 ${className}`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="mt-3 h-8 w-16" />
          <Skeleton className="mt-3 h-3 w-28" />
        </div>
        <Skeleton className="h-11 w-11 shrink-0 rounded-2xl" />
      </div>
    </div>
  )
}

/** Grid of stat-card skeletons — matches the dashboard's 4-column layout. */
export function SkeletonStatGrid({ count = 4, className = '' }) {
  return (
    <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 ${className}`}>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  )
}

/** Generic route-level loader: page title, then a card with table-ish rows
    and a pagination bar — matches the look of a typical CRUD list page. */
export function RouteSkeleton({ className = '' }) {
  return (
    <div className={`space-y-6 ${className}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Skeleton className="h-7 w-48" />
          <Skeleton className="mt-2 h-4 w-64 max-w-full" />
        </div>
        <Skeleton className="h-10 w-40 rounded-[11px]" />
      </div>
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2 dark:border-neutral-800">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-8 w-28 rounded-[11px]" />
        </div>
        <div className="divide-y divide-slate-100 dark:divide-neutral-800">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3.5">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="ms-auto h-4 w-16" />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 dark:border-neutral-800">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-8 w-40 rounded-[11px]" />
        </div>
      </div>
    </div>
  )
}

/** Full-page skeleton: title, a wide card, then a stat grid. */
export function SkeletonPage({ className = '' }) {
  return (
    <div className={`space-y-6 ${className}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Skeleton className="h-7 w-56" />
          <Skeleton className="mt-2 h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-5 w-44" />
      </div>
      <Skeleton className="h-28 w-full rounded-3xl" />
      <SkeletonStatGrid />
      <Skeleton className="h-44 w-full rounded-3xl" />
    </div>
  )
}
