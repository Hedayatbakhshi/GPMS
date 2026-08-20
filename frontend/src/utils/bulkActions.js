import { Trash2 } from 'lucide-react'

/**
 * Build the DataTable bulk-selection props for a deletable resource: a
 * checkbox column plus a "Delete selected" action that calls crud.removeMany
 * (best-effort per-row DELETE) and reports the outcome via the page's toast.
 *
 *   <DataTable {...bulkDelete(crud, t, toast, 'student_id', canDelete)} ... />
 *
 * Returns {} when the caller can't delete, so the table stays plain.
 */
export function bulkDelete(crud, t, toast, rowKey, canDelete = true, formatNumber = String) {
  if (!canDelete) return {}
  return {
    selectable: true,
    rowKey,
    bulkActions: [
      {
        key: 'delete',
        label: t('crud.deleteSelected'),
        icon: Trash2,
        variant: 'danger',
        // Best-effort delete: removeMany sends one DELETE per row;
        // if some fail (e.g. linked records), it reports partial success
        // instead of rolling back the whole batch.
        onClick: async (keys) => {
          const { removed, failed } = await crud.removeMany(keys)
          if (removed > 0) toast.success(t('crud.deletedMany').replace('{count}', formatNumber(removed)))
          if (failed > 0) toast.error(t('crud.deleteFailedMany').replace('{failed}', formatNumber(failed)))
        },
      },
    ],
  }
}
