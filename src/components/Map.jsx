import { useEffect, useMemo, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import Popup from './Popup'
import PlacePopup from './PlacePopup'
import Legend from './Legend'
import { routePlaceFromPopup } from '../services/placePopupFlow.js'
import { getRouteLayerSummary, syncRouteLayer } from './mapRouteLayer.js'
import { getGreenOverlayLayerSummary, syncGreenOverlayLayers } from './hcmGreenOverlayLayer.js'
import './Map.css'

const STATUS_COLORS = {
  unhealthy: '#ef4444',
  moderate: '#f59e0b',
  good: '#22c55e',
}

const MAP_STYLES = {
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  light: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
}

function toUserLocationGeoJson(userLocation) {
  return {
    type: 'FeatureCollection',
    features: userLocation
      ? [{
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [userLocation.lng, userLocation.lat] },
        properties: {
          source: userLocation.source || 'default',
          heading: Number.isFinite(Number(userLocation.heading)) ? Number(userLocation.heading) : 0,
          label: userLocation.name || userLocation.label || 'Vị trí',
        },
      }]
      : [],
  }
}

function toUserPinsGeoJson(userPins = []) {
  return {
    type: 'FeatureCollection',
    features: userPins.map((pin) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [pin.lng, pin.lat] },
      properties: {
        id: pin.id,
        label: pin.label || 'Ghim mới',
      },
    })),
  }
}


function toPlacesGeoJson(places = []) {
  return {
    type: 'FeatureCollection',
    features: places
      .filter((place) => Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lng)))
      .map((place) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [Number(place.lng), Number(place.lat)] },
        properties: {
          id: place.id,
          name: place.name || 'Địa điểm',
          type: place.type || 'place',
        },
      })),
  }
}

function toSelectedPlaceGeoJson(selectedPlace) {
  return {
    type: 'FeatureCollection',
    features: selectedPlace && Number.isFinite(Number(selectedPlace.lat)) && Number.isFinite(Number(selectedPlace.lng))
      ? [{
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [Number(selectedPlace.lng), Number(selectedPlace.lat)] },
        properties: {
          id: selectedPlace.id,
          name: selectedPlace.name || 'Điểm đã chọn',
          type: selectedPlace.type || 'place',
        },
      }]
      : [],
  }
}

function toGeoJson(stations) {
  return {
    type: 'FeatureCollection',
    features: stations.map((station) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [station.lng, station.lat] },
      properties: {
        ...station,
        live: Boolean(station.live),
        color: STATUS_COLORS[station.status],
        radius: 4.5,
      },
    })),
  }
}

function publishRouteDebugHandle(mapRef, routesRef, placesGeoJsonRef, userLocationRef, placesRef) {
  if (typeof window === 'undefined') return

  window.__MAPMAT_ROUTE_DEBUG__ = {
    getSummary() {
      return getRouteLayerSummary(mapRef.current)
    },
    getActiveRoute() {
      const route = routesRef.current?.[0]
      if (!route?.geometry?.coordinates?.length) return null
      return {
        id: route.id,
        label: route.label,
        source: route.source,
        geometryType: route.geometry.type,
        coordinateCount: route.geometry.coordinates.length,
        firstCoordinate: route.geometry.coordinates[0],
        lastCoordinate: route.geometry.coordinates.at(-1),
      }
    },
    getPlaceMarkerSummary() {
      const data = placesGeoJsonRef.current?.features?.length
        ? placesGeoJsonRef.current
        : toPlacesGeoJson(placesRef?.current || [])
      return {
        count: data?.features?.length || 0,
        names: (data?.features || []).map((feature) => feature.properties?.name).filter(Boolean),
      }
    },
    getUserLocation() {
      return userLocationRef?.current
        ? { lat: userLocationRef.current.lat, lng: userLocationRef.current.lng, source: userLocationRef.current.source || null, heading: userLocationRef.current.heading ?? null }
        : null
    },
    projectLngLat(lng, lat) {
      const map = mapRef.current
      if (!map) return null
      const point = map.project([Number(lng), Number(lat)])
      const rect = map.getCanvas().getBoundingClientRect()
      return {
        x: rect.left + point.x,
        y: rect.top + point.y,
        containerX: point.x,
        containerY: point.y,
      }
    },
  }
}

function publishGreenOverlayDebugHandle(mapRef) {
  if (typeof window === 'undefined') return

  window.__MAPMAT_GREEN_DEBUG__ = {
    getSummary() {
      return getGreenOverlayLayerSummary(mapRef.current)
    },
  }
}

const POPUP_MIN_ANCHOR_Y = 176
const STATION_POPUP_MIN_ANCHOR_Y = 384

function clampPopupPosition(point, minAnchorY = POPUP_MIN_ANCHOR_Y) {
  if (typeof window === 'undefined') return point
  return {
    x: Math.min(Math.max(point.x, 174), window.innerWidth - 174),
    y: Math.min(Math.max(point.y, minAnchorY), window.innerHeight - 28),
  }
}

function clampStationPopupPosition(point) {
  return clampPopupPosition(point, STATION_POPUP_MIN_ANCHOR_Y)
}

function Map({
  stations,
  selectedStationId,
  onSelectStation,
  mapTheme = 'dark',
  routes = [],
  places = [],
  selectedPlace = null,
  onSelectPlace,
  onRouteToPlace,
  onClosePlacePopup,
  userLocation = null,
  userPins = [],
  onAddPin,
  onRemovePin,
  endpointMode = 'destination',
  onMapEndpointSelect,
  flyToLocation = null,
  flyToTarget = null,
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const stationsRef = useRef(stations)
  const routesRef = useRef(routes)
  const placesRef = useRef(places)
  const selectedPlaceRef = useRef(selectedPlace)
  const onSelectPlaceRef = useRef(onSelectPlace)
  const onRouteToPlaceRef = useRef(onRouteToPlace)
  const onClosePlacePopupRef = useRef(onClosePlacePopup)
  const userLocationRef = useRef(userLocation)
  const userPinsRef = useRef(userPins)
  const onAddPinRef = useRef(onAddPin)
  const onRemovePinRef = useRef(onRemovePin)
  const endpointModeRef = useRef(endpointMode)
  const onMapEndpointSelectRef = useRef(onMapEndpointSelect)
  const flyToLocationRef = useRef(flyToLocation)
  const pointerGestureRef = useRef({ moved: false, start: null, lastGestureEnd: 0 })
  const geoJsonRef = useRef(toGeoJson(stations))
  const userLocationGeoJsonRef = useRef(toUserLocationGeoJson(userLocation))
  const userPinsGeoJsonRef = useRef(toUserPinsGeoJson(userPins))
  const placesGeoJsonRef = useRef(toPlacesGeoJson(places))
  const selectedPlaceGeoJsonRef = useRef(toSelectedPlaceGeoJson(selectedPlace))
  const pulseFrameRef = useRef(null)
  const onSelectStationRef = useRef(onSelectStation)
  const [popupPosition, setPopupPosition] = useState(null)
  const [placePopupPosition, setPlacePopupPosition] = useState(null)
  const selectedStation = useMemo(
    () => stations.find((station) => station.id === selectedStationId) ?? null,
    [stations, selectedStationId],
  )
  const geoJson = useMemo(() => toGeoJson(stations), [stations])
  const placesGeoJson = useMemo(() => toPlacesGeoJson(places), [places])
  const selectedPlaceGeoJson = useMemo(() => toSelectedPlaceGeoJson(selectedPlace), [selectedPlace])
  const userLocationGeoJson = useMemo(() => toUserLocationGeoJson(userLocation), [userLocation])
  const userPinsGeoJson = useMemo(() => toUserPinsGeoJson(userPins), [userPins])

  useEffect(() => {
    stationsRef.current = stations
  }, [stations])

  useEffect(() => {
    routesRef.current = routes
  }, [routes])

  useEffect(() => {
    placesRef.current = places
  }, [places])

  useEffect(() => {
    selectedPlaceRef.current = selectedPlace
  }, [selectedPlace])

  useEffect(() => {
    onSelectPlaceRef.current = onSelectPlace
  }, [onSelectPlace])

  useEffect(() => {
    onRouteToPlaceRef.current = onRouteToPlace
  }, [onRouteToPlace])

  useEffect(() => {
    onClosePlacePopupRef.current = onClosePlacePopup
  }, [onClosePlacePopup])

  useEffect(() => {
    userLocationRef.current = userLocation
  }, [userLocation])

  useEffect(() => {
    userPinsRef.current = userPins
  }, [userPins])

  useEffect(() => {
    onAddPinRef.current = onAddPin
  }, [onAddPin])

  useEffect(() => {
    onRemovePinRef.current = onRemovePin
  }, [onRemovePin])

  useEffect(() => {
    endpointModeRef.current = endpointMode
  }, [endpointMode])

  useEffect(() => {
    onMapEndpointSelectRef.current = onMapEndpointSelect
  }, [onMapEndpointSelect])

  useEffect(() => {
    flyToLocationRef.current = flyToTarget || flyToLocation
  }, [flyToLocation, flyToTarget])

  useEffect(() => {
    geoJsonRef.current = geoJson
  }, [geoJson])

  useEffect(() => {
    placesGeoJsonRef.current = placesGeoJson
  }, [placesGeoJson])

  useEffect(() => {
    selectedPlaceGeoJsonRef.current = selectedPlaceGeoJson
  }, [selectedPlaceGeoJson])

  useEffect(() => {
    userLocationGeoJsonRef.current = userLocationGeoJson
  }, [userLocationGeoJson])

  useEffect(() => {
    userPinsGeoJsonRef.current = userPinsGeoJson
  }, [userPinsGeoJson])

  useEffect(() => {
    onSelectStationRef.current = onSelectStation
  }, [onSelectStation])

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLES[mapTheme] ?? MAP_STYLES.dark,
      center: [106.7009, 10.7769],
      zoom: 10,
      pitch: 30,
      bearing: -8,
      attributionControl: false,
    })

    mapRef.current = map
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-left')
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left')

    map.on('load', () => {
      map.addSource('stations', { type: 'geojson', data: toGeoJson(stationsRef.current) })
      map.addSource('places', { type: 'geojson', data: toPlacesGeoJson(placesRef.current) })
      map.addSource('selected-place', { type: 'geojson', data: toSelectedPlaceGeoJson(selectedPlaceRef.current) })
      map.addSource('user-location', { type: 'geojson', data: toUserLocationGeoJson(userLocationRef.current) })
      map.addSource('user-pins', { type: 'geojson', data: toUserPinsGeoJson(userPinsRef.current) })

      const syncGreenOverlay = () => {
        const result = syncGreenOverlayLayers(map)
        publishGreenOverlayDebugHandle(mapRef)
        return result.status !== 'deferred'
      }

      if (!syncGreenOverlay()) {
        const syncGreenOverlayUntilReady = () => {
          if (!syncGreenOverlay()) return
          map.off('idle', syncGreenOverlayUntilReady)
          map.off('styledata', syncGreenOverlayUntilReady)
        }
        map.on('idle', syncGreenOverlayUntilReady)
        map.on('styledata', syncGreenOverlayUntilReady)
      }

      map.addLayer({
        id: 'user-location-pulse',
        type: 'circle',
        source: 'user-location',
        paint: {
          'circle-radius': 20,
          'circle-color': '#3b82f6',
          'circle-opacity': 0.28,
          'circle-blur': 0.35,
        },
      })

      map.addLayer({
        id: 'user-location-dot',
        type: 'circle',
        source: 'user-location',
        paint: {
          'circle-radius': 7,
          'circle-color': '#3b82f6',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
          'circle-stroke-opacity': 0.95,
        },
      })

      map.addLayer({
        id: 'user-location-heading',
        type: 'symbol',
        source: 'user-location',
        layout: {
          'text-field': '▲',
          'text-size': 15,
          'text-rotate': ['get', 'heading'],
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: {
          'text-color': '#bfdbfe',
          'text-halo-color': '#0f172a',
          'text-halo-width': 1.2,
        },
      })

      map.addLayer({
        id: 'user-pins',
        type: 'circle',
        source: 'user-pins',
        paint: {
          'circle-radius': 8,
          'circle-color': '#f59e0b',
          'circle-opacity': 0.95,
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      })

      map.addLayer({
        id: 'user-pin-labels',
        type: 'symbol',
        source: 'user-pins',
        layout: {
          'text-field': ['to-string', ['get', 'label']],
          'text-size': 12,
          'text-font': ['Open Sans Semibold', 'Arial Unicode MS Regular'],
          'text-offset': [0, -1.45],
          'text-anchor': 'bottom',
          'text-allow-overlap': true,
        },
        paint: {
          'text-color': '#fef3c7',
          'text-halo-color': 'rgba(15, 23, 42, 0.82)',
          'text-halo-width': 1.2,
        },
      })

      map.addLayer({
        id: 'station-circles',
        type: 'circle',
        source: 'stations',
        paint: {
          'circle-radius': 4.5,
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.4,
          'circle-stroke-width': 0,
        },
      })

      map.addLayer({
        id: 'place-dots',
        type: 'circle',
        source: 'places',
        paint: {
          'circle-radius': 5.5,
          'circle-color': '#f8fafc',
          'circle-opacity': 0.78,
          'circle-stroke-color': 'rgba(15, 23, 42, 0.82)',
          'circle-stroke-width': 1,
        },
      })

      map.addLayer({
        id: 'place-labels',
        type: 'symbol',
        source: 'places',
        layout: {
          'text-field': ['to-string', ['get', 'name']],
          'text-size': 10,
          'text-font': ['Open Sans Semibold', 'Arial Unicode MS Regular'],
          'text-offset': [0, 1.15],
          'text-anchor': 'top',
          'text-allow-overlap': false,
          'text-optional': true,
        },
        paint: {
          'text-color': '#f8fafc',
          'text-halo-color': 'rgba(2, 6, 23, 0.92)',
          'text-halo-width': 1.4,
        },
      })

      map.addLayer({
        id: 'selected-place-highlight',
        type: 'circle',
        source: 'selected-place',
        paint: {
          'circle-radius': 10,
          'circle-color': '#c5a55a',
          'circle-opacity': 0.95,
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
          'circle-stroke-opacity': 0.9,
        },
      })

      syncRouteLayer(map, routesRef.current)
      publishRouteDebugHandle(mapRef, routesRef, placesGeoJsonRef, userLocationRef, placesRef)
      publishGreenOverlayDebugHandle(mapRef)

      map.on('mouseenter', 'place-dots', () => {
        map.getCanvas().style.cursor = 'pointer'
      })

      map.on('mouseleave', 'place-dots', () => {
        map.getCanvas().style.cursor = ''
      })

      map.on('click', 'place-dots', (event) => {
        const feature = event.features?.[0]
        const id = feature?.properties?.id
        const place = placesRef.current.find((item) => String(item.id) === String(id))
        if (!place) return
        const point = map.project([place.lng, place.lat])
        onSelectStationRef.current?.(null)
        setPlacePopupPosition(clampPopupPosition(point))
        onSelectPlaceRef.current?.(place)
      })

      map.on('mouseenter', 'station-circles', () => {
        map.getCanvas().style.cursor = 'pointer'
      })

      map.on('mouseleave', 'station-circles', () => {
        map.getCanvas().style.cursor = ''
      })

      map.on('click', 'station-circles', (event) => {
        const feature = event.features?.[0]
        if (!feature) return
        const id = Number(feature.properties.id)
        const station = stationsRef.current.find((item) => item.id === id)
        if (!station) return
        const point = map.project([station.lng, station.lat])
        onClosePlacePopupRef.current?.()
        onSelectStationRef.current(id)
        setPopupPosition(clampStationPopupPosition(point))
      })

      map.on('contextmenu', (event) => {
        event.preventDefault()
        onAddPinRef.current?.({
          id: Date.now(),
          label: 'Ghim mới',
          lat: event.lngLat.lat,
          lng: event.lngLat.lng,
        })
      })

      map.on('mouseenter', 'user-pins', () => {
        map.getCanvas().style.cursor = 'pointer'
      })

      map.on('mouseleave', 'user-pins', () => {
        map.getCanvas().style.cursor = ''
      })

      map.on('click', 'user-pins', (event) => {
        const feature = event.features?.[0]
        const id = feature?.properties?.id
        if (id !== undefined) onRemovePinRef.current?.(Number(id))
      })

      const recordPointerStart = (point) => {
        pointerGestureRef.current = {
          ...pointerGestureRef.current,
          moved: false,
          start: point ? { x: point.x, y: point.y } : null,
        }
      }

      const recordPointerMove = (point) => {
        const start = pointerGestureRef.current.start
        if (!start || !point) return
        const dx = Math.abs(point.x - start.x)
        const dy = Math.abs(point.y - start.y)
        if (dx > 8 || dy > 8) pointerGestureRef.current.moved = true
      }

      const recordGestureEnd = () => {
        pointerGestureRef.current = {
          ...pointerGestureRef.current,
          moved: true,
          start: null,
          lastGestureEnd: performance.now(),
        }
      }

      map.on('mousedown', (event) => recordPointerStart(event.point))
      map.on('touchstart', (event) => recordPointerStart(event.point))
      map.on('mousemove', (event) => recordPointerMove(event.point))
      map.on('touchmove', (event) => recordPointerMove(event.point))
      map.on('dragstart', () => { pointerGestureRef.current.moved = true })
      map.on('zoomstart', () => { pointerGestureRef.current.moved = true })
      map.on('dragend', recordGestureEnd)
      map.on('zoomend', recordGestureEnd)

      map.on('click', (event) => {
        const role = endpointModeRef.current
        if (!role) return
        const gesture = pointerGestureRef.current
        const justMoved = gesture.moved || performance.now() - gesture.lastGestureEnd < 180
        pointerGestureRef.current = { moved: false, start: null, lastGestureEnd: gesture.lastGestureEnd }
        if (justMoved) return
        const features = map.queryRenderedFeatures(event.point, { layers: ['station-circles', 'user-pins', 'place-dots'] })
        if (features.length) return
        onSelectStationRef.current(null)
        const selected = onMapEndpointSelectRef.current?.(event.lngLat, role)
        if (selected) endpointModeRef.current = null
      })

      let startTime = performance.now()
      const animatePulse = (timestamp) => {
        if (!mapRef.current || !map.getLayer('user-location-pulse')) return
        const progress = ((timestamp - startTime) % 1600) / 1600
        const radius = 16 + Math.sin(progress * Math.PI) * 12
        const opacity = 0.18 + Math.cos(progress * Math.PI * 2) * 0.1
        map.setPaintProperty('user-location-pulse', 'circle-radius', radius)
        map.setPaintProperty('user-location-pulse', 'circle-opacity', Math.max(0.08, opacity))
        pulseFrameRef.current = window.requestAnimationFrame(animatePulse)
      }
      pulseFrameRef.current = window.requestAnimationFrame(animatePulse)
    })

    return () => {
      if (pulseFrameRef.current) window.cancelAnimationFrame(pulseFrameRef.current)
      if (typeof window !== 'undefined') {
        delete window.__MAPMAT_ROUTE_DEBUG__
        delete window.__MAPMAT_GREEN_DEBUG__
      }
      map.remove()
      mapRef.current = null
    }
  }, [mapTheme])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return undefined

    let disposed = false
    const syncCurrentGreenOverlay = () => {
      if (disposed) return false
      const result = syncGreenOverlayLayers(map)
      publishGreenOverlayDebugHandle(mapRef)
      return result.status !== 'deferred'
    }

    if (syncCurrentGreenOverlay()) return undefined

    map.once('load', syncCurrentGreenOverlay)
    map.on('styledata', syncCurrentGreenOverlay)
    map.on('idle', syncCurrentGreenOverlay)

    return () => {
      disposed = true
      map.off('load', syncCurrentGreenOverlay)
      map.off('styledata', syncCurrentGreenOverlay)
      map.off('idle', syncCurrentGreenOverlay)
    }
  }, [mapTheme])

  useEffect(() => {
    const map = mapRef.current
    if (!map?.getSource('stations')) return
    map.getSource('stations').setData(geoJson)
  }, [geoJson])

  useEffect(() => {
    const map = mapRef.current
    if (!map?.getSource('places')) return
    map.getSource('places').setData(placesGeoJson)
  }, [placesGeoJson])

  useEffect(() => {
    const map = mapRef.current
    if (!map?.getSource('selected-place')) return
    map.getSource('selected-place').setData(selectedPlaceGeoJson)
  }, [selectedPlaceGeoJson])

  useEffect(() => {
    const map = mapRef.current
    if (!map?.getSource('user-location')) return
    map.getSource('user-location').setData(userLocationGeoJson)
  }, [userLocationGeoJson])

  useEffect(() => {
    const map = mapRef.current
    if (!map?.getSource('user-pins')) return
    map.getSource('user-pins').setData(userPinsGeoJson)
  }, [userPinsGeoJson])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return undefined

    let disposed = false
    const syncCurrentRoute = () => {
      if (disposed) return false
      const result = syncRouteLayer(map, routesRef.current)
      publishRouteDebugHandle(mapRef, routesRef, placesGeoJsonRef, userLocationRef, placesRef)
      return result.status !== 'deferred'
    }

    if (syncCurrentRoute()) return undefined

    map.once('load', syncCurrentRoute)
    map.on('styledata', syncCurrentRoute)
    map.on('idle', syncCurrentRoute)

    return () => {
      disposed = true
      map.off('load', syncCurrentRoute)
      map.off('styledata', syncCurrentRoute)
      map.off('idle', syncCurrentRoute)
    }
  }, [routes])


  useEffect(() => {
    const map = mapRef.current
    const target = flyToTarget || flyToLocation
    if (!map || !target) return
    const { lat, lng, zoom = 14 } = target
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    map.flyTo({ center: [lng, lat], zoom, speed: 0.85, curve: 1.35, essential: true })
  }, [flyToLocation, flyToTarget])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedPlace) {
      setPlacePopupPosition(null)
      return undefined
    }

    const updatePlacePopupPosition = () => {
      const point = map.project([Number(selectedPlace.lng), Number(selectedPlace.lat)])
      setPlacePopupPosition(clampPopupPosition(point))
    }

    updatePlacePopupPosition()
    map.on('move', updatePlacePopupPosition)
    map.on('zoom', updatePlacePopupPosition)
    map.on('pitch', updatePlacePopupPosition)
    map.on('rotate', updatePlacePopupPosition)
    map.on('resize', updatePlacePopupPosition)

    return () => {
      map.off('move', updatePlacePopupPosition)
      map.off('zoom', updatePlacePopupPosition)
      map.off('pitch', updatePlacePopupPosition)
      map.off('rotate', updatePlacePopupPosition)
      map.off('resize', updatePlacePopupPosition)
    }
  }, [selectedPlace, selectedPlace?.lat, selectedPlace?.lng])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedStation) return undefined

    const updatePopupPosition = () => {
      const point = map.project([selectedStation.lng, selectedStation.lat])
      setPopupPosition(clampStationPopupPosition(point))
    }

    updatePopupPosition()
    map.on('move', updatePopupPosition)
    map.on('zoom', updatePopupPosition)
    map.on('pitch', updatePopupPosition)
    map.on('rotate', updatePopupPosition)
    map.on('resize', updatePopupPosition)

    return () => {
      map.off('move', updatePopupPosition)
      map.off('zoom', updatePopupPosition)
      map.off('pitch', updatePopupPosition)
      map.off('rotate', updatePopupPosition)
      map.off('resize', updatePopupPosition)
    }
  }, [selectedStation, selectedStation?.lat, selectedStation?.lng])

  useEffect(() => {
    const map = mapRef.current
    const station = stations.find((item) => item.id === selectedStationId)
    if (!map || !station) return

    const point = map.project([station.lng, station.lat])
    setPopupPosition(clampStationPopupPosition(point))
  }, [selectedStationId, stations])

  return (
    <section className="map-wrap">
      <div ref={containerRef} className="map-container" aria-label="Bản đồ Sài Gòn" />
      <div className="map-vignette" />
      <div className="scanline" />
      {selectedStation && popupPosition && (
        <Popup station={selectedStation} position={popupPosition} onClose={() => onSelectStation(null)} />
      )}
      {!selectedStation && selectedPlace && placePopupPosition && (
        <PlacePopup
          place={selectedPlace}
          position={placePopupPosition}
          onClose={() => onClosePlacePopupRef.current?.()}
          onRoute={(place) => routePlaceFromPopup(
            place,
            onRouteToPlaceRef.current,
            onClosePlacePopupRef.current,
          )}
        />
      )}
      <Legend />
    </section>
  )
}

export default Map
