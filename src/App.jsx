import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Map from './components/Map'
import Dashboard from './components/Dashboard'
import AgentChat from './components/AgentChat'
import SearchBar from './components/SearchBar'
import { fetchAqi } from './api/fetchAqi'
import { stations } from './data/stations'
import { normalizePlaceCategory, searchByKeyword, searchPlaces } from './services/placesService.js'
import { createLatestRouteRunner } from './services/latestRouteRunner.js'
import { createDebouncedGpsRouteRefresh } from './services/gpsRouteRefresh.js'
import { getAlternativeRoutes } from './services/routeService.js'
import { getWeather } from './services/weatherService.js'
import { HCM_PLACES } from './data/hcmPlaces.js'
import { DEFAULT_DEMO_ORIGIN, HCM_CENTER, USER_LOCATION } from './config.js'
import {
  forceEstimatedCoolRouteToolArgs,
  isCategoryOnlyRouteTarget,
  normalizeRoutePreference,
} from './services/routeContract.js'
import { resolveCuratedAlias, resolveCuratedRouteAliases } from './services/curatedPlaceResolver.js'
import { createPlacePopupSelection, createSearchPlace } from './services/placePopupFlow.js'
import { startGpsWatch, stopGpsWatch } from './services/gpsLocation.js'
import { canPlanJourney, clearPersistedJourneyStorage } from './services/manualJourneyState.js'
import {
  createGpsPlace,
  createAgentRouteEndpointPlace,
  createManualPlace,
  createPlaceRegistry,
  createRegistryPlace,
  getRenderablePlaces,
  resolveActiveOrigin,
  upsertRegistryPlace,
} from './services/placeRegistry.js'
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
  const canonicalCategory = normalizePlaceCategory(category)
  const mergedPlaces = canonicalCategory === 'generic'
    ? []
    : HCM_PLACES.filter((place) => place.type === canonicalCategory)
  nextPlaces.forEach((place) => {
    if (!mergedPlaces.some((item) => item.id === place.id)) mergedPlaces.push(place)
  })
  return mergedPlaces
}

function findPlaceById(id) {
  return HCM_PLACES.find((place) => place.id === id) || null
}

function getAqiStatus(aqi) {
  if (aqi > 150) return 'unhealthy'
  if (aqi > 50) return 'moderate'
  return 'good'
}

function sameRoutePoint(first = {}, second = {}) {
  return Math.abs(Number(first.lat) - Number(second.lat)) < 0.00001
    && Math.abs(Number(first.lng) - Number(second.lng)) < 0.00001
}

function normalizePlaceText(value = '') {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function placeAliases(place = {}) {
  return [
    normalizePlaceText(place.name || ''),
    normalizePlaceText(place.id || ''),
    ...(Array.isArray(place.tags) ? place.tags.map((tag) => normalizePlaceText(tag)) : []),
  ]
    .map((alias) => alias.replace(/\b(?:tp hcm|tphcm|thanh pho ho chi minh|co so|ly thuong kiet)\b/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((alias, index, aliases) => alias && alias.length >= 3 && aliases.indexOf(alias) === index)
}

function uniqueRouteablePlaces(places = []) {
  const seen = new Set()
  const result = []
  places.forEach((place) => {
    if (!place?.name) return
    const key = place.id || `${place.lat},${place.lng},${place.name}`
    if (seen.has(key)) return
    seen.add(key)
    result.push(place)
  })
  return result
}

function findRouteablePlace({ placeName, lat, lng, candidates = [] } = {}) {
  const routeablePlaces = uniqueRouteablePlaces(candidates)
  const normalizedName = normalizePlaceText(placeName || '')
  if (isCategoryOnlyRouteTarget(placeName)) return null
  if (normalizedName) {
    const routeAliases = resolveCuratedRouteAliases(placeName)
    if (routeAliases.destination) return routeAliases.destination
    const curatedMatch = resolveCuratedAlias(placeName)
    if (curatedMatch) return curatedMatch
    const nameMatch = routeablePlaces.find((place) => placeAliases(place).some((alias) => (
      normalizedName.includes(alias)
      || alias.includes(normalizedName)
      || alias.startsWith(normalizedName)
      || normalizedName.startsWith(alias)
    )))
    if (nameMatch) return nameMatch
  }

  if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
    return routeablePlaces.find((place) => sameRoutePoint(place, { lat, lng })) || null
  }

  return null
}

function App() {
  const routeRunnerRef = useRef(createLatestRouteRunner())
  const gpsRouteRefreshRef = useRef(createDebouncedGpsRouteRefresh())
  const validationEventsRef = useRef([])
  const agentResolvedPlacesRef = useRef([])
  const lastRoutedEndpointRef = useRef(null)
  const endpointRouteRefreshKeyRef = useRef('')
  const [liveAqi, setLiveAqi] = useState({})
  const [, setApiStatus] = useState('loading')
  const [isFetching, setIsFetching] = useState(true)
  const [selectedStationId, setSelectedStationId] = useState(null)
  const [mapTheme, setMapTheme] = useState('dark')
  const [places, setPlaces] = useState(HCM_PLACES)
  const [placeRegistry, setPlaceRegistry] = useState(() => createPlaceRegistry(HCM_PLACES))
  const [selectedPlace, setSelectedPlace] = useState(null)
  const defaultOriginPlace = useMemo(() => createRegistryPlace(findPlaceById(DEFAULT_DEMO_ORIGIN.id) || USER_LOCATION, {
    ...DEFAULT_DEMO_ORIGIN,
    name: DEFAULT_DEMO_ORIGIN.label,
    source: 'default',
    role: 'origin',
    important: true,
  }), [])
  const [manualOrigin, setManualOrigin] = useState(null)
  const [manualDestination, setManualDestination] = useState(null)
  const [gpsPlace, setGpsPlace] = useState(null)
  const [gpsEnabled, setGpsEnabled] = useState(false)
  const [gpsStatus, setGpsStatus] = useState('idle')
  const [gpsError, setGpsError] = useState(null)
  const gpsWatcherRef = useRef(null)
  const [endpointMode, setEndpointMode] = useState(null)
  const activeOrigin = useMemo(() => resolveActiveOrigin({
    gpsEnabled,
    gpsPlace,
    manualOrigin,
    defaultOrigin: defaultOriginPlace,
  }), [defaultOriginPlace, gpsEnabled, gpsPlace, manualOrigin])
  const [routes, setRoutes] = useState([])
  const [routeCandidates, setRouteCandidates] = useState([])
  const [weather, setWeather] = useState(null)
  const userLocation = activeOrigin || USER_LOCATION
  const [flyToLocation, setFlyToLocation] = useState(null)
  const [userMemory, setUserMemory] = useState(() => window.localStorage.getItem(MEMORY_KEY) || '')
  const [userPins, setUserPins] = useState(() => {
    try { return JSON.parse(window.localStorage.getItem(PINS_KEY) || '[]') } catch { return [] }
  })

  const liveStations = useMemo(() => stations.filter((station) => station.live), [])
  const activeDestination = manualDestination || selectedPlace
  const visiblePlaces = useMemo(() => getRenderablePlaces(placeRegistry, {
    selectedPlace,
    activeOrigin,
    activeDestination,
  }), [activeDestination, activeOrigin, placeRegistry, selectedPlace])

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
    clearPersistedJourneyStorage(window.localStorage)
  }, [])

  useEffect(() => {
    const startupId = window.setTimeout(loadLiveAqi, 0)
    const intervalId = window.setInterval(loadLiveAqi, REFRESH_INTERVAL_MS)

    return () => {
      window.clearTimeout(startupId)
      window.clearInterval(intervalId)
    }
  }, [loadLiveAqi])

  useEffect(() => () => {
    gpsWatcherRef.current?.stop?.()
    gpsRouteRefreshRef.current?.cancel?.()
  }, [])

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

  const resetRouteRefs = useCallback(() => {
    lastRoutedEndpointRef.current = null
    endpointRouteRefreshKeyRef.current = ''
    gpsRouteRefreshRef.current?.cancel?.()
  }, [])

  const clearRouteState = useCallback(() => {
    setRoutes([])
    setRouteCandidates([])
    resetRouteRefs()
    clearPersistedJourneyStorage(window.localStorage)
  }, [resetRouteRefs])

  const addPin = useCallback((pin) => {
    setUserPins((currentPins) => savePins([...currentPins, pin]))
  }, [savePins])

  const removePin = useCallback((pinId) => {
    setUserPins((currentPins) => savePins(currentPins.filter((pin) => pin.id !== pinId)))
  }, [savePins])

  const rememberRegistryPlace = useCallback((place) => {
    const normalized = createRegistryPlace(place)
    if (!normalized) return null
    setPlaceRegistry((currentRegistry) => upsertRegistryPlace(currentRegistry, normalized))
    return normalized
  }, [])

  const forgetRegistryPlace = useCallback((place) => {
    if (!place?.id) return
    setPlaceRegistry((currentRegistry) => currentRegistry.filter((item) => item.id !== place.id))
  }, [])

  const applyManualEndpoint = useCallback((lngLat, role = endpointMode) => {
    if (!role) return null
    const manualPlace = createManualPlace({
      lat: lngLat?.lat,
      lng: lngLat?.lng,
      role,
    })
    if (!manualPlace) return null
    rememberRegistryPlace(manualPlace)
    clearRouteState()
    setSelectedStationId(null)
    setFlyToLocation({ lat: manualPlace.lat, lng: manualPlace.lng, zoom: 14, id: manualPlace.id })
    if (manualPlace.role === 'origin') {
      if (manualOrigin?.source === 'manual') forgetRegistryPlace(manualOrigin)
      stopGpsWatch(gpsWatcherRef)
      if (gpsPlace?.source === 'gps') forgetRegistryPlace(gpsPlace)
      setManualOrigin(manualPlace)
      setGpsEnabled(false)
      setGpsPlace(null)
      setGpsStatus('manual')
    } else {
      if (manualDestination?.source === 'manual') forgetRegistryPlace(manualDestination)
      setManualDestination(manualPlace)
      setSelectedPlace(manualPlace)
    }
    setEndpointMode(null)
    recordValidationEvent({
      type: 'manual_endpoint_selected',
      role: manualPlace.role,
      place: manualPlace,
      routeCount: 0,
    })
    return manualPlace
  }, [clearRouteState, endpointMode, forgetRegistryPlace, gpsPlace, manualDestination, manualOrigin, recordValidationEvent, rememberRegistryPlace])

  const removeManualEndpoint = useCallback((role = 'destination') => {
    const normalizedRole = role === 'origin' ? 'origin' : 'destination'
    const target = normalizedRole === 'origin' ? manualOrigin : manualDestination
    if (!target) return
    clearRouteState()
    if (target.source === 'manual') forgetRegistryPlace(target)
    if (normalizedRole === 'origin') {
      setManualOrigin(null)
      if (gpsEnabled && gpsPlace) setGpsStatus('active')
      else setGpsStatus('idle')
    } else {
      setManualDestination(null)
      if (selectedPlace?.id === target.id) setSelectedPlace(null)
    }
    setEndpointMode(null)
    recordValidationEvent({
      type: 'manual_endpoint_removed',
      role: normalizedRole,
      place: target,
      routeCount: 0,
    })
  }, [clearRouteState, forgetRegistryPlace, gpsEnabled, gpsPlace, manualDestination, manualOrigin, recordValidationEvent, selectedPlace])

  const clearCurrentJourney = useCallback(() => {
    clearRouteState()
    ;[manualOrigin, manualDestination].forEach((place) => {
      if (place?.source === 'manual') forgetRegistryPlace(place)
    })
    setManualOrigin(null)
    setManualDestination(null)
    setSelectedPlace(null)
    setSelectedStationId(null)
    setEndpointMode(null)
    setFlyToLocation(null)
    recordValidationEvent({ type: 'journey_cleared', routeCount: 0 })
  }, [clearRouteState, forgetRegistryPlace, manualDestination, manualOrigin, recordValidationEvent])

  const enableGpsOrigin = useCallback(() => {
    // Không gọi GPS nếu bạn chưa bật: watchPosition starts only from this explicit action.
    if (gpsEnabled && gpsWatcherRef.current) {
      stopGpsWatch(gpsWatcherRef)
      setGpsEnabled(false)
      setGpsStatus('idle')
      return
    }

    setGpsEnabled(true)
    setGpsStatus('watching')
    setGpsError(null)
    const watcher = startGpsWatch({
      onSuccess(position) {
        const nextGpsPlace = createGpsPlace(position)
        if (!nextGpsPlace) return
        setGpsPlace(nextGpsPlace)
        setGpsStatus('active')
        rememberRegistryPlace(nextGpsPlace)
        setFlyToLocation({ lat: nextGpsPlace.lat, lng: nextGpsPlace.lng, zoom: 15, id: nextGpsPlace.id })
        recordValidationEvent({
          type: 'gps_position',
          origin: { lat: nextGpsPlace.lat, lng: nextGpsPlace.lng, source: 'gps' },
          heading: nextGpsPlace.heading,
        })
      },
      onError(error) {
        setGpsError(error.message)
        setGpsStatus('error')
        recordValidationEvent({ type: 'gps_error', error: error.message })
      },
    })
    gpsWatcherRef.current = watcher
    if (!watcher.ok) setGpsEnabled(false)
  }, [gpsEnabled, recordValidationEvent, rememberRegistryPlace])

  const runRouteCalculation = useCallback(async ({
    toLat,
    toLng,
    fromLat = activeOrigin?.lat ?? userLocation.lat,
    fromLng = activeOrigin?.lng ?? userLocation.lng,
    preference = 'coolest',
    candidateMode = null,
    originSource = activeOrigin?.source || userLocation.source || 'default',
  }) => {
    const routePreference = normalizeRoutePreference(preference)
    const routeEvent = {
      type: 'route_request',
      origin: { lat: fromLat, lng: fromLng, source: originSource },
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
          return candidateMode === 'cool' ? nextRoutes.slice(0, 1) : nextRoutes.slice(0, 1)
        },
        commitRoutes: (nextRoutes) => {
          if (candidateMode === 'cool') {
            setRouteCandidates(nextRoutes.slice(0, 1))
            setRoutes(nextRoutes.slice(0, 1))
            if (nextRoutes.length > 0) {
              lastRoutedEndpointRef.current = { fromLat, fromLng, toLat, toLng, originSource, preference: routePreference, candidateMode }
              endpointRouteRefreshKeyRef.current = `${fromLat},${fromLng}->${toLat},${toLng}`
            }
            return
          }

          setRouteCandidates([])
          setRoutes(nextRoutes.slice(0, 1))
          if (nextRoutes.length > 0) {
            lastRoutedEndpointRef.current = { fromLat, fromLng, toLat, toLng, originSource, preference: routePreference, candidateMode }
            endpointRouteRefreshKeyRef.current = `${fromLat},${fromLng}->${toLat},${toLng}`
          }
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
  }, [activeOrigin, recordValidationEvent, userLocation])

  useEffect(() => {
    if (!gpsEnabled || !gpsPlace) return
    gpsRouteRefreshRef.current.schedule({
      gpsPlace,
      routeMeta: lastRoutedEndpointRef.current,
      routeCount: routes.length,
      refresh(request) {
        recordValidationEvent({
          type: 'gps_route_refresh',
          origin: { lat: request.fromLat, lng: request.fromLng },
          destination: { lat: request.toLat, lng: request.toLng },
          preference: request.preference,
          candidateMode: request.candidateMode,
          note: `debounced ${Math.round(request.movementMeters)}m GPS active-route refresh`,
        })
        runRouteCalculation({
          toLat: request.toLat,
          toLng: request.toLng,
          fromLat: request.fromLat,
          fromLng: request.fromLng,
          preference: request.preference,
          candidateMode: request.candidateMode,
          originSource: 'gps',
        }).then((result) => {
          recordValidationEvent({
            type: 'gps_route_refresh_result',
            origin: { lat: request.fromLat, lng: request.fromLng },
            destination: { lat: request.toLat, lng: request.toLng },
            routeCount: result.stale ? 0 : result.routes.length,
            routes: result.stale ? [] : result.routes,
            stale: result.stale,
          })
        }).catch((error) => {
          recordValidationEvent({
            type: 'gps_route_refresh_error',
            origin: { lat: request.fromLat, lng: request.fromLng },
            destination: { lat: request.toLat, lng: request.toLng },
            error: error.message,
          })
        })
      },
      onSkipped(plan) {
        if (plan.reason !== 'movement_below_threshold') return
        recordValidationEvent({
          type: 'gps_route_refresh_skipped',
          origin: gpsPlace,
          routeCount: routes.length,
          note: plan.reason,
        })
      },
    })
  }, [gpsEnabled, gpsPlace, recordValidationEvent, routes.length, runRouteCalculation])

  const handleSelectPlace = useCallback((place) => {
    const registryPlace = rememberRegistryPlace(place) || place
    const selection = createPlacePopupSelection(registryPlace)
    if (!selection) return
    clearRouteState()
    setSelectedStationId(null)
    setSelectedPlace(selection.selectedPlace)
    setManualDestination(null)
    setFlyToLocation(selection.flyToLocation)
  }, [clearRouteState, rememberRegistryPlace])

  const handleSearchSelect = useCallback((location) => {
    const searchPlace = createSearchPlace(location)
    if (!searchPlace) return
    const registryPlace = rememberRegistryPlace({ ...searchPlace, source: 'search', role: 'destination' }) || searchPlace
    const selection = createPlacePopupSelection(registryPlace)
    clearRouteState()
    const pin = {
      id: registryPlace.id,
      label: registryPlace.name,
      lat: registryPlace.lat,
      lng: registryPlace.lng,
    }
    setSelectedStationId(null)
    setFlyToLocation(selection.flyToLocation)
    setSelectedPlace(selection.selectedPlace)
    setManualDestination(registryPlace)
    setUserPins((currentPins) => {
      const withoutSamePin = currentPins.filter((item) => item.id !== pin.id)
      return savePins([...withoutSamePin, pin].slice(-12))
    })
  }, [clearRouteState, rememberRegistryPlace, savePins])

  const drawRoutes = useCallback(async (place = selectedPlace, preference = 'coolest') => {
    const target = place || places[0]
    if (!target) return []
    const registryTarget = rememberRegistryPlace({ ...target, role: 'destination' }) || target
    setSelectedPlace(registryTarget)
    setManualDestination(registryTarget.source === 'manual' ? registryTarget : null)
    const result = await runRouteCalculation({
      toLat: registryTarget.lat,
      toLng: registryTarget.lng,
      preference,
      candidateMode: 'cool',
    })
    return result.stale ? [] : result.routes
  }, [places, rememberRegistryPlace, runRouteCalculation, selectedPlace])

  const handleRouteToPlace = useCallback(async (place = selectedPlace) => {
    if (!place) return []
    const target = rememberRegistryPlace({ ...(place || selectedPlace), role: 'destination' }) || place || selectedPlace
    setSelectedPlace(target)
    const result = await runRouteCalculation({
      toLat: target.lat,
      toLng: target.lng,
      preference: 'coolest',
      candidateMode: 'cool',
    })
    return result.stale ? [] : result.routes
  }, [rememberRegistryPlace, runRouteCalculation, selectedPlace])

  const handleSelectRouteCandidate = useCallback((candidate) => {
    if (!candidate) return
    setRoutes([candidate])
  }, [])

  const handleManualJourneyGo = useCallback(async () => {
    if (!canPlanJourney(activeOrigin, activeDestination)) return []
    const result = await runRouteCalculation({
      toLat: activeDestination.lat,
      toLng: activeDestination.lng,
      fromLat: activeOrigin.lat,
      fromLng: activeOrigin.lng,
      preference: 'coolest',
      candidateMode: 'cool',
    })
    recordValidationEvent({
      type: 'manual_journey_go',
      origin: activeOrigin,
      destination: activeDestination,
      routeCount: result.stale ? 0 : result.routes.length,
    })
    return result.stale ? [] : result.routes
  }, [activeDestination, activeOrigin, recordValidationEvent, runRouteCalculation])

  const navigateMap = useCallback(async (args = {}) => {
    const { placeName, lat, lng, preference } = forceEstimatedCoolRouteToolArgs(args)
    if (isCategoryOnlyRouteTarget(placeName) && !(Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)))) {
      return { ok: false, clarificationNeeded: true, error: 'Nói rõ tên địa điểm cần tới để Agent tính tuyến mát ước tính.' }
    }
    const match = findRouteablePlace({
      placeName,
      lat,
      lng,
      candidates: [
        selectedPlace,
        activeDestination,
        ...agentResolvedPlacesRef.current,
        ...placeRegistry,
        ...places,
      ],
    })

    const coordinateTarget = !match && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
      ? createAgentRouteEndpointPlace({
        lat,
        lng,
        role: 'destination',
        name: placeName || 'Điểm đến từ tọa độ Agent',
      })
      : null
    const target = match || coordinateTarget

    if (target) {
      const registryMatch = rememberRegistryPlace({ ...target, source: target.source || 'agent', role: 'destination' }) || target
      setSelectedPlace(registryMatch)
      setFlyToLocation({ lat: registryMatch.lat, lng: registryMatch.lng, zoom: 15, id: registryMatch.id })
      const nextRoutes = await drawRoutes(registryMatch, preference)
      return { selectedPlace: registryMatch, routes: nextRoutes }
    }

    return { ok: false, error: 'Không tìm thấy địa điểm trên bản đồ hiện tại.' }
  }, [activeDestination, drawRoutes, placeRegistry, places, rememberRegistryPlace, selectedPlace])

  const toolCallbacks = useMemo(() => ({
    async search_places(args = {}) {
      const keyword = String(args.keyword || '').trim()
      const category = args.category || null
      const originLat = args.lat ?? activeOrigin?.lat ?? userLocation.lat
      const originLng = args.lng ?? activeOrigin?.lng ?? userLocation.lng
      const result = keyword
        ? { places: await searchByKeyword(keyword, originLat, originLng, args.radius || 2600), source: 'keyword', error: null }
        : await searchPlaces(category || 'restaurant', originLat, originLng, args.radius || 2600)
      const categoryPlaces = keyword ? result.places : mergeCategoryFallbackPlaces(category || 'restaurant', result.places)
      const normalizedSearchPlaces = categoryPlaces
        .map((place) => createRegistryPlace({ ...place, source: place.source || 'search', role: 'destination' }))
        .filter(Boolean)
      agentResolvedPlacesRef.current = uniqueRouteablePlaces([
        ...agentResolvedPlacesRef.current,
        ...normalizedSearchPlaces,
      ]).slice(-30)
      recordValidationEvent({
        type: 'tool_result',
        toolName: 'search_places',
        category,
        keyword,
        origin: { lat: originLat, lng: originLng, source: activeOrigin?.source || userLocation.source || 'default' },
        selectedPlace: null,
        routeCount: 0,
        ok: true,
        note: `${categoryPlaces.length} curated/search places available`,
      })
      return { ...result, places: categoryPlaces }
    },
    async get_route(args = {}) {
      const routeArgs = forceEstimatedCoolRouteToolArgs(args)
      const requestedDestinationName = routeArgs.toPlaceName || routeArgs.destinationName || routeArgs.placeName
      if (isCategoryOnlyRouteTarget(requestedDestinationName)
        && !(Number.isFinite(Number(routeArgs.toLat)) && Number.isFinite(Number(routeArgs.toLng)))) {
        recordValidationEvent({
          type: 'tool_result',
          toolName: 'get_route',
          preference: 'coolest',
          selectedPlace: null,
          routeCount: 0,
          ok: false,
          error: 'ambiguous-category-route',
        })
        return { ok: false, clarificationNeeded: true, error: 'Nói rõ tên địa điểm cần tới để Agent tính tuyến mát ước tính.' }
      }
      const routeAliasText = [
        args.placeName,
        args.toPlaceName,
        args.destinationName,
        args.fromPlaceName,
        args.originName,
      ].filter(Boolean).join(' ')
      const routeAliases = resolveCuratedRouteAliases(routeAliasText)
      const hasExplicitDestination = Boolean(routeArgs.placeName)
        || (Number.isFinite(Number(routeArgs.toLat)) && Number.isFinite(Number(routeArgs.toLng)))
      const foundTarget = findRouteablePlace({
        placeName: routeArgs.toPlaceName || routeArgs.destinationName || routeArgs.placeName,
        lat: routeArgs.toLat,
        lng: routeArgs.toLng,
        candidates: [
          selectedPlace,
          activeDestination,
          ...agentResolvedPlacesRef.current,
          ...placeRegistry,
          ...places,
        ],
      }) || (hasExplicitDestination ? null : selectedPlace)
      const target = foundTarget || (Number.isFinite(Number(routeArgs.toLat)) && Number.isFinite(Number(routeArgs.toLng))
        ? createAgentRouteEndpointPlace({
          lat: routeArgs.toLat,
          lng: routeArgs.toLng,
          role: 'destination',
          name: routeArgs.toPlaceName || routeArgs.destinationName || routeArgs.placeName || 'Điểm đến từ tọa độ Agent',
        })
        : null)
      const toLat = target?.lat
      const toLng = target?.lng
      if (!Number.isFinite(Number(toLat)) || !Number.isFinite(Number(toLng))) return { ok: false, error: 'Chưa có điểm đến để tính đường.' }
      const preference = 'coolest'
      const origin = routeAliases.origin
        || resolveCuratedAlias(args.fromPlaceName || args.originName || '', { role: 'origin' })
        || (Number.isFinite(Number(routeArgs.fromLat)) && Number.isFinite(Number(routeArgs.fromLng))
          ? createAgentRouteEndpointPlace({
            lat: routeArgs.fromLat,
            lng: routeArgs.fromLng,
            role: 'origin',
            name: routeArgs.fromPlaceName || routeArgs.originName || 'Điểm xuất phát từ tọa độ Agent',
          })
          : null)
        || activeOrigin
        || userLocation
      const originLat = origin.lat
      const originLng = origin.lng
      const registryOrigin = rememberRegistryPlace({ ...origin, role: 'origin' }) || origin
      const result = await runRouteCalculation({
        toLat,
        toLng,
        fromLat: originLat,
        fromLng: originLng,
        preference,
        candidateMode: 'cool',
        originSource: registryOrigin.source || origin.source || 'default',
      })
      const singleRoute = result.stale ? [] : result.routes
      if (target) {
        const registryTarget = rememberRegistryPlace({ ...target, source: target.source || 'agent', role: 'destination' }) || target
        setSelectedPlace(registryTarget)
        setFlyToLocation({ lat: toLat, lng: toLng, zoom: 15, id: registryTarget.id })
      }
      recordValidationEvent({
        type: 'tool_result',
        toolName: 'get_route',
        preference,
        origin: { lat: originLat, lng: originLng, source: registryOrigin.source || origin.source || 'default' },
        destination: { lat: toLat, lng: toLng },
        selectedPlace: target || null,
        routeCount: singleRoute.length,
        routes: singleRoute,
        ok: singleRoute.length > 0,
      })
      return { routes: singleRoute, selectedPlace: target || null, preference }
    },
    async navigate_map(args = {}) {
      const routeArgs = forceEstimatedCoolRouteToolArgs(args)
      const result = await navigateMap(routeArgs)
      recordValidationEvent({
        type: 'tool_result',
        toolName: 'navigate_map',
        preference: routeArgs.preference,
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
      const originLat = args.lat ?? activeOrigin?.lat ?? userLocation.lat
      const originLng = args.lng ?? activeOrigin?.lng ?? userLocation.lng
      const nextWeather = await getWeather(originLat, originLng)
      setWeather(nextWeather)
      recordValidationEvent({
        type: 'tool_result',
        toolName: 'get_current_environment',
        origin: { lat: originLat, lng: originLng, source: activeOrigin?.source || userLocation.source || 'default' },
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
  }), [activeDestination, activeOrigin, navigateMap, placeRegistry, places, recordValidationEvent, rememberRegistryPlace, runRouteCalculation, selectedPlace, userMemory, userLocation])

  const appContext = useMemo(() => ({
    places,
    placeRegistry,
    selectedPlace,
    activeOrigin,
    activeDestination,
    gpsStatus,
    routes,
    weather,
    userMemory,
    userLocation,
    mapCenter: userLocation ? [userLocation.lng, userLocation.lat] : HCM_CENTER,
  }), [activeDestination, activeOrigin, gpsStatus, placeRegistry, places, selectedPlace, routes, weather, userMemory, userLocation])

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
          activeOrigin,
          activeDestination,
          gpsStatus,
          placeRegistry,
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
        setManualOrigin(null)
        setManualDestination(null)
        setEndpointMode(null)
        setRoutes([])
        setRouteCandidates([])
        resetRouteRefs()
        setFlyToLocation(null)
        return { ok: true }
      },
      clearCurrentJourney() {
        clearCurrentJourney()
        return { ok: true }
      },
      removeManualEndpoint(role = 'destination') {
        removeManualEndpoint(role)
        return { ok: true, role }
      },
      selectManualEndpoint(lat, lng, role = endpointMode) {
        const place = applyManualEndpoint({ lat, lng }, role)
        return { ok: Boolean(place), place: summarizePlace(place) }
      },
      async routeManualJourney() {
        const nextRoutes = await handleManualJourneyGo()
        return { ok: nextRoutes.length > 0, routes: nextRoutes.map(summarizeValidationRoute) }
      },
      getPlaceRegistry() {
        return placeRegistry.map(summarizePlace)
      },
      getVisiblePlaces() {
        return visiblePlaces.map(summarizePlace)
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
    handleManualJourneyGo,
    applyManualEndpoint,
    clearCurrentJourney,
    removeManualEndpoint,
    resetRouteRefs,
    places,
    placeRegistry,
    visiblePlaces,
    routeCandidates,
    routes,
    selectedPlace,
    activeOrigin,
    activeDestination,
    gpsStatus,
    endpointMode,
    userLocation,
    userMemory,
    userPins,
    weather,
  ])

  const isJourneyDirty = Boolean(manualOrigin || manualDestination || selectedPlace || routes.length || routeCandidates.length || endpointMode)
  const canRouteJourney = canPlanJourney(activeOrigin, activeDestination)
  const locationStatus = gpsStatus === 'error'
    ? `GPS lỗi, dùng ${activeOrigin?.name || 'điểm mặc định'}`
    : endpointMode === 'origin'
    ? 'Đang chọn điểm đi: chạm bản đồ một lần để đặt'
    : endpointMode === 'destination'
      ? 'Đang chọn điểm đến: chạm bản đồ một lần để đặt'
      : ''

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
      <section className="location-controls" aria-label="Chọn vị trí và đầu cuối tuyến">
        <button
          className={`location-chip${gpsEnabled ? ' active' : ''}`}
          type="button"
          onClick={enableGpsOrigin}
          aria-pressed={gpsEnabled}
        >
          {gpsEnabled ? 'GPS đang bật' : 'Bật vị trí hiện tại'}
        </button>
        <button
          className={`location-chip${endpointMode === 'origin' ? ' active' : ''}`}
          type="button"
          onClick={() => setEndpointMode('origin')}
          aria-pressed={endpointMode === 'origin'}
        >
          Chọn điểm đi
        </button>
        <button
          className={`location-chip${endpointMode === 'destination' ? ' active' : ''}`}
          type="button"
          onClick={() => setEndpointMode('destination')}
          aria-pressed={endpointMode === 'destination'}
        >
          Chọn điểm đến
        </button>
        {endpointMode && (
          <button
            className="location-chip ghost"
            type="button"
            onClick={() => setEndpointMode(null)}
          >
            Hủy chọn
          </button>
        )}
        {manualOrigin && (
          <button className="location-chip ghost" type="button" onClick={() => removeManualEndpoint('origin')}>
            Xóa điểm đi
          </button>
        )}
        {manualDestination && (
          <button className="location-chip ghost" type="button" onClick={() => removeManualEndpoint('destination')}>
            Xóa điểm đến
          </button>
        )}
        <button
          className="location-chip go"
          type="button"
          onClick={handleManualJourneyGo}
          disabled={!canRouteJourney}
        >
          Đi tới
        </button>
        <button
          className="location-chip danger"
          type="button"
          onClick={clearCurrentJourney}
          disabled={!isJourneyDirty}
        >
          Xóa hành trình hiện tại
        </button>
        {locationStatus && (
          <span className="location-status" aria-live="polite">
            {locationStatus}
          </span>
        )}
        {gpsError && <span className="location-error">{gpsError}</span>}
      </section>
      <main className="map-stage">
        <Map
          key={mapTheme}
          stations={mergedStations}
          selectedStationId={selectedStationId}
          onSelectStation={setSelectedStationId}
          mapTheme={mapTheme}
          routes={routes}
          places={visiblePlaces}
          selectedPlace={selectedPlace}
          onSelectPlace={handleSelectPlace}
          onRouteToPlace={handleRouteToPlace}
          onClosePlacePopup={() => setSelectedPlace(null)}
          userLocation={userLocation}
          userPins={userPins}
          onAddPin={addPin}
          onRemovePin={removePin}
          endpointMode={endpointMode}
          onMapEndpointSelect={applyManualEndpoint}
          flyToLocation={flyToLocation}
          flyToTarget={flyToLocation}
        />
        {routeCandidates.length > 0 && (
          <section
            className="route-candidates-panel"
            aria-label="Tuyến mát ước tính"
          >
            <div className="route-candidates-title">Tuyến mát ước tính</div>
            <div className="route-candidates-list">
              {routeCandidates.map((candidate) => {
                const isActive = routes[0]?.id === candidate.id
                return (
                  <button
                    key={candidate.id}
                    className={`route-candidate-card${isActive ? ' active' : ''}`}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleSelectRouteCandidate(candidate)}
                  >
                    <span className="route-candidate-name">{candidate.label || 'Tuyến mát ước tính'}</span>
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
