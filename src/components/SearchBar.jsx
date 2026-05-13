import { useEffect, useRef, useState } from 'react'
import { findCuratedAliasMatches } from '../services/curatedPlaceResolver.js'
import './SearchBar.css'

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'

function formatResult(result) {
  if (result.source === 'curated' || result.raw?.source === 'curated') return result.name || result.label
  const address = result.address || {}
  const parts = [
    result.name,
    address.road,
    address.suburb || address.city_district || address.town,
    address.city || address.state,
  ].filter(Boolean)
  return [...new Set(parts)].join(', ') || result.display_name
}

function curatedAliasResults(query) {
  return findCuratedAliasMatches(query).slice(0, 5).map((place) => ({
    place_id: place.id,
    id: place.id,
    name: place.name,
    display_name: `${place.name}, ${place.district || 'TP.HCM'}`,
    lat: place.lat,
    lon: place.lng,
    source: 'curated',
    raw: { ...place, source: 'curated' },
  }))
}

function SearchBar({ onSelectLocation }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const abortRef = useRef(null)

  useEffect(() => {
    const trimmed = query.trim()

    if (trimmed.length < 2) {
      return undefined
    }

    if (curatedAliasResults(trimmed).length > 0) return undefined

    const timeoutId = window.setTimeout(async () => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setIsLoading(true)

      try {
        const params = new URLSearchParams({
          q: trimmed,
          format: 'json',
          addressdetails: '1',
          limit: '5',
          viewbox: '106.3,10.3,107.1,11.2',
          bounded: '1',
        })
        const response = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        })
        if (!response.ok) throw new Error(`Nominatim ${response.status}`)
        const data = await response.json()
        setResults(Array.isArray(data) ? data : [])
      } catch (nextError) {
        if (nextError.name !== 'AbortError') {
          setResults([])
          setError('Chưa tìm được, thử gõ rõ hơn nha')
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }, 400)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [query])

  function handleQueryChange(event) {
    const nextQuery = event.target.value
    setQuery(nextQuery)
    setError('')

    if (nextQuery.trim().length < 2) {
      abortRef.current?.abort()
      setIsLoading(false)
      setResults([])
      return
    }

    const curatedResults = curatedAliasResults(nextQuery)
    if (curatedResults.length > 0) {
      abortRef.current?.abort()
      setIsLoading(false)
      setResults(curatedResults)
      return
    }

    setResults([])
  }

  function selectResult(result) {
    const lat = Number(result.lat)
    const lng = Number(result.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    const label = formatResult(result)
    onSelectLocation?.({
      id: result.place_id,
      label,
      name: result.name || label,
      lat,
      lng,
      source: result.source,
      raw: result,
    })
    setQuery(label)
    setResults([])
  }

  return (
    <div className="search-bar" role="search">
      <div className="search-input-wrap">
        <span className="search-icon" aria-hidden="true">⌕</span>
        <input
          value={query}
          onChange={handleQueryChange}
          placeholder="Tìm đường, địa điểm..."
          aria-label="Tìm đường, địa điểm"
        />
        {isLoading && <span className="search-loading">...</span>}
      </div>

      {(results.length > 0 || error) && (
        <div className="search-results">
          {results.map((result) => (
            <button key={result.place_id} type="button" onClick={() => selectResult(result)}>
              <strong>{result.name || result.display_name.split(',')[0]}</strong>
              <span>{result.display_name}</span>
            </button>
          ))}
          {error && <div className="search-empty">{error}</div>}
        </div>
      )}
    </div>
  )
}

export default SearchBar
