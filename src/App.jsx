import { useEffect, useMemo, useState } from 'react'
import Map from './components/Map'
import Dashboard from './components/Dashboard'
import { fetchAqi } from './api/fetchAqi'
import { stations } from './data/stations'

const REFRESH_INTERVAL_MS = 180000

function getAqiStatus(aqi) {
  if (aqi > 150) return 'unhealthy'
  if (aqi > 50) return 'moderate'
  return 'good'
}

function App() {
  const [liveAqi, setLiveAqi] = useState({})
  const [apiStatus, setApiStatus] = useState('loading')
  const [isFetching, setIsFetching] = useState(true)
  const [selectedStationId, setSelectedStationId] = useState(null)
  const [mapTheme, setMapTheme] = useState('dark')

  const liveStations = useMemo(() => stations.filter((station) => station.live), [])

  const loadLiveAqi = async () => {
    setIsFetching(true)

    try {
      const results = await fetchAqi(liveStations.map(({ id, lat, lng }) => ({ id, lat, lng })))
      const successfulResults = results.filter((result) => result.aqi !== null)

      setLiveAqi(Object.fromEntries(results.map((result) => [result.id, result])))
      setApiStatus(successfulResults.length > 0 ? 'loaded' : 'failed')
    } finally {
      setIsFetching(false)
    }
  }

  useEffect(() => {
    loadLiveAqi()
    const intervalId = window.setInterval(loadLiveAqi, REFRESH_INTERVAL_MS)

    return () => window.clearInterval(intervalId)
  }, [])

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
      pm10: realtime.pm10,
      status,
      spray: realtime.aqi > 150,
      realtimeLoaded: true,
      reason: `Dữ liệu realtime Open-Meteo: AQI ${realtime.aqi}, PM2.5 ${realtime.pm25 ?? 'N/A'}, PM10 ${realtime.pm10 ?? 'N/A'}`,
    }
  }), [liveAqi])

  return (
    <div className="app-shell">
      <Dashboard
        stations={mergedStations}
        apiStatus={isFetching ? 'loading' : apiStatus}
        selectedStationId={selectedStationId}
        onSelectStation={setSelectedStationId}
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
        />
      </main>
    </div>
  )
}

export default App
