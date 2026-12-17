import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BrandMark } from '@/components/BrandMark/BrandMark'
import { JIGAWA_LGAS, JIGAWA_VIEWBOX, STATE_CAPITAL } from '@/features/public/jigawaLgas'
import styles from './Login.module.css'

/** The brand panel beside a form, shared by signing in and choosing a new password. */
export function AuthPage({ backLink = false, children }: { backLink?: boolean; children: ReactNode }) {
  return (
    <div className={styles.page}>
      <aside className={styles.brand}>
        <p className={styles.govLine}>An official website of the Jigawa State Government</p>
        <Link to="/" className={styles.wordmark}>
          <BrandMark size={40} />
          <span className={styles.wordmarkText}>
            <strong>JIG-SPOTS</strong>
            <span className={styles.wordmarkSub}>Social Protection Operations and Tracking System</span>
          </span>
        </Link>

        <div className={styles.brandBody}>
          {/* Decorative: the landing page's LGA outline, with no data on it. */}
          <svg
            className={styles.map}
            viewBox={JIGAWA_VIEWBOX}
            preserveAspectRatio="xMinYMid meet"
            aria-hidden="true"
            focusable="false"
          >
            {JIGAWA_LGAS.map((lga) => (
              <path key={lga.name} d={lga.d} data-capital={lga.name === STATE_CAPITAL || undefined} />
            ))}
          </svg>
          <p className={styles.headline}>One social protection register for every agency in Jigawa State</p>
          <p className={styles.brandFoot}>
            The shared register every MDA works from, so the same person is not enrolled twice and
            the MDA that registered them keeps ownership.
          </p>
        </div>

        {backLink && (
          <Link to="/" className={styles.backLink}>
            <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
            Back to the home page
          </Link>
        )}
      </aside>

      <main className={styles.formSide}>{children}</main>
    </div>
  )
}
