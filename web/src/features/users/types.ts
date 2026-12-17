import type { AuthUser } from '@/types/auth'

/** A user as returned by the admin /users endpoints (same shape as /auth/me). */
export type ManagedUser = AuthUser

export interface RoleOption {
  id: string
  key: string
  name: string
  requires_mfa: boolean
  /** Whether the role is MDA-scoped and must be assigned one (FR-UAM-02/03). */
  requires_mda: boolean
}

export interface TemporaryPassword {
  temporary_password: string
  temporary_password_expires_at: string | null
}

/** A new account, with the default password its holder signs in with once. */
export type CreatedUser = ManagedUser & TemporaryPassword

export interface CreateUserInput {
  name: string
  email: string
  role_id: string
  mda_id?: string
}

export interface UpdateUserInput {
  name?: string
  email?: string
  role_id?: string
  mda_id?: string | null
}
