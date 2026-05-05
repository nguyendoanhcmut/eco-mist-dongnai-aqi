import './Popup.css'

const statusCopy = {
  unhealthy: { icon: '🔴', label: '⚠️ UNHEALTHY', spray: 'BẬT' },
  moderate: { icon: '🟡', label: '⚡ MODERATE', spray: 'CHỜ' },
  good: { icon: '🟢', label: '✓ GOOD', spray: 'TẮT' },
}

function Popup({ station, position, onClose }) {
  const copy = statusCopy[station.status]
  const isLive = station.live && station.realtimeLoaded

  return (
    <article
      className={`custom-popup ${station.status}`}
      style={{ left: position.x, top: position.y }}
      role="dialog"
      aria-label={`Thông tin ${station.name}`}
    >
      <button className="popup-close" type="button" onClick={onClose} aria-label="Đóng popup">×</button>
      <div className="popup-title">
        <span>📍 {station.name}</span>
        <span className={`data-badge ${isLive ? 'live' : 'simulated'}`}>
          {isLive && <span className="live-dot" aria-hidden="true" />}
          {isLive ? '🔴 LIVE' : '📊 Simulated'}
        </span>
      </div>
      <div className="popup-rule" />
      <div className="popup-grid">
        <span>AQI</span>
        <strong>{station.aqi} <em>{copy.label}</em></strong>
        <span>PM2.5</span>
        <strong>{station.pm25} µg/m³</strong>
        <span>Nhiệt độ</span>
        <strong>{station.temp}°C</strong>
        <span>Gió</span>
        <strong>{station.wind} km/h</strong>
      </div>
      <div className="popup-rule" />
      <div className="spray-row">
        <span>{copy.icon} Phun sương</span>
        <strong>{copy.spray}</strong>
      </div>
      <p className="popup-reason">Lý do: {station.reason}</p>
    </article>
  )
}

export default Popup
