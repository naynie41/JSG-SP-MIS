import { useQuery } from '@tanstack/react-query'
import { importApi } from '@/features/registry/api'
import { mdaApi } from './api'

/**
 * The action-required queue. Kept deliberately fresh — this drives a "do this now"
 * counter, so it refetches on focus and on a short interval rather than sitting on a
 * cached value while the officer works through the queue in another tab.
 */
export function useMdaActionRequired(enabled = true) {
  return useQuery({
    queryKey: ['mda-action-required'],
    queryFn: () => mdaApi.actionRequired(),
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchInterval: 120_000,
  })
}

/** Uploads that stop until someone acts: columns to match, or rows to review. */
export function useUploadsToFinish(enabled = true) {
  return useQuery({
    queryKey: ['imports', 'to-finish'],
    queryFn: async () => {
      const pages = await Promise.all(
        ['mapping_required', 'preview_ready'].map((status) => importApi.search({ page: 1, per_page: 1, status })),
      )
      return pages.reduce((sum, page) => sum + (page.pagination?.total ?? page.items.length), 0)
    },
    enabled,
  })
}
