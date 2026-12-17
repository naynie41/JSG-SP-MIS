import { z } from 'zod'

/**
 * Single user form schema mirroring StoreUserRequest / UpdateUserRequest.
 * There is no password: every new account starts on the server's default one.
 *
 * The MDA rule is a function of the SELECTED ROLE, not of the actor: an MDA Admin
 * must have an MDA, a state-level role must not (FR-UAM-02/03). It is checked in
 * `superRefine` against the submitted `role_id` rather than from a boolean captured
 * when the form mounted, so it cannot go stale when the role is changed mid-edit.
 *
 * @param mdaScopedRoleIds ids of roles carrying `requires_mda`, from `/roles`
 */
export function userSchema(mdaScopedRoleIds: readonly string[] = []) {
  return z
    .object({
      name: z.string().min(1, 'Name is required').max(255),
      email: z.string().min(1, 'Email is required').email('Enter a valid email'),
      role_id: z.string().uuid('Select a role'),
      mda_id: z.string().optional().or(z.literal('')),
    })
    .superRefine((data, ctx) => {
      const needsMda = mdaScopedRoleIds.includes(data.role_id)

      if (needsMda && !data.mda_id) {
        // Distinct from the select's own "Select an agency" placeholder, so the error
        // and the empty option can never be mistaken for one another.
        ctx.addIssue({ path: ['mda_id'], code: 'custom', message: 'Choose the MDA this user belongs to' })
      }

      if (!needsMda && data.mda_id) {
        ctx.addIssue({
          path: ['mda_id'],
          code: 'custom',
          message: 'This role works across all MDAs and cannot be assigned to one',
        })
      }
    })
}

export type UserFormValues = z.infer<ReturnType<typeof userSchema>>
