import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/Toast/ToastProvider'
import { roleApi, userApi } from './api'
import { ApiError } from '@/types/api'
import type { UserStatusAction } from './api'
import type { CreateUserInput, UpdateUserInput } from './types'

const USERS_KEY = ['users'] as const
const ROLES_KEY = ['roles'] as const

export function useUsers(enabled = true) {
  return useQuery({ queryKey: USERS_KEY, queryFn: userApi.list, enabled })
}

export function useRoles(enabled = true) {
  return useQuery({ queryKey: ROLES_KEY, queryFn: roleApi.list, enabled, staleTime: 5 * 60_000 })
}

export function useCreateUser() {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: (input: CreateUserInput) => userApi.create(input),
    onSuccess: (user) => {
      qc.invalidateQueries({ queryKey: USERS_KEY })
      qc.invalidateQueries({ queryKey: ['admin-organizations'] })
      toast.success('User created', `${user.name} was added.`)
    },
  })
}

export function useUpdateUser() {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateUserInput }) => userApi.update(id, input),
    onSuccess: (user) => {
      qc.invalidateQueries({ queryKey: USERS_KEY })
      qc.invalidateQueries({ queryKey: ['admin-organizations'] })
      toast.success('User updated', `${user.name} was saved.`)
    },
  })
}

export function useUserStatus() {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: UserStatusAction }) => userApi.changeStatus(id, action),
    onSuccess: (user) => {
      qc.invalidateQueries({ queryKey: USERS_KEY })
      qc.invalidateQueries({ queryKey: ['admin-organizations'] })
      toast.success('User updated', `${user.name} is now ${user.status}.`)
    },
    onError: () => toast.error('Action failed', 'Please try again.'),
  })
}

export function useForcePasswordReset() {
  const toast = useToast()
  return useMutation({
    mutationFn: (id: string) => userApi.forcePasswordReset(id),
    // No toast on success: the caller shows the password in a dialog. The server's own
    // words on failure, since "not set up" is something the administrator can fix.
    onError: (error) =>
      toast.error('Password not reset', error instanceof ApiError ? error.message : 'Please try again.'),
  })
}

/** Lift a lockout after repeated failed sign-ins (FR-UAM-06). */
export function useUnlockUser() {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: (id: string) => userApi.unlock(id),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: USERS_KEY })
      qc.invalidateQueries({ queryKey: ['admin-organizations'] })
      // The server's own words: it distinguishes "was locked, now unlocked" from
      // "was not locked, attempts cleared", and the admin should hear which happened.
      toast.success('Account unlocked', result.message)
    },
    onError: () => toast.error('Could not unlock the account', 'Please try again.'),
  })
}

export function useResetMfa() {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: (id: string) => userApi.resetMfa(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: USERS_KEY })
      qc.invalidateQueries({ queryKey: ['admin-organizations'] })
      toast.success('MFA reset', 'The user will re-enrol at next sign-in if required.')
    },
    onError: () => toast.error('Action failed', 'Please try again.'),
  })
}
