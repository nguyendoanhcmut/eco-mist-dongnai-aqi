import { useEffect, useMemo, useState } from 'react'
import './Dashboard.css'

function getAqiIcon(status) {
  if (status === 'unhealthy') return '🔴'
  if (status === 'moderate') return '🟡'
  return '🟢'
}

function StationDropdown({ type, label, stations, openDropdown, selectedStationId, onToggle, onSelectStation }) {
  const isOpen = openDropdown === type

  return (
    <div className="station-dropdown">
      <button
        type="button"
        className={`station-dropdown-button ${type} ${isOpen ? 'open' : ''}`}
        onClick={() => onToggle(isOpen ? null : type)}
        aria-expanded={isOpen}
      >
        <span>{label}</span>
        <strong>{stations.length}</strong>
        <span className="dropdown-caret">▾</span>
      </button>

      {isOpen && (
        <div className="station-dropdown-menu" role="menu">
          {stations.map((station) => (
            <button
              key={station.id}
              type="button"
              className={`station-dropdown-item ${selectedStationId === station.id ? 'selected' : ''}`}
              onClick={() => {
                onToggle(null)
                onSelectStation(station.id)
              }}
              role="menuitem"
            >
              <span className="station-aqi-dot" aria-hidden="true">{getAqiIcon(station.status)}</span>
              <span className="station-dropdown-name">{station.name}</span>
              <span className="station-dropdown-aqi">AQI {station.aqi}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Dashboard({ stations, selectedStationId, onSelectStation, mapTheme, setMapTheme }) {
  const [now, setNow] = useState(() => new Date())
  const [openDropdown, setOpenDropdown] = useState(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const stats = useMemo(() => ({
    unhealthy: stations.filter((station) => station.status === 'unhealthy').length,
    moderate: stations.filter((station) => station.status === 'moderate').length,
    good: stations.filter((station) => station.status === 'good').length,
    active: stations.filter((station) => station.spray).length,
  }), [stations])

  const stationGroups = useMemo(() => ({
    live: stations.filter((station) => station.live),
    simulated: stations.filter((station) => !station.live),
  }), [stations])

  return (
    <header className="dashboard">
      <div className="brand-block">
        <span className="brand-mark">🏭</span>
        <div>
          <h1>Eco Mist-Modular — Đồng Nai</h1>
          <p>Smart misting response based on air-quality risk</p>
        </div>
      </div>
      <div className="dashboard-stats" aria-label="Thống kê trạm AQI">
        <StationDropdown
          type="live"
          label="🔴 LIVE Stations"
          stations={stationGroups.live}
          openDropdown={openDropdown}
          selectedStationId={selectedStationId}
          onToggle={setOpenDropdown}
          onSelectStation={onSelectStation}
        />
        <StationDropdown
          type="simulated"
          label="📊 SIMULATED Stations"
          stations={stationGroups.simulated}
          openDropdown={openDropdown}
          selectedStationId={selectedStationId}
          onToggle={setOpenDropdown}
          onSelectStation={onSelectStation}
        />
        <span className="stat red">🔴 {stats.unhealthy}</span>
        <span className="stat yellow">🟡 {stats.moderate}</span>
        <span className="stat green">🟢 {stats.good}</span>
        <span className="stat mist">💧 Active: {stats.active}</span>
        <button
          type="button"
          className={`map-theme-toggle ${mapTheme}`}
          onClick={() => setMapTheme(mapTheme === 'dark' ? 'light' : 'dark')}
          aria-label={`Switch to ${mapTheme === 'dark' ? 'light' : 'dark'} map`}
        >
          {mapTheme === 'dark' ? '☀️ Light Map' : '🌙 Dark Map'}
        </button>
      </div>
      <time className="clock">{now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
    </header>
  )
}

export default Dashboard
