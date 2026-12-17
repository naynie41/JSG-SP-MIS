import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * True on the first render of a page opened from the Overview's New menu (`?new=1`), so
 * its create form starts open. The flag leaves the address at once: neither a refresh nor
 * coming back to the tab may reopen the form.
 */
export function useStartNew(): boolean {
  const [params, setParams] = useSearchParams()
  const startNew = params.get('new') === '1'

  useEffect(() => {
    if (!startNew) return
    const next = new URLSearchParams(params)
    next.delete('new')
    setParams(next, { replace: true })
  }, [startNew, params, setParams])

  return startNew
}
