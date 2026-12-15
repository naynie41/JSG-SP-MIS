import { sentence } from '@/lib/utils/text'

/** The audit log's action keys in the words an administrator would use. */
const LABELS: Record<string, string> = {
  'auth.login': 'Signed in',
  'auth.login_failed': 'Sign-in failed',
  'auth.logout': 'Signed out',
  'auth.account_locked': 'Account locked',
  'mfa.enrolled': 'Two-factor set up',
  'mfa.disabled': 'Two-factor turned off',
  'mfa.challenge_failed': 'Two-factor code failed',
  'user.mfa_reset': 'Two-factor reset',
  'user.password_reset_forced': 'Password reset',
  'user.password_reset_cli': 'Password reset on the server',
}

/** 'mda.created' → 'MDA created'. Unknown actions are humanised, never dropped. */
export function auditAction(action: string): string {
  return LABELS[action] ?? sentence(action).replace(/\bmda(s?)\b/gi, 'MDA$1')
}
