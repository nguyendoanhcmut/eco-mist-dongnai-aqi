import { useEffect, useMemo, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import Popup from './Popup'
import Legend from './Legend'
import './Map.css'

const STATUS_COLORS = {
  unhealthy: '#ef4444',
  moderate: '#f59e0b',
  good: '#22c55e',
}

const MAP_STYLES = {
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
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
        radius: Math.max(8, Math.min(26, station.aqi / 7)),
      },
    })),
  }
}

function Map({ stations, selectedStationId, onSelectStation, mapTheme = 'dark' }) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const stationsRef = useRef(stations)
  const geoJsonRef = useRef(null)
  const onSelectStationRef = useRef(onSelectStation)
  const [popupPosition, setPopupPosition] = useState(null)
  const selectedStation = useMemo(
    () => stations.find((station) => station.id === selectedStationId) ?? null,
    [stations, selectedStationId],
  )
  const geoJson = useMemo(() => toGeoJson(stations), [stations])
  stationsRef.current = stations
  geoJsonRef.current = geoJson
  onSelectStationRef.current = onSelectStation

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLES[mapTheme] ?? MAP_STYLES.dark,
      center: [106.85, 10.95],
      zoom: 10,
      pitch: 30,
      bearing: -8,
      attributionControl: false,
    })

    mapRef.current = map
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-left')
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left')

    map.on('load', () => {
      map.addSource('stations', { type: 'geojson', data: geoJsonRef.current })

      map.addLayer({
        id: 'station-glow',
        type: 'circle',
        source: 'stations',
        filter: ['==', ['get', 'status'], 'unhealthy'],
        paint: {
          'circle-radius': ['+', ['get', 'radius'], 14],
          'circle-color': '#ef4444',
          'circle-opacity': 0.22,
          'circle-blur': 0.75,
        },
      })

      map.addLayer({
        id: 'station-rings',
        type: 'circle',
        source: 'stations',
        paint: {
          'circle-radius': ['+', ['get', 'radius'], 5],
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.16,
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': 1,
          'circle-stroke-opacity': 0.45,
        },
      })

      map.addLayer({
        id: 'station-circles',
        type: 'circle',
        source: 'stations',
        paint: {
          'circle-radius': ['get', 'radius'],
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.92,
          'circle-stroke-color': [
            'case',
            ['==', ['get', 'live'], true],
            '#ffffff',
            'rgba(255,255,255,0.3)',
          ],
          'circle-stroke-width': [
            'case',
            ['==', ['get', 'live'], true],
            3,
            1,
          ],
          'circle-stroke-opacity': 0.9,
        },
      })

      map.addLayer({
        id: 'station-labels',
        type: 'symbol',
        source: 'stations',
        layout: {
          'text-field': ['to-string', ['get', 'aqi']],
          'text-size': 11,
          'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
          'text-offset': [0, 0],
          'text-anchor': 'center',
          'text-allow-overlap': true,
        },
        paint: {
          'text-color': '#0f172a',
          'text-halo-color': 'rgba(255,255,255,0.65)',
          'text-halo-width': 0.8,
        },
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
        onSelectStationRef.current(id)
        setPopupPosition({ x: point.x, y: point.y })
      })

      map.on('click', (event) => {
        const features = map.queryRenderedFeatures(event.point, { layers: ['station-circles'] })
        if (!features.length) onSelectStationRef.current(null)
      })
    })

    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map?.getSource('stations')) return
    map.getSource('stations').setData(geoJson)
  }, [geoJson])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedStation) return undefined

    const updatePopupPosition = () => {
      const point = map.project([selectedStation.lng, selectedStation.lat])
      setPopupPosition({ x: point.x, y: point.y })
    }

    updatePopupPosition()
    map.on('move', updatePopupPosition)
    map.on('zoom', updatePopupPosition)
    map.on('pitch', updatePopupPosition)

    return () => {
      map.off('move', updatePopupPosition)
      map.off('zoom', updatePopupPosition)
      map.off('pitch', updatePopupPosition)
    }
  }, [selectedStation])

  useEffect(() => {
    const map = mapRef.current
    const station = stations.find((item) => item.id === selectedStationId)
    if (!map || !station) return

    map.flyTo({
      center: [station.lng, station.lat],
      zoom: 12,
      speed: 1.5,
    })

    const point = map.project([station.lng, station.lat])
    setPopupPosition({ x: point.x, y: point.y })
  }, [selectedStationId])

  return (
    <section className="map-wrap">
      <div ref={containerRef} className="map-container" aria-label="Bản đồ ô nhiễm Đồng Nai" />
      <div className="map-vignette" />
      <div className="scanline" />
      {selectedStation && popupPosition && (
        <Popup station={selectedStation} position={popupPosition} onClose={() => onSelectStation(null)} />
      )}
      <Legend />
    </section>
  )
}

export default Map
