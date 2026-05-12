import { useEffect, useMemo, useState } from 'react'
import './Dashboard.css'

function getAqiBand(aqi) {
  if (aqi > 150) return 'red'
  if (aqi > 100) return 'orange'
  if (aqi > 50) return 'yellow'
  return 'green'
}

function Dashboard({ stations, mapTheme, setMapTheme }) {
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

  const aqiBand = getAqiBand(avgAqi)

  return (
    <header className="dashboard">
      <div className="brand-block">
        <h1>Map Mát</h1>
      </div>
      <div className="dashboard-right">
        <span className={`aqi-badge ${aqiBand}`}>AQI {avgAqi}</span>
        <button
          type="button"
          className="theme-toggle"
          onClick={() => setMapTheme(mapTheme === 'dark' ? 'light' : 'dark')}
          aria-label={`Switch to ${mapTheme === 'dark' ? 'light' : 'dark'} map`}
        >
          {mapTheme === 'dark' ? 'Light' : 'Dark'}
        </button>
        <time className="clock">
          {now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
        </time>
      </div>
    </header>
  )
}

export default Dashboard
