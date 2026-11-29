import { Navigate, useLocation, useParams, useSearchParams } from 'react-router'

/**
 * Search used to be its own tab. Finding and adding books now lives at the top
 * of Library, so old links (/search?q=…, /search?scan=1) land there.
 */
export function SearchScreen() {
  const [params] = useSearchParams()
  const next = new URLSearchParams()
  const q = params.get('q')
  if (q) next.set('find', q)
  if (params.has('scan')) next.set('scan', '1')
  const query = next.toString()
  return <Navigate to={`/library${query ? `?${query.replace(/\+/g, '%20')}` : ''}`} replace />
}

/** Old /search/work/:workId links keep working. */
export function SearchWorkRedirect() {
  const { workId } = useParams()
  const { state } = useLocation()
  return <Navigate to={`/library/work/${workId}`} state={state} replace />
}
