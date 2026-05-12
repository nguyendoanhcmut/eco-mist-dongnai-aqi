import './Popup.css'

function formatMeta(place) {
  return [place.district, place.type].filter(Boolean).join(' · ')
}

function PlacePopup({ place, position, onClose, onRoute }) {
  if (!place || !position) return null

  const tags = Array.isArray(place.tags) ? place.tags.filter(Boolean).slice(0, 4) : []

  return (
    <article
      className="custom-popup place-popup"
      style={{ left: position.x, top: position.y }}
      role="dialog"
      aria-label={`Địa điểm ${place.name}`}
    >
      <button className="popup-close" type="button" onClick={onClose} aria-label="Đóng popup">×</button>
      <div className="popup-title">
        <span>⌖ {place.name}</span>
      </div>
      <div className="place-popup-meta">{formatMeta(place)}</div>
      {tags.length > 0 && (
        <div className="place-popup-tags" aria-label="Nhãn địa điểm">
          {tags.map((tag) => <span key={tag}>{tag}</span>)}
        </div>
      )}
      <div className="popup-rule" />
      <p className="place-popup-description">{place.description_vi || 'Địa điểm Map Mát đã chọn.'}</p>
      <button className="place-route-button" type="button" onClick={() => onRoute?.(place)}>
        Đi tới
      </button>
    </article>
  )
}

export default PlacePopup
