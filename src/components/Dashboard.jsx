import { useEffect, useMemo, useState } from 'react'
import './Dashboard.css'

function getAqiBand(aqi) {
  if (aqi > 150) return 'red'
  if (aqi > 100) return 'orange'
  if (aqi > 50) return 'yellow'
  return 'green'
}

function Dashboard({ stations, weather, mapTheme, setMapTheme }) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const avgAqi = useMemo(() => {
    if (!stations.length) return 0
    const total = stations.reduce((sum, station) => sum + Number(station.aqi || 0), 0)
    return Math.round(total / stations.length)
  }, [stations])

  const currentTemp = useMemo(() => {
    if (Number.isFinite(Number(weather?.temp))) return Math.round(Number(weather.temp))

    const stationTemps = stations
      .map((station) => Number(station.temp))
      .filter((temp) => Number.isFinite(temp))
    if (!stationTemps.length) return null
    const total = stationTemps.reduce((sum, temp) => sum + temp, 0)
    return Math.round(total / stationTemps.length)
  }, [stations, weather])

  const aqiBand = getAqiBand(avgAqi)

  return (
    <header className="dashboard" aria-label="Trạng thái trên cùng">
      <div className="dashboard-status-strip" aria-label="AQI, thời gian và nhiệt độ">
        <span className={`aqi-badge ${aqiBand}`}>AQI {avgAqi}</span>
        <span className="temperature-chip">
          {currentTemp === null ? 'Nhiệt độ --' : `Nhiệt độ ${currentTemp}°C`}
        </span>
        <time className="clock" aria-label="Giờ HCMC hiện tại">
          Giờ HCMC {now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
        </time>
      </div>
      <div className="dashboard-actions">
        <button
          type="button"
          className="theme-toggle"
          onClick={() => setMapTheme(mapTheme === 'dark' ? 'light' : 'dark')}
          aria-label={`Switch to ${mapTheme === 'dark' ? 'light' : 'dark'} map`}
        >
          {mapTheme === 'dark' ? 'Light' : 'Dark'}
        </button>
      </div>
    </header>
  )
}

export default Dashboard
