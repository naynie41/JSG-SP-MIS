import styles from './match.module.css'

interface MatchStrengthBandProps {
  score: number
  thresholds?: { review: number; auto_accept: number | null } | null
  /** An identifier settles it; strength does not apply. */
  deterministic?: boolean
}

const pct = (n: number) => `${Math.min(100, Math.max(0, n * 100))}%`

/**
 * How strong the match is, placed against the configured thresholds. The bare score is left
 * out on purpose: it invites trust in the number instead of a look at the fields.
 */
export function MatchStrengthBand({ score, thresholds, deterministic }: MatchStrengthBandProps) {
  if (deterministic) return <p>Their identifying details match, so this is the same person</p>
  if (!thresholds) return <p className={styles.quiet}>Match strength is not available</p>

  const { review, auto_accept: auto } = thresholds
  const verdict = auto != null && score >= auto ? 'Very strong match' : score >= review ? 'Strong match' : 'Weak match'

  return (
    <div className={styles.strength}>
      <p>{verdict}</p>
      <div className={styles.track} aria-hidden="true">
        <span className={styles.fill} style={{ width: pct(score) }} />
        <span className={styles.mark} style={{ left: pct(review) }} />
        {auto != null && <span className={styles.mark} style={{ left: pct(auto) }} />}
      </div>
    </div>
  )
}
