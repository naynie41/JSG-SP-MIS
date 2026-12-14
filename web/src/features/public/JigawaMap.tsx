import { JIGAWA_LGAS, JIGAWA_VIEWBOX, STATE_CAPITAL } from './jigawaLgas'
import styles from './landing.module.css'

/**
 * The 27 LGAs of Jigawa State, drawn from the real boundaries: an outline, never a data map.
 *
 * Every area takes the same fill. The one exception is the state capital, picked out
 * because it is a fact of geography, not a figure. Nothing here is shaded, sized or
 * labelled by any count, and there is nothing to click. The authenticated coverage map is
 * where real figures live; if this ever needs to show one, it needs that route and its
 * cell-size guard, not a change here.
 */
export function JigawaMap() {
  return (
    <figure className={styles.mapFigure}>
      <svg
        className={styles.mapSvg}
        viewBox={JIGAWA_VIEWBOX}
        role="img"
        aria-label="Map of Jigawa State showing the boundaries of its 27 local government areas, with Dutse, the state capital, highlighted. It shows no programme data."
      >
        <g className={styles.mapAreas}>
          {JIGAWA_LGAS.map((lga) => (
            <path key={lga.name} d={lga.d} data-capital={lga.name === STATE_CAPITAL || undefined}>
              <title>{lga.name}</title>
            </path>
          ))}
        </g>
        <g className={styles.mapLabels} aria-hidden="true">
          {JIGAWA_LGAS.map((lga) => (
            <text
              key={lga.name}
              x={lga.label[0]}
              y={lga.label[1]}
              data-capital={lga.name === STATE_CAPITAL || undefined}
            >
              {lga.name}
            </text>
          ))}
        </g>
      </svg>
      <figcaption className={styles.mapCaption}>27 local government areas · Dutse, state capital</figcaption>
    </figure>
  )
}

/**
 * A drawing of the duplicate check: the moment the register exists for.
 *
 * Not a screenshot and not a record. The name and NIN are masks with no characters
 * behind them, the page fetches nothing, and the caption says what it is. Hidden from
 * assistive technology because the caption and the "What it provides" section already
 * say in words what the picture shows.
 */
export function DuplicateCheckIllustration() {
  return (
    <div className={styles.checkWrap}>
      <div className={styles.check} aria-hidden="true">
        <div className={styles.checkHead}>
          <span>Duplicate check</span>
          <span className={styles.checkHeadMeta}>before saving</span>
        </div>
        <dl className={styles.checkFields}>
          <dt>Name</dt>
          <dd>Amina Y•••••</dd>
          <dt>NIN</dt>
          <dd className={styles.checkMono}>••••• •••• ••</dd>
          <dt>LGA</dt>
          <dd>Hadejia</dd>
        </dl>
        <div className={styles.checkResult}>
          <strong>Already registered by another agency</strong>
          That agency keeps the record. You can ask to serve this person.
        </div>
        <div className={styles.checkActions}>
          <span className={styles.checkPrimary}>Request to serve</span>
          <span>Discard</span>
        </div>
      </div>
      <p className={styles.checkCaption}>Illustration of the duplicate check, not a real record</p>
    </div>
  )
}
