import { BrandMark } from '@/components'
import { PublicLink } from './LandingHeader'
import { FOOTER_LINKS } from './landingContent'
import styles from './landing.module.css'

/** The footer shared by every public page: landing and resources alike. */
export function PublicFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.wrap}>
        <div className={styles.footerTop}>
          <div>
            <PublicLink to="#top" className={styles.wordmark} aria-label="JIG-SPOTS, Jigawa State: home">
              <BrandMark size={40} />
              <span className={styles.wordmarkText}>
                <strong>JIG-SPOTS</strong>
                <span className={styles.wordmarkSub}>Jigawa State Government</span>
              </span>
            </PublicLink>
            <p className={styles.footerAbout}>
              The shared record through which the state’s ministries, departments and agencies coordinate,
              deliver and report on social protection.
            </p>
          </div>

          {FOOTER_LINKS.map((group) => (
            <nav key={group.heading} aria-label={group.heading}>
              <h2 className={styles.footerHeading}>{group.heading}</h2>
              <ul className={styles.footerList}>
                {group.links.map((link) => (
                  <li key={link.label}>
                    <PublicLink to={link.to} className={styles.footerLink}>
                      {link.label}
                    </PublicLink>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className={styles.footerBase}>
          <p>© 2026 Jigawa State Government</p>
          <p>Social Protection Operations and Tracking System</p>
        </div>
      </div>
    </footer>
  )
}
