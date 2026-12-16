import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { filterParams } from '@/features/dashboard/api'
import type { DashboardFilterValue } from '@/features/dashboard/types'
import { gisApi } from '@/features/gis/api'
import type { GisLevel } from '@/features/gis/types'

/** Area figures for the maps and lists, kept as fresh as the dashboard they sit beside. */
export function useAreas(level: GisLevel, filter: DashboardFilterValue, enabled: boolean) {
  return useQuery({
    queryKey: ['executive-areas', level, filter],
    queryFn: () => gisApi.coverage(level, filterParams(filter)),
    enabled,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  })
}
