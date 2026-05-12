import './Popup.css'

const statusCopy = {
  unhealthy: { icon: '●', label: 'Xấu' },
  moderate: { icon: '●', label: 'Trung bình' },
  good: { icon: '●', label: 'Ổn áp' },
}

function formatValue(value, suffix = '') {
  if (value === null || value === undefined || value === '') return 'Đang đo'
  return `${value}${suffix}`
}

function Popup({ station, position, onClose }) {
  const copy = statusCopy[station.status]
  const isLive = station.live && station.realtimeLoaded
  const metricCards = [
    { label: 'AQI', value: station.aqi, hint: copy.label },
    { label: 'PM2.5', value: formatValue(station.pm25, ' µg/m³'), hint: 'Bụi mịn' },
    { label: 'Nhiệt độ', value: formatValue(station.temp, '°C'), hint: 'Ngoài trời' },
    { label: 'Gió', value: formatValue(station.wind, ' km/h'), hint: 'Tốc độ' },
  ]

  return (
    <article
      className={`custom-popup ${station.status}`}
      style={{ left: position.x, top: position.y }}
      role="dialog"
      aria-label={`Thông tin ${station.name}`}
    >
      <button className="popup-close" type="button" onClick={onClose} aria-label="Đóng popup">×</button>
      <div className="popup-title">
        <span>⌖ {station.name}</span>
        <span className={`data-badge ${isLive ? 'live' : 'simulated'}`}>
          {isLive && <span className="live-dot" aria-hidden="true" />}
          {isLive ? 'Realtime' : 'Mô phỏng'}
        </span>
      </div>
      <div className="popup-rule" />
      <div className="popup-grid" aria-label="Chỉ số môi trường">
        {metricCards.map((metric) => (
          <div className="metric-card" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <em>{metric.hint}</em>
          </div>
        ))}
      </div>
      <p className="popup-reason">Lý do nè: {station.reason}</p>
    </article>
  )
}

export default Popup
