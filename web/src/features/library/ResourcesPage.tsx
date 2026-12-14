import { useMemo, useState } from 'react'
import { Download, ExternalLink, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BrandMark } from '@/components'
import { Icon } from '@/components/Icon/Icon'
import { Spinner } from '@/components/Spinner/Spinner'
import { LandingHeader } from '@/features/public/LandingHeader'
import { PublicFooter } from '@/features/public/PublicFooter'
import { fileKindLabel, formatBytes, formatPublished } from './format'
import { usePublicLibrary } from './hooks'
import type { PublicResource } from './types'
import styles from './resources.module.css'

/**
 * The public resource library (FR-RES-04) — the only page in JIG-SPOTS that renders
 * real content to someone who is not signed in.
 *
 * Written for a member of the public, not an officer: no jargon, no system state, and
 * every document says what it is and how big before anyone commits to a download on a
 * metered connection. Filtering happens in the browser over one response, because the
 * library is small and editorial and an unauthenticated endpoint is the last place to
 * send a request per keystroke.
 *
 * Four states, and each says something different and true: loading, a failed request
 * (not an empty library), an empty library (nothing published yet), and filters that
 * match nothing (the library has documents, just not these).
 */
export function ResourcesPage() {
  const { data, isLoading, isError, refetch, isFetching } = usePublicLibrary()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')

  // Memoised because `?? []` mints a new array on every render while the query is
  // loading, which would re-run the filters below for nothing.
  const all = useMemo(() => data?.items ?? [], [data])

  // Only categories that hold something: a tab that always leads to nothing is a dead end.
  const tabs = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of all) counts.set(r.category, (counts.get(r.category) ?? 0) + 1)

    return (data?.categories ?? [])
      .filter((c) => counts.has(c.key))
      .map((c) => ({ ...c, count: counts.get(c.key) ?? 0 }))
  }, [all, data])

  const matching = useMemo(() => {
    const term = search.trim().toLowerCase()

    return all.filter((r) => {
      if (category !== '' && r.category !== category) return false
      if (term === '') return true

      return (
        r.title.toLowerCase().includes(term) ||
        (r.description ?? '').toLowerCase().includes(term) ||
        r.category_label.toLowerCase().includes(term)
      )
    })
  }, [all, search, category])

  const featured = matching.filter((r) => r.featured)
  const rest = matching.filter((r) => !r.featured)
  const hasLibrary = !isLoading && !isError && all.length > 0

  const clearFilters = () => {
    setSearch('')
    setCategory('')
  }

  return (
    <div className={styles.page}>
      <LandingHeader />

      <div className={styles.hero}>
        <div className={styles.wrap}>
          <p className={styles.crumb}>
            <Link to="/">Home</Link> / Resources
          </p>
          <h1 className={styles.heroTitle}>Resources</h1>
          <p className={styles.heroLead}>
            Policies, guidelines, tools and reports that support social protection across Jigawa State.
            Anyone can read and download them, without an account.
          </p>

          {hasLibrary && (
            <>
              <div className={styles.search} role="search">
                <Icon icon={Search} size={18} className={styles.searchIcon} aria-hidden="true" />
                <input
                  type="search"
                  className={styles.searchInput}
                  placeholder="Search by title or topic"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search resources"
                />
              </div>

              <div className={styles.tabs} role="group" aria-label="Filter by category">
                <CategoryTab label="All" count={all.length} active={category === ''} onSelect={() => setCategory('')} />
                {tabs.map((tab) => (
                  <CategoryTab
                    key={tab.key}
                    label={tab.label}
                    count={tab.count}
                    active={category === tab.key}
                    onSelect={() => setCategory(tab.key)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <main className={styles.body}>
        <div className={styles.wrap}>
          {isLoading && (
            <div className={styles.centered}>
              <Spinner size={24} label="Loading resources" />
            </div>
          )}

          {/* A failed request is not an empty library. Saying "nothing published" here
              would tell a visitor something untrue about what the State publishes. */}
          {isError && (
            <div className={styles.statePanel} role="alert">
              <h2 className={styles.stateTitle}>Resources could not be loaded</h2>
              <p className={styles.stateText}>
                This is a connection problem, not an empty library. Please try again shortly.
              </p>
              <button type="button" className={styles.stateAction} onClick={() => refetch()} disabled={isFetching}>
                {isFetching ? 'Trying again…' : 'Try again'}
              </button>
            </div>
          )}

          {!isLoading && !isError && all.length === 0 && <EmptyLibrary />}

          {hasLibrary && matching.length === 0 && (
            <div className={styles.statePanel}>
              <h2 className={styles.stateTitle}>No resources match your filters</h2>
              <p className={styles.stateText}>
                {search.trim() !== '' ? `Nothing matches “${search.trim()}”` : 'Nothing in this category'}
                {search.trim() !== '' && category !== '' ? ' in this category' : ''}. Try another word, or see
                everything the State has published.
              </p>
              <button type="button" className={styles.stateAction} onClick={clearFilters}>
                Clear search and filters
              </button>
            </div>
          )}

          {hasLibrary && featured.length > 0 && (
            <section aria-label={featured.length === 1 ? 'Key document' : 'Key documents'}>
              <h2 className={styles.label}>{featured.length === 1 ? 'Key document' : 'Key documents'}</h2>
              <div className={styles.features}>
                {featured.map((resource) => (
                  <FeatureCard key={resource.id} resource={resource} />
                ))}
              </div>
            </section>
          )}

          {hasLibrary && rest.length > 0 && (
            <section className={styles.listSection} aria-label="All resources">
              <h2 className={styles.label}>
                {featured.length > 0 ? 'All resources' : 'Resources'}
                <span className={styles.labelCount}>
                  {rest.length} {rest.length === 1 ? 'resource' : 'resources'}
                </span>
              </h2>
              <ul className={styles.docs}>
                {rest.map((resource) => (
                  <li key={resource.id}>
                    <ResourceRow resource={resource} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className={styles.help}>
            <div>
              <h2 className={styles.helpTitle}>Looking for a programme?</h2>
              <p>This library holds documents only. To join a programme, contact the agency that runs it.</p>
            </div>
            <div>
              <h2 className={styles.helpTitle}>Need a document that isn’t here?</h2>
              <p>
                Ask the Social Protection Coordination Unit. Documents are published here once they are approved
                for public release.
              </p>
            </div>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  )
}

function CategoryTab({
  label,
  count,
  active,
  onSelect,
}: {
  label: string
  count: number
  active: boolean
  onSelect: () => void
}) {
  return (
    <button type="button" className={styles.tab} aria-pressed={active} onClick={onSelect}>
      {label}
      <span className={styles.tabCount}>{count}</span>
    </button>
  )
}

/**
 * Nothing published yet. Not an error and not a dead end: it says what will appear
 * here and when, and gives the visitor somewhere to go.
 */
function EmptyLibrary() {
  return (
    <div className={styles.empty}>
      <div className={styles.emptyArt} aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <h2 className={styles.stateTitle}>Nothing has been published yet</h2>
      <p className={styles.stateText}>
        Policies, guidelines, tools and reports will appear here once the State approves them for public release.
      </p>
      <Link to="/" className={styles.stateAction}>
        Back to the home page
      </Link>
    </div>
  )
}

function ResourceAction({ resource, prominent = false }: { resource: PublicResource; prominent?: boolean }) {
  const className = prominent ? styles.primaryAction : styles.rowAction

  if (resource.kind === 'file') {
    // A real link, not a fetch: the browser's own download handling is better than
    // anything re-implemented here, and it works without JavaScript. aria-label rather
    // than hidden text, so a screen reader listing links out of context hears the title.
    return (
      <a className={className} href={resource.download_url} download aria-label={`Download ${resource.title}`}>
        <Icon icon={Download} size={16} aria-hidden="true" />
        {prominent ? `Download ${fileKindLabel(resource.original_filename)}` : 'Download'}
      </a>
    )
  }

  return (
    <a
      className={className}
      href={resource.external_url}
      target="_blank"
      // noreferrer as well as noopener: this leaves a government domain for a
      // third-party site, which has no business reading where it was opened from.
      rel="noopener noreferrer"
      aria-label={`Open ${resource.title} (opens in a new tab)`}
    >
      <Icon icon={ExternalLink} size={16} aria-hidden="true" />
      Open site
    </a>
  )
}

/** The facts a visitor needs before committing to a download: type, size, date. */
function ResourceFacts({ resource, showKind = true }: { resource: PublicResource; showKind?: boolean }) {
  const published = formatPublished(resource.published_at)
  const isFile = resource.kind === 'file'

  return (
    <p className={styles.facts}>
      {showKind && <span className={styles.kind}>{isFile ? fileKindLabel(resource.original_filename) : 'Link'}</span>}
      {isFile && resource.size_bytes ? <span>{formatBytes(resource.size_bytes)}</span> : null}
      {!isFile && <span>External website</span>}
      {published && <span>Published {published}</span>}
    </p>
  )
}

function FeatureCard({ resource }: { resource: PublicResource }) {
  return (
    <article className={styles.feature}>
      <div className={styles.featureArt} aria-hidden="true">
        {resource.thumbnail_url ? (
          <img src={resource.thumbnail_url} alt="" className={styles.docImage} loading="lazy" />
        ) : (
          // No thumbnail is the normal case, so the fallback is a drawn cover carrying
          // the crest and the title, never a grey box.
          <div className={styles.doc}>
            <span className={styles.docBand} />
            <span className={styles.docRule} />
            <span className={styles.docInner}>
              <BrandMark size={34} />
              <span className={styles.docIssuer}>Jigawa State Government</span>
              <span className={styles.docTitle}>{resource.title}</span>
              <span className={styles.docLines}>
                <i />
                <i />
                <i />
              </span>
            </span>
          </div>
        )}
      </div>
      <div>
        <p className={styles.featureCategory}>{resource.category_label}</p>
        <h3 className={styles.featureTitle}>{resource.title}</h3>
        {resource.description && <p className={styles.featureText}>{resource.description}</p>}
        <ResourceFacts resource={resource} />
        <div className={styles.featureActions}>
          <ResourceAction resource={resource} prominent />
        </div>
      </div>
    </article>
  )
}

function ResourceRow({ resource }: { resource: PublicResource }) {
  const isFile = resource.kind === 'file'

  return (
    <article className={styles.row}>
      {/* The file type is read from the glyph, so the facts line below leaves it out. */}
      {isFile ? (
        <span className={styles.fileGlyph}>{fileKindLabel(resource.original_filename)}</span>
      ) : (
        <span className={styles.linkGlyph} aria-hidden="true">
          <Icon icon={ExternalLink} size={18} />
        </span>
      )}
      <div>
        <h3 className={styles.rowTitle}>{resource.title}</h3>
        {resource.description && <p className={styles.rowText}>{resource.description}</p>}
      </div>
      <div className={styles.rowMeta}>
        <p className={styles.rowCategory}>{resource.category_label}</p>
        <ResourceFacts resource={resource} showKind={false} />
      </div>
      <ResourceAction resource={resource} />
    </article>
  )
}
