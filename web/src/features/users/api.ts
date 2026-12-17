import { apiRequest } from '@/lib/api/client'
import type { CreatedUser, CreateUserInput, ManagedUser, RoleOption, TemporaryPassword, UpdateUserInput } from './types'

export type UserStatusAction = 'suspend' | 'deactivate' | 'activate'

export const userApi = {
  async list(): Promise<ManagedUser[]> {
    const { users } = await apiRequest<{ users: ManagedUser[] }>({ method: 'GET', url: '/users' })
    return users
  },
  create(input: CreateUserInput) {
    return apiRequest<CreatedUser>({ method: 'POST', url: '/users', data: input })
  },
  update(id: string, input: UpdateUserInput) {
    return apiRequest<ManagedUser>({ method: 'PATCH', url: `/users/${id}`, data: input })
  },
  changeStatus(id: string, action: UserStatusAction) {
    return apiRequest<ManagedUser>({ method: 'POST', url: `/users/${id}/${action}` })
  },
  /** Puts the account back on the default password (FR-UAM-06), returned for the administrator to pass on. */
  forcePasswordReset(id: string) {
    return apiRequest<{ message: string } & TemporaryPassword>({
      method: 'POST',
      url: `/users/${id}/force-password-reset`,
    })
  },
  resetMfa(id: string) {
    return apiRequest<{ message: string }>({ method: 'POST', url: `/users/${id}/reset-mfa` })
  },
  /**
   * Lift a failed-sign-in lockout (FR-UAM-06). Distinct from `status('activate')`:
   * a locked account is usually still `active`, and the two are cleared separately.
   */
  unlock(id: string) {
    return apiRequest<{ message: string; user: ManagedUser }>({ method: 'POST', url: `/users/${id}/unlock` })
  },
}

export const roleApi = {
  async list(): Promise<RoleOption[]> {
    const { roles } = await apiRequest<{ roles: RoleOption[] }>({ method: 'GET', url: '/roles' })
    return roles
  },
}
