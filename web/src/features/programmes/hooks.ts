import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/Toast/ToastProvider'
import { activityApi, assignmentApi, enrollmentApi, programmeApi } from './api'
import type { ProgrammeListParams } from './api'
import type { ActivityInput, ProgrammeInput } from './types'
import { ApiError } from '@/types/api'

/* ------------------------------------------------------------------ programmes */

export function useProgrammes(params: ProgrammeListParams, enabled = true) {
  return useQuery({ queryKey: ['programmes', params], queryFn: () => programmeApi.list(params), enabled })
}

/**
 * Every programme, however many pages that takes. The API serves at most 100 a page, so a
 * screen that filters or counts the whole catalogue cannot stop at the first one.
 */
export function useAllProgrammes(enabled = true) {
  return useQuery({
    queryKey: ['programmes', 'all'],
    queryFn: async () => {
      const first = await programmeApi.list({ page: 1, per_page: 100 })
      const pages = first.pagination?.total_pages ?? 1
      const rest = await Promise.all(
        Array.from({ length: pages - 1 }, (_, index) => programmeApi.list({ page: index + 2, per_page: 100 })),
      )
      return [first, ...rest].flatMap((page) => page.items)
    },
    enabled,
  })
}

export function useProgramme(id: string | undefined, enabled = true) {
  return useQuery({ queryKey: ['programme', id], queryFn: () => programmeApi.get(id!), enabled: enabled && Boolean(id) })
}

/** The active catalog (for the activity programme dropdown + read-only labels). */
export function useProgrammeCatalog(enabled = true) {
  return useQuery({ queryKey: ['programme-catalog'], queryFn: () => programmeApi.catalog(), enabled })
}

export function useProgrammeBudget(id: string | undefined, enabled = true) {
  return useQuery({ queryKey: ['programme-budget', id], queryFn: () => programmeApi.budget(id!), enabled: enabled && Boolean(id) })
}

export function useSaveProgramme() {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: ProgrammeInput }) =>
      id ? programmeApi.update(id, input) : programmeApi.create(input),
    onSuccess: (programme) => {
      qc.invalidateQueries({ queryKey: ['programmes'] })
      qc.invalidateQueries({ queryKey: ['programme', programme.id] })
      toast.success('Programme saved', programme.name)
    },
  })
}

/* ----------------------------------------------------------------- assignment */

/** What one MDA is assigned (§10, revised 2026-11-05). Catalogue administrators only. */
export function useMdaAssignments(mdaId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['mda-assignments', mdaId],
    queryFn: () => assignmentApi.forMda(mdaId!),
    enabled: enabled && Boolean(mdaId),
  })
}

/**
 * Save an MDA's assignments.
 *
 * Invalidates `programmes` and `programme-catalog` as well as the assignment list:
 * assigning changes what the MDA's own pages and every programme dropdown show, and
 * an administrator who assigns a programme then switches to that MDA's console should
 * not be looking at the list from before they saved.
 *
 * A 409 (the MDA still runs something being unassigned) is deliberately NOT toasted
 * here. It names the blocking activities, and the caller shows them in place — a toast
 * would say "failed" and throw away the only part the administrator can act on.
 */
export function useSaveMdaAssignments() {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: ({ mdaId, programmeIds }: { mdaId: string; programmeIds: string[] }) =>
      assignmentApi.set(mdaId, programmeIds),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ['mda-assignments', result.mda.id] })
      qc.invalidateQueries({ queryKey: ['admin-organizations'] })
      qc.invalidateQueries({ queryKey: ['programmes'] })
      qc.invalidateQueries({ queryKey: ['programme-catalog'] })

      const added = result.assigned.length
      const removed = result.unassigned.length
      if (added === 0 && removed === 0) {
        toast.success('No change', `${result.mda.name} already offered exactly these ${result.total} programmes.`)
        return
      }
      const parts = []
      if (added > 0) parts.push(`${added} assigned`)
      if (removed > 0) parts.push(`${removed} removed`)
      toast.success(`${result.mda.name} updated`, `${parts.join(', ')}. Now offering ${result.total}.`)
    },
  })
}

/**
 * Decide an MDA's programme, or offer it again. One mutation for the three moves
 * so every one of them refreshes the same lists — the queue the System
 * Administrator is looking at, and the MDA's own programmes page.
 */
export function useProgrammeDecision() {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: ({ id, action, note }: { id: string; action: 'approve' | 'reject' | 'submit'; note?: string }) => {
      if (action === 'approve') return programmeApi.approve(id, note)
      if (action === 'reject') return programmeApi.reject(id, note ?? '')
      return programmeApi.submit(id)
    },
    onSuccess: (programme, { action }) => {
      qc.invalidateQueries({ queryKey: ['programmes'] })
      qc.invalidateQueries({ queryKey: ['programme', programme.id] })
      qc.invalidateQueries({ queryKey: ['programme-catalog'] })
      const said = action === 'approve' ? 'Programme approved' : action === 'reject' ? 'Programme sent back' : 'Sent for approval'
      toast.success(said, programme.name)
    },
    onError: (error) => {
      toast.error('Could not save the decision', error instanceof ApiError ? error.message : 'Please try again.')
    },
  })
}

export function useArchiveProgramme() {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: (id: string) => programmeApi.archive(id),
    onSuccess: (programme) => {
      qc.invalidateQueries({ queryKey: ['programmes'] })
      qc.invalidateQueries({ queryKey: ['programme', programme.id] })
      toast.success('Programme archived', programme.name)
    },
    // The server refuses with 409 and NAMES the activities still running under the
    // programme. Without this the refusal was swallowed and the button just appeared
    // to do nothing — the blocking list is the whole point of the block.
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'PROGRAMME_HAS_ACTIVE_ACTIVITIES') {
        const blockers = error.details.map((d) => d.message).join('; ')
        toast.error('Cannot archive yet', blockers !== '' ? blockers : error.message)
        return
      }
      toast.error(
        'Could not archive',
        error instanceof ApiError ? error.message : 'Please try again.',
      )
    },
  })
}

/* ------------------------------------------------------------------ activities */

export function useActivities(programmeId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['activities', programmeId],
    queryFn: () => activityApi.listForProgramme(programmeId!),
    enabled: enabled && Boolean(programmeId),
  })
}

/** All activities the caller's MDA owns, across catalog programmes and however many pages. */
export function useAllActivities(enabled = true) {
  return useQuery({
    queryKey: ['activities', 'all'],
    queryFn: async () => {
      const first = await activityApi.list()
      const pages = first.pagination?.total_pages ?? 1
      const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, index) => activityApi.list(index + 2)))
      return { ...first, items: [first, ...rest].flatMap((page) => page.items) }
    },
    enabled,
  })
}

/** The partners an activity can be linked to. Fetched only once "partner" is chosen. */
export function useFundingPartners(enabled = true) {
  return useQuery({
    queryKey: ['activity-funding-partners'],
    queryFn: () => activityApi.fundingPartners(),
    enabled,
    staleTime: 5 * 60_000,
  })
}

export function useActivity(id: string | undefined, enabled = true) {
  return useQuery({ queryKey: ['activity', id], queryFn: () => activityApi.get(id!), enabled: enabled && Boolean(id) })
}

/**
 * Save an activity. Pass a fixed `programmeId` (from a programme detail page) or
 * omit it and let the form's programme dropdown supply `input.programme_id`.
 */
export function useSaveActivity(programmeId?: string) {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: ActivityInput }) =>
      id ? activityApi.update(id, input) : activityApi.create({ ...input, programme_id: input.programme_id ?? programmeId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['activities'] }) // covers per-programme + all-activities lists
      toast.success('Activity saved')
    },
  })
}

export function useArchiveActivity() {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: (id: string) => activityApi.archive(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['activities'] })
      toast.success('Activity archived', 'It is filed away, not deleted. You can restore it.')
    },
    // The server refuses while a request-to-serve is unanswered, and names the count.
    // Showing its message beats a generic failure the officer cannot act on.
    onError: (error) =>
      toast.error('Could not archive this activity', error instanceof ApiError ? error.message : 'Please try again.'),
  })
}

/** Undo an archive. The activity returns to COMPLETED, never straight back to active. */
export function useRestoreActivity() {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: (id: string) => activityApi.restore(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['activities'] })
      toast.success('Activity restored', 'It is back in the list as completed.')
    },
    onError: (error) => toast.error('Could not restore this activity', error instanceof ApiError ? error.message : 'Please try again.'),
  })
}

/* ----------------------------------------------------------------- enrollments */

export function useEnrollments(programmeId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['enrollments', programmeId],
    queryFn: () => enrollmentApi.listForProgramme(programmeId!),
    enabled: enabled && Boolean(programmeId),
  })
}

export function useEnroll(programmeId: string) {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: (input: { beneficiary_id?: string; household_id?: string; activity_id?: string }) =>
      enrollmentApi.enroll(programmeId, input),
    onSuccess: (enrollment) => {
      qc.invalidateQueries({ queryKey: ['enrollments', programmeId] })
      toast.success('Enrolled', enrollment.eligibility_flagged ? 'Enrolled with an eligibility flag.' : undefined)
    },
  })
}

export function useBulkEnroll(programmeId: string) {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: (input: { beneficiary_ids?: string[]; household_ids?: string[]; activity_id?: string }) =>
      enrollmentApi.bulk(programmeId, input),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ['enrollments', programmeId] })
      toast.success('Bulk enrollment done', `${result.enrolled} enrolled · ${result.skipped} skipped · ${result.rejected} rejected`)
    },
  })
}

export function useUpdateEnrollment(programmeId: string) {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: ({ id, status, exit_reason }: { id: string; status: string; exit_reason?: string }) =>
      enrollmentApi.update(id, { status, exit_reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['enrollments', programmeId] })
      toast.success('Enrollment updated')
    },
  })
}
