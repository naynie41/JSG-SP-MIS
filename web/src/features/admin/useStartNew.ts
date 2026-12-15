import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * True when the page was opened from the Overview's New menu (`?new=1`), so its create
 * form starts open. The flag leaves the address at once: a refresh must not reopen it.
 */
export function useStartNew(): boolean {
  const [params, setParams] = useSearchParams()
  const [startNew] = useState(() => params.get('new') === '1')

  useEffect(() => {
    if (!params.has('new')) return
    const next = new URLSearchParams(params)
    next.delete('new')
    setParams(next, { replace: true })
  }, [params, setParams])

  return startNew
}
