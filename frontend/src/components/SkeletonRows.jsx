import { Skeleton } from './Skeleton'

/**
 * Table-body loader: shimmer rows that mirror the column count so the table
 * keeps its layout while data loads.
 */
export default function SkeletonRows({ columns, count = 6 }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <tr key={i} className="border-b border-slate-100 dark:border-neutral-800">
          {columns.map((col, j) => (
            <td key={j} className="px-4 py-3.5">
              <Skeleton className={`h-4 ${j === 0 ? 'w-3/4' : 'w-1/2'}`} />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}
