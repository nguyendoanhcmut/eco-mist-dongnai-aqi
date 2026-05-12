import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Map from './components/Map'
import Dashboard from './components/Dashboard'
import AgentChat from './components/AgentChat'
import SearchBar from './components/SearchBar'
import { fetchAqi } from './api/fetchAqi'
import { stations } from './data/stations'
import { searchPlaces } from './services/placesService.js'
import { createLatestRouteRunner } from './services/latestRouteRunner.js'
import { getAlternativeRoutes } from './services/routeService.js'
import { getWeather } from './services/weatherService.js'
import { HCM_PLACES } from './data/hcmPlaces.js'
import { USER_LOCATION, HCM_CENTER } from './config.js'
import { normalizeRoutePreference, normalizeRouteToolArgs } from './services/routeContract.js'
import { createPlacePopupSelection, createSearchPlace } from './services/placePopupFlow.js'
import {
  createValidationSnapshot,
  sanitizeValidationEvent,
  summarizePlace,
  summarizeValidationRoute,
} from './services/validationDebug.js'

const REFRESH_INTERVAL_MS = 180000
const MEMORY_KEY = 'mapmat_memory'
const PINS_KEY = 'mapmat_pins'

function mergeWithCuratedPlaces(nextPlaces = []) {
  const mergedPlaces = [...HCM_PLACES]
  nextPlaces.forEach((place) => {
    if (!mergedPlaces.some((item) => item.id === place.id)) mergedPlaces.push(place)
  })
  return mergedPlaces
}

function mergeCategoryFallbackPlaces(category, nextPlaces = []) {
  const mergedPlaces = HCM_PLACES.filter((place) => place.type === category)
  nextPlaces.forEach((place) => {
    if (!mergedPlaces.some((item) => item.id === place.id)) mergedPlaces.push(place)
  })
  return mergedPlaces
}

function getAqiStatus(aqi) {
  if (aqi > 150) return 'unhealthy'
  if (aqi > 50) return 'moderate'
  return 'good'
}

function App() {
  const routeRunnerRef = useRef(createLatestRouteRunner())
  const validationEventsRef = useRef([])
  const [liveAqi, setLiveAqi] = useState({})
  const [, setApiStatus] = useState('loading')
  const [isFetching, setIsFetching] = useState(true)
  const [selectedStationId, setSelectedStationId] = useState(null)
  const [mapTheme, setMapTheme] = useState('dark')
  const [places, setPlaces] = useState(HCM_PLACES)
  const [selectedPlace, setSelectedPlace] = useState(null)
  const [routes, setRoutes] = useState([])
  const [routeCandidates, setRouteCandidates] = useState([])
  const [weather, setWeather] = useState(null)
  const [userLocation] = useState(USER_LOCATION)
  const [flyToLocation, setFlyToLocation] = useState(null)
  const [userMemory, setUserMemory] = useState(() => window.localStorage.getItem(MEMORY_KEY) || '')
  const [userPins, setUserPins] = useState(() => {
    try { return JSON.parse(window.localStorage.getItem(PINS_KEY) || '[]') } catch { return [] }
  })

  const liveStations = useMemo(() => stations.filter((station) => station.live), [])

  const recordValidationEvent = useCallback((event) => {
    validationEventsRef.current = [
      ...validationEventsRef.current,
      sanitizeValidationEvent(event),
    ].slice(-50)
  }, [])

  const loadLiveAqi = useCallback(async () => {
    setIsFetching(true)

    try {
      const results = await fetchAqi(liveStations.map(({ id, lat, lng }) => ({ id, lat, lng })))
      const successfulResults = results.filter((result) => result.aqi !== null)

      setLiveAqi(Object.fromEntries(results.map((result) => [result.id, result])))
      setApiStatus(successfulResults.length > 0 ? 'loaded' : 'failed')
    } finally {
      setIsFetching(false)
    }
  }, [liveStations])

  useEffect(() => {
    const startupId = window.setTimeout(loadLiveAqi, 0)
    const intervalId = window.setInterval(loadLiveAqi, REFRESH_INTERVAL_MS)

    return () => {
      window.clearTimeout(startupId)
      window.clearInterval(intervalId)
    }
  }, [loadLiveAqi])

  useEffect(() => {
    let active = true
    getWeather(userLocation.lat, userLocation.lng).then((nextWeather) => {
      if (active) setWeather(nextWeather)
    })
    return () => { active = false }
  }, [userLocation])

  useEffect(() => {
    let active = true
    searchPlaces('restaurant', userLocation.lat, userLocation.lng, 2600).then((result) => {
      if (!active) return
      const mergedPlaces = mergeWithCuratedPlaces(result.places)
      setPlaces(mergedPlaces)
    })
    return () => { active = false }
  }, [userLocation])

  const mergedStations = useMemo(() => stations.map((station) => {
    const realtime = liveAqi[station.id]

    if (!station.live || !realtime || realtime.aqi === null) {
      return { ...station, realtimeLoaded: false }
    }

    const status = getAqiStatus(realtime.aqi)

    return {
      ...station,
      aqi: realtime.aqi,
      pm25: realtime.pm25 ?? station.pm25,
      pm10: realtime.pm10 ?? station.pm10,
      temp: realtime.temp ?? station.temp,
      wind: realtime.wind ?? station.wind,
      status,
      realtimeLoaded: true,
      reason: `Open-Meteo realtime nè: AQI ${realtime.aqi}, PM2.5 ${realtime.pm25 ?? 'đang đo'}, nhiệt ${realtime.temp ?? station.temp}°C, gió ${realtime.wind ?? station.wind} km/h`,
    }
  }), [liveAqi])

  const savePins = useCallback((nextPins) => {
    window.localStorage.setItem(PINS_KEY, JSON.stringify(nextPins))
    return nextPins
  }, [])

  const addPin = useCallback((pin) => {
    setUserPins((currentPins) => savePins([...currentPins, pin]))
  }, [savePins])

  const removePin = useCallback((pinId) => {
    setUserPins((currentPins) => savePins(currentPins.filter((pin) => pin.id !== pinId)))
  }, [savePins])



  const runRouteCalculation = useCallback(async ({
    toLat,
    toLng,
    fromLat = userLocation.lat,
    fromLng = userLocation.lng,
    preference = 'fastest',
    candidateMode = null,
  }) => {
    const routePreference = normalizeRoutePreference(preference)
    const routeEvent = {
      type: 'route_request',
      origin: { lat: fromLat, lng: fromLng },
      destination: { lat: toLat, lng: toLng },
      preference: routePreference,
      candidateMode: candidateMode || 'single',
    }

    recordValidationEvent(routeEvent)

    try {
      const result = await routeRunnerRef.current.run({
        loadRoutes: async () => {
          const nextRoutes = await getAlternativeRoutes(toLat, toLng, fromLat, fromLng, routePreference, {
            candidateMode,
          })
          return candidateMode === 'cool' ? nextRoutes.slice(0, 2) : nextRoutes.slice(0, 1)
        },
        commitRoutes: (nextRoutes) => {
          if (candidateMode === 'cool') {
            setRouteCandidates(nextRoutes.slice(0, 2))
            setRoutes(nextRoutes.slice(0, 1))
            return
          }

          setRouteCandidates([])
          setRoutes(nextRoutes.slice(0, 1))
        },
      })

      recordValidationEvent({
        ...routeEvent,
        type: 'route_result',
        routeCount: result.routes.length,
        candidateCount: candidateMode === 'cool' ? result.routes.length : 0,
        routes: result.routes,
        stale: result.stale,
      })
      return result
    } catch (error) {
      recordValidationEvent({ ...routeEvent, type: 'route_error', error: error.message })
      throw error
    }
  }, [recordValidationEvent, userLocation])

  const handleSelectPlace = useCallback((place) => {
    const selection = createPlacePopupSelection(place)
    if (!selection) return
    setSelectedStationId(null)
    setSelectedPlace(selection.selectedPlace)
    setFlyToLocation(selection.flyToLocation)
  }, [])

  const handleSearchSelect = useCallback((location) => {
    const searchPlace = createSearchPlace(location)
    if (!searchPlace) return
    const selection = createPlacePopupSelection(searchPlace)
    const pin = {
      id: searchPlace.id,
      label: searchPlace.name,
      lat: searchPlace.lat,
      lng: searchPlace.lng,
    }
    setSelectedStationId(null)
    setFlyToLocation(selection.flyToLocation)
    setSelectedPlace(selection.selectedPlace)
    setUserPins((currentPins) => {
      const withoutSamePin = currentPins.filter((item) => item.id !== pin.id)
      return savePins([...withoutSamePin, pin].slice(-12))
    })
  }, [savePins])

  const drawRoutes = useCallback(async (place = selectedPlace, preference = 'fastest') => {
    const target = place || places[0]
    if (!target) return []
    setSelectedPlace(target)
    const result = await runRouteCalculation({ toLat: target.lat, toLng: target.lng, preference })
    return result.stale ? [] : result.routes
  }, [places, runRouteCalculation, selectedPlace])

  const handleRouteToPlace = useCallback(async (place = selectedPlace) => {
    if (!place) return []
    const target = place || selectedPlace
    setSelectedPlace(target)
    const result = await runRouteCalculation({
      toLat: target.lat,
      toLng: target.lng,
      preference: 'coolest',
      candidateMode: 'cool',
    })
    return result.stale ? [] : result.routes
  }, [runRouteCalculation, selectedPlace])

  const handleSelectRouteCandidate = useCallback((candidate) => {
    if (!candidate) return
    setRoutes([candidate])
  }, [])

  const navigateMap = useCallback(async ({ placeName, lat, lng, preference } = {}) => {
    const normalized = placeName?.trim().toLowerCase()
    const match = normalized
      ? places.find((place) => place.name.toLowerCase().includes(normalized) || normalized.includes(place.name.toLowerCase()))
      : null

    if (match) {
      setSelectedPlace(match)
      setFlyToLocation({ lat: match.lat, lng: match.lng, zoom: 15, id: match.id })
      const nextRoutes = await drawRoutes(match, preference || 'fastest')
      return { selectedPlace: match, routes: nextRoutes }
    }

    if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
      const manualPlace = { id: `agent-${lat}-${lng}`, name: placeName || 'Điểm đã chọn', type: 'restaurant', lat, lng, description_vi: 'Điểm được chọn từ cuộc trò chuyện.' }
      setSelectedPlace(manualPlace)
      setFlyToLocation({ lat: manualPlace.lat, lng: manualPlace.lng, zoom: 15, id: manualPlace.id })
      const nextRoutes = await drawRoutes(manualPlace, preference || 'fastest')
      return { selectedPlace: manualPlace, routes: nextRoutes }
    }

    return { ok: false, error: 'Không tìm thấy địa điểm trên bản đồ hiện tại.' }
  }, [drawRoutes, places])

  const toolCallbacks = useMemo(() => ({
    async search_places(args = {}) {
      const category = args.category || 'restaurant'
      const result = await searchPlaces(category, args.lat ?? userLocation.lat, args.lng ?? userLocation.lng, args.radius || 2600)
      const mergedPlaces = mergeWithCuratedPlaces(result.places)
      const categoryPlaces = mergeCategoryFallbackPlaces(category, result.places)
      const selectedResultPlace = result.places[0] || categoryPlaces[0] || null
      setPlaces(mergedPlaces)
      setSelectedPlace(selectedResultPlace)
      if (selectedResultPlace) setFlyToLocation({ lat: selectedResultPlace.lat, lng: selectedResultPlace.lng, zoom: 15, id: selectedResultPlace.id })
      recordValidationEvent({
        type: 'tool_result',
        toolName: 'search_places',
        category,
        origin: { lat: args.lat ?? userLocation.lat, lng: args.lng ?? userLocation.lng },
        selectedPlace: selectedResultPlace,
        routeCount: 0,
        ok: true,
        note: `${categoryPlaces.length} curated/search places available`,
      })
      return { ...result, places: categoryPlaces }
    },
    async get_route(args = {}) {
      const routeArgs = normalizeRouteToolArgs(args)
      const target = args.placeName
        ? places.find((place) => place.name.toLowerCase().includes(args.placeName.toLowerCase()))
        : selectedPlace
      const toLat = routeArgs.toLat ?? target?.lat
      const toLng = routeArgs.toLng ?? target?.lng
      if (!Number.isFinite(Number(toLat)) || !Number.isFinite(Number(toLng))) return { ok: false, error: 'Chưa có điểm đến để tính đường.' }
      const preference = routeArgs.preference
      const result = await runRouteCalculation({
        toLat,
        toLng,
        fromLat: routeArgs.fromLat ?? userLocation.lat,
        fromLng: routeArgs.fromLng ?? userLocation.lng,
        preference,
      })
      const singleRoute = result.stale ? [] : result.routes
      if (target) {
        setSelectedPlace(target)
        setFlyToLocation({ lat: toLat, lng: toLng, zoom: 15, id: target.id })
      }
      recordValidationEvent({
        type: 'tool_result',
        toolName: 'get_route',
        preference,
        origin: { lat: routeArgs.fromLat ?? userLocation.lat, lng: routeArgs.fromLng ?? userLocation.lng },
        destination: { lat: toLat, lng: toLng },
        selectedPlace: target || null,
        routeCount: singleRoute.length,
        routes: singleRoute,
        ok: singleRoute.length > 0,
      })
      return { routes: singleRoute, selectedPlace: target || null, preference }
    },
    async navigate_map(args = {}) {
      const result = await navigateMap(normalizeRouteToolArgs(args))
      recordValidationEvent({
        type: 'tool_result',
        toolName: 'navigate_map',
        preference: normalizeRouteToolArgs(args).preference,
        destination: result?.selectedPlace ? { lat: result.selectedPlace.lat, lng: result.selectedPlace.lng } : null,
        selectedPlace: result?.selectedPlace || null,
        routeCount: Array.isArray(result?.routes) ? result.routes.length : 0,
        routes: Array.isArray(result?.routes) ? result.routes : [],
        ok: !result?.error,
        error: result?.error,
      })
      return result
    },
    async get_current_environment(args = {}) {
      const nextWeather = await getWeather(args.lat ?? userLocation.lat, args.lng ?? userLocation.lng)
      setWeather(nextWeather)
      recordValidationEvent({
        type: 'tool_result',
        toolName: 'get_current_environment',
        origin: { lat: args.lat ?? userLocation.lat, lng: args.lng ?? userLocation.lng },
        ok: true,
        note: `AQI ${nextWeather.aqi ?? 'n/a'}, ${nextWeather.temp ?? 'n/a'}°C`,
      })
      return nextWeather
    },
    remember_user_info(args = {}) {
      const fact = String(args.information || args.fact || args.note || '').trim()
      if (!fact) return { ok: false, error: 'Không có thông tin để ghi nhớ.' }
      const lines = userMemory.split('\n').map((line) => line.trim()).filter(Boolean)
      if (!lines.includes(fact)) lines.push(fact)
      const nextMemory = lines.join('\n')
      window.localStorage.setItem(MEMORY_KEY, nextMemory)
      setUserMemory(nextMemory)
      return { ok: true, memory: nextMemory }
    },
  }), [navigateMap, places, recordValidationEvent, runRouteCalculation, selectedPlace, userMemory, userLocation])

  const appContext = useMemo(() => ({
    places,
    selectedPlace,
    routes,
    weather,
    userMemory,
    userLocation,
    mapCenter: userLocation ? [userLocation.lng, userLocation.lat] : HCM_CENTER,
  }), [places, selectedPlace, routes, weather, userMemory, userLocation])

  useEffect(() => {
    window.__MAPMAT_VALIDATION__ = {
      getSnapshot() {
        return createValidationSnapshot({
          places,
          selectedPlace,
          routes,
          routeCandidates,
          weather,
          userMemory,
          userPins,
          userLocation,
          mapCenter: appContext.mapCenter,
          validationEvents: validationEventsRef.current,
        })
      },
      clearEvents() {
        validationEventsRef.current = []
      },
      openPlaceById(id) {
        const place = places.find((item) => String(item.id) === String(id))
        if (!place) return { ok: false, error: 'place_not_found' }
        handleSelectPlace(place)
        return { ok: true, selectedPlace: summarizePlace(place) }
      },
      async routePlaceById(id) {
        const place = places.find((item) => String(item.id) === String(id))
        if (!place) return { ok: false, error: 'place_not_found' }
        const nextRoutes = await handleRouteToPlace(place)
        return { ok: nextRoutes.length > 0, routes: nextRoutes.map(summarizeValidationRoute) }
      },
      selectRouteCandidate(index = 0) {
        const candidate = routeCandidates[Number(index)]
        if (!candidate) return { ok: false, error: 'candidate_not_found' }
        handleSelectRouteCandidate(candidate)
        return { ok: true, route: summarizeValidationRoute(candidate) }
      },
      resetTransientState() {
        setSelectedStationId(null)
        setSelectedPlace(null)
        setRoutes([])
        setRouteCandidates([])
        setFlyToLocation(null)
        return { ok: true }
      },
    }

    return () => {
      delete window.__MAPMAT_VALIDATION__
    }
  }, [
    appContext.mapCenter,
    handleRouteToPlace,
    handleSelectPlace,
    handleSelectRouteCandidate,
    places,
    routeCandidates,
    routes,
    selectedPlace,
    userLocation,
    userMemory,
    userPins,
    weather,
  ])

  return (
    <div className="app-shell">
      <SearchBar onSelectLocation={handleSearchSelect} />
      <Dashboard
        stations={mergedStations}
        weather={weather}
        mapTheme={mapTheme}
        setMapTheme={setMapTheme}
      />
      {isFetching && (
        <div className="realtime-loading" role="status">⏳ Đang tải dữ liệu realtime...</div>
      )}
      <main className="map-stage">
        <Map
          key={mapTheme}
          stations={mergedStations}
          selectedStationId={selectedStationId}
          onSelectStation={setSelectedStationId}
          mapTheme={mapTheme}
          routes={routes}
          places={places}
          selectedPlace={selectedPlace}
          onSelectPlace={handleSelectPlace}
          onRouteToPlace={handleRouteToPlace}
          onClosePlacePopup={() => setSelectedPlace(null)}
          userLocation={userLocation}
          userPins={userPins}
          onAddPin={addPin}
          onRemovePin={removePin}
          flyToLocation={flyToLocation}
          flyToTarget={flyToLocation}
        />
        {routeCandidates.length > 0 && (
          <section className="route-candidates-panel" aria-label="Hai gợi ý tuyến mát">
            <div className="route-candidates-title">Chọn tuyến mát</div>
            <div className="route-candidates-list">
              {routeCandidates.map((candidate, index) => {
                const isActive = routes[0]?.id === candidate.id
                return (
                  <button
                    key={candidate.id}
                    className={`route-candidate-card${isActive ? ' active' : ''}`}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleSelectRouteCandidate(candidate)}
                  >
                    <span className="route-candidate-name">{candidate.label || `Tuyến mát ${index + 1}`}</span>
                    <span className="route-candidate-meta">
                      {candidate.distanceText} · {candidate.durationText} · Dễ chịu {Math.round(candidate.comfortScore || 0)}/100
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        )}
      </main>
      <AgentChat appContext={appContext} toolCallbacks={toolCallbacks} />
    </div>
  )
}

export default App
