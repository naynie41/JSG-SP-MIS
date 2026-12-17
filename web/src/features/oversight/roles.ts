/** Who follows the whole state's delivery without delivering: SP Coordination and M&E. */
export const OVERSIGHT_ROLES = ['sp_coordination', 'mne_officer'] as const

export function isOversightRole(roleKey: string | null | undefined): boolean {
  return (OVERSIGHT_ROLES as readonly string[]).includes(roleKey ?? '')
}
