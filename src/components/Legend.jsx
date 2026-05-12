function Legend() {
  return (
    <aside className="legend-card" aria-label="Chú giải AQI">
      <div className="legend-title">AQI Risk Layer</div>
      <div className="legend-item"><span className="dot red" />🔴 Unhealthy <small>AQI &gt; 150</small></div>
      <div className="legend-item"><span className="dot yellow" />🟡 Moderate <small>101-150</small></div>
      <div className="legend-item"><span className="dot green" />🟢 Good <small>≤ 100</small></div>
    </aside>
  )
}

export default Legend
