import { useEffect } from 'react'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { BrandMark, ButtonLink, Icon } from '@/components'
import { DuplicateCheckIllustration, JigawaMap } from './JigawaMap'
import { LandingHeader } from './LandingHeader'
import { PublicFooter } from './PublicFooter'
import { JIGAWA_LGAS, STATE_CAPITAL } from './jigawaLgas'
import { LOGIN_PATH } from './landingConfig'
import { CAPABILITIES, FAQS, GRIEVANCE_ROUTE, HIGHLIGHTED_STEP, PILLARS, STAKEHOLDERS, STEPS } from './landingContent'
import styles from './landing.module.css'

/**
 * The public face of JIG-SPOTS (unauthenticated).
 *
 * This page reads NOTHING from the API. No query hooks, no counts, no coverage, no
 * programme names — an anonymous visitor is entitled to know what the system is for, not
 * what is in it, and everything in it is personal data about people who did not consent
 * to a public page (NDPA/NDPR). The map shows boundaries only; see {@link JigawaMap}.
 *
 * It also renders none of the authenticated shell — no nav rail, no top bar, no layout
 * that would try to resolve a session. It is a document with a door in it, and the door
 * is {@link LOGIN_PATH}.
 */
export function LandingPage() {
  const { hash } = useLocation()

  // Another public page links here as `/#section`. The router does not scroll to a hash
  // on its own, so arriving from the Resources header would otherwise land at the top.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])

  const lgaNames = JIGAWA_LGAS.map((lga) => lga.name)

  return (
    <div className={styles.page} id="top">
      <a href="#main" className={styles.skipLink}>
        Skip to content
      </a>

      <LandingHeader />

      <main id="main">
        {/* ──────────────────────────────────────────────────────────── Hero ── */}
        <section className={styles.hero} aria-labelledby="hero-heading">
          <div className={styles.heroInner}>
            <div>
              <h1 className={styles.heroTitle} id="hero-heading">
                One social protection register for every agency in Jigawa State
              </h1>
              <p className={styles.heroLead}>
                JIG-SPOTS is where the state’s ministries, departments and agencies record who they serve
                and what they deliver, so no household is enrolled twice and every programme can be
                accounted for.
              </p>
              <div className={styles.heroActions}>
                <ButtonLink to={LOGIN_PATH} size="lg" rightIcon={ArrowRight}>
                  Staff sign in
                </ButtonLink>
                <a href="#about" className={styles.heroSecondary}>
                  How JIG-SPOTS works
                </a>
              </div>
              <p className={styles.heroNote}>
                Looking to join a programme or raise a complaint? Contact the agency that runs the
                programme. This site has no public sign-up.
              </p>
            </div>

            <div className={styles.heroStage}>
              <JigawaMap />
              <DuplicateCheckIllustration />
            </div>
          </div>
        </section>

        {/* ─────────────────────────────────────────────────────────── About ── */}
        <section className={styles.section} id="about" aria-labelledby="about-heading">
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.sectionNumber}>01</span>
                <h2 className={styles.sectionTitle} id="about-heading">
                  One record, shared by the agencies that deliver it
                </h2>
              </div>
              <p className={styles.sectionLead}>
                Each agency used to keep its own list. The same household could be enrolled several times
                over while no one could see it happening. JIG-SPOTS replaces those separate lists with
                shared data under clear ownership.
              </p>
            </div>
            <div className={styles.sectionBody}>
              <ul className={styles.pillars}>
                {PILLARS.map((pillar) => (
                  <li key={pillar.title}>
                    <h3 className={styles.pillarTitle}>{pillar.title}</h3>
                    <p>{pillar.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ───────────────────────────────────────────────── What it provides ── */}
        <section className={styles.sectionWhite} id="programmes" aria-labelledby="provides-heading">
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.sectionNumber}>02</span>
                <h2 className={styles.sectionTitle} id="provides-heading">
                  What JIG-SPOTS provides
                </h2>
              </div>
              <p className={styles.sectionLead}>
                Five parts of one system, each used by the agencies and oversight bodies entitled to it.
              </p>
            </div>
            <div className={styles.sectionBody}>
              <ul className={styles.rows}>
                {CAPABILITIES.map((capability) => (
                  <li key={capability.title}>
                    <h3 className={styles.rowTitle}>
                      <span className={styles.iconTile} aria-hidden="true">
                        <Icon icon={capability.icon} size={20} />
                      </span>
                      {capability.title}
                    </h3>
                    <p>{capability.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ───────────────────────────────────────────────────── How it works ── */}
        <section className={styles.sectionDark} aria-labelledby="how-heading">
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.sectionNumber}>03</span>
                <h2 className={styles.sectionTitle} id="how-heading">
                  From a programme to the evidence it produces
                </h2>
              </div>
              <p className={styles.sectionLead}>
                Each step depends on the one before it: nothing is delivered to someone who is not
                registered, and no report comes before the delivery it describes.
              </p>
            </div>
            <ol className={styles.steps}>
              {STEPS.map((step, i) => (
                <li key={step.title} data-highlight={i === HIGHLIGHTED_STEP || undefined}>
                  <span className={styles.stepNode} aria-hidden="true">
                    {i + 1}
                  </span>
                  <h3 className={styles.stepTitle}>{step.title}</h3>
                  <p>{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ──────────────────────────────────────────────── Across the state ── */}
        <section className={styles.section} aria-labelledby="state-heading">
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.sectionNumber}>04</span>
                <h2 className={styles.sectionTitle} id="state-heading">
                  Built for all 27 local government areas
                </h2>
              </div>
              <p className={styles.sectionLead}>
                Programmes reach communities across the whole state. Where delivery has reached, and how
                far, is operational information. It is read inside the system by the people accountable
                for it, not published here.
              </p>
            </div>
            <div className={styles.sectionBody}>
              <div className={styles.lgaCard}>
                <ul className={styles.lgaList} aria-label="Local government areas of Jigawa State">
                  {lgaNames.map((name) => (
                    <li key={name} data-capital={name === STATE_CAPITAL || undefined}>
                      {name}
                      {name === STATE_CAPITAL && <span className={styles.lgaTag}>capital</span>}
                    </li>
                  ))}
                </ul>
                <p className={styles.lgaAside}>
                  <strong>Coverage by area</strong>
                  Maps with real figures for each LGA are available to authorised users after signing in.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ─────────────────────────────────────────────── Grievance redress ── */}
        <section className={styles.sectionWhite} id="grievance-redress" aria-labelledby="grm-heading">
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.sectionNumber}>05</span>
                <h2 className={styles.sectionTitle} id="grm-heading">
                  Raising a complaint
                </h2>
              </div>
              <p className={styles.sectionLead}>
                {/*
                 * No public "submit a grievance" control, deliberately. Intake runs through
                 * agency channels with an officer who can identify the person and the
                 * programme; a form here would collect personal data from an anonymous
                 * visitor into a queue with no owner.
                 */}
                If you have a question or complaint about a programme, raise it with the agency delivering
                it, through its grievance officer or intake desk. It is then logged in JIG-SPOTS and
                followed until it reaches an outcome, so nothing depends on who took the call.
              </p>
            </div>
            <div className={styles.sectionBody}>
              <ol className={styles.route} aria-label="How a complaint travels">
                {GRIEVANCE_ROUTE.map((stop) => (
                  <li key={stop.title} data-system={stop.system || undefined}>
                    <h3 className={styles.routeTitle}>{stop.title}</h3>
                    <p>{stop.body}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ──────────────────────────────────────────────────── Who uses it ── */}
        <section className={styles.section} id="contact" aria-labelledby="who-heading">
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.sectionNumber}>06</span>
                <h2 className={styles.sectionTitle} id="who-heading">
                  Who uses JIG-SPOTS
                </h2>
                <p className={styles.sideNote}>Each group sees only what its role allows.</p>
              </div>
              <ul className={styles.audiences}>
                {STAKEHOLDERS.map((stakeholder) => (
                  <li key={stakeholder.title}>
                    <span className={styles.iconTile} aria-hidden="true">
                      <Icon icon={stakeholder.icon} size={20} />
                    </span>
                    <h3 className={styles.audienceTitle}>{stakeholder.title}</h3>
                    <p>{stakeholder.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ───────────────────────────────────────────── Questions people ask ── */}
        <section className={styles.sectionWhite} id="faq" aria-labelledby="faq-heading">
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.sectionNumber}>07</span>
                <h2 className={styles.sectionTitle} id="faq-heading">
                  Questions people ask
                </h2>
                <p className={styles.sideNote}>
                  Most of what people need from social protection happens with the agency running the
                  programme. These answers say where.
                </p>
              </div>
              <ul className={styles.faqs}>
                {FAQS.map((faq) => (
                  <li key={faq.question}>
                    {/*
                     * A native <details>, not a scripted accordion: it opens with no
                     * JavaScript, is keyboard-operable and announced correctly with no ARIA
                     * of our own, and in-page search can find the answers.
                     */}
                    <details className={styles.faq}>
                      <summary className={styles.faqQuestion}>{faq.question}</summary>
                      <div className={styles.faqAnswer}>
                        <p>{faq.answer}</p>
                        {faq.link &&
                          (faq.link.to.startsWith('#') ? (
                            <a href={faq.link.to} className={styles.textLink}>
                              {faq.link.label}
                              <Icon icon={ArrowRight} size={15} aria-hidden="true" />
                            </a>
                          ) : (
                            <Link to={faq.link.to} className={styles.textLink}>
                              {faq.link.label}
                              <Icon icon={ArrowRight} size={15} aria-hidden="true" />
                            </Link>
                          ))}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ──────────────────────────────────────────────────── Staff sign in ── */}
        <section className={styles.section} aria-labelledby="access-heading">
          <div className={styles.wrap}>
            <div className={styles.access}>
              {/* The crest as a letterhead watermark. Decorative: the heading says whose door this is. */}
              <BrandMark size={300} className={styles.accessWatermark} />
              <div>
                <h2 className={styles.accessTitle} id="access-heading">
                  Staff sign in
                </h2>
                <p className={styles.accessLead}>
                  For staff of ministries, departments and agencies, and oversight bodies. Accounts are
                  issued by your organisation; there is no public sign-up.
                </p>
                <p className={styles.accessNote}>
                  <Icon icon={ShieldCheck} size={16} aria-hidden="true" />
                  Access is role-based, and every action is recorded in an audit trail
                </p>
              </div>
              <ButtonLink to={LOGIN_PATH} size="lg" rightIcon={ArrowRight}>
                Sign in to JIG-SPOTS
              </ButtonLink>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}
