import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
} from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { getDates, getDailyPredictions, getHCHOHotspots, getStationPrediction, isNoDataError } from '../data/api'
import { AQI_CATEGORIES, getAqiCategory, POLLUTANT_UNITS } from '../constants'

const DEFAULT_HCHO_DATE = '2026-11-25'
const FIRST_HCHO_DATE = '2026-11-19'
const LAST_HCHO_DATE = '2026-11-29'
const VALUE_COLORS = ['#367ab5', '#3c9b9a', '#79aa68', '#c4a341', '#cf694b']

function isValidCoordinates(row) {
  return row
    && row.latitude !== null && row.latitude !== undefined && String(row.latitude).trim() !== ''
    && row.longitude !== null && row.longitude !== undefined && String(row.longitude).trim() !== ''
    && Number.isFinite(Number(row.latitude))
    && Number.isFinite(Number(row.longitude))
}

function isValidStationPoint(row) {
  return isValidCoordinates(row)
    && row.value !== null
    && row.value !== undefined
    && String(row.value).trim() !== ''
    && Number.isFinite(Number(row.value))
}

function markerRadius(confidence) {
  const level = String(confidence || '').toLowerCase()
  if (level.includes('high')) return 7
  if (level.includes('low')) return 5
  return 6
}

function formatValue(value, target) {
  if (value === null || value === undefined || String(value).trim() === '' || !Number.isFinite(Number(value))) return '—'
  return Number(value).toLocaleString('en-IN', {
    maximumFractionDigits: target === 'AQI' ? 0 : 2,
  })
}

function formatColumn(value) {
  if (value === null || value === undefined || String(value).trim() === '' || !Number.isFinite(Number(value))) return '—'
  return Number(value).toExponential(3)
}

function valueColor(value, target, min, max) {
  if (target === 'AQI') return getAqiCategory(Number(value)).color
  const ratio = max > min ? (Number(value) - min) / (max - min) : 0.5
  const index = Math.max(0, Math.min(VALUE_COLORS.length - 1, Math.round(ratio * (VALUE_COLORS.length - 1))))
  return VALUE_COLORS[index]
}

function MapFocus({ point }) {
  const map = useMap()
  const latitude = point?.latitude
  const longitude = point?.longitude

  useEffect(() => {
    if (Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))) {
      map.flyTo([Number(latitude), Number(longitude)], Math.max(map.getZoom(), 8), { duration: 0.55 })
    }
  }, [map, latitude, longitude])

  return null
}

/** @param {{ compact?: boolean, stations?: import('../data/api').Station[], onDataLoaded?: (rows: Array<import('../data/api').Prediction | import('../data/api').Hotspot>, date: string, target: string) => void }} props */
export default function IndiaMap({ compact = false, stations = [], onDataLoaded }) {
  const [range, setRange] = useState(null)
  const [mapMode, setMapMode] = useState('stations')
  const [target, setTarget] = useState('AQI')
  const [date, setDate] = useState('')
  const [rows, setRows] = useState([])
  const [selectedPoint, setSelectedPoint] = useState(null)
  const [detailRows, setDetailRows] = useState([])
  const [loadingDates, setLoadingDates] = useState(true)
  const [loading, setLoading] = useState(false)
  const [loadingDetails, setLoadingDetails] = useState(false)
  const [rangeError, setRangeError] = useState('')
  const [error, setError] = useState('')
  const [emptyReason, setEmptyReason] = useState('')
  const [detailsError, setDetailsError] = useState('')
  const [detailsEmptyReason, setDetailsEmptyReason] = useState('')
  const selectedDetailsRef = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    getDates({ signal: controller.signal })
      .then((response) => {
        const first = String(response?.first_date || '').slice(0, 10)
        const last = String(response?.last_date || '').slice(0, 10)
        if (!first || !last) throw new Error('The dates API did not return a valid date range.')
        setRange({ first, last })
        setDate(last)
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setRangeError(requestError.message || 'Available dates could not be loaded.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDates(false)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const dateIsValid = mapMode === 'hotspots'
      ? date >= FIRST_HCHO_DATE && date <= LAST_HCHO_DATE
      : range && date >= range.first && date <= range.last
    if (!dateIsValid) return undefined

    const controller = new AbortController()
    const dataTarget = mapMode === 'hotspots' ? 'HCHO' : target
    setLoading(true)
    setError('')
    setEmptyReason('')
    setRows([])
    onDataLoaded?.([], date, dataTarget)

    const request = mapMode === 'hotspots'
      ? getHCHOHotspots(date, 50, { signal: controller.signal })
      : getDailyPredictions(date, target, { signal: controller.signal })

    request
      .then((data) => {
        if (controller.signal.aborted) return
        if (!Array.isArray(data)) throw new Error('The map API returned an unexpected response.')
        setRows(data)
        onDataLoaded?.(data, date, dataTarget)
      })
      .catch((requestError) => {
        if (!controller.signal.aborted && requestError.name !== 'AbortError') {
          setRows([])
          onDataLoaded?.([], date, dataTarget)
          if (isNoDataError(requestError)) setEmptyReason(requestError.message)
          else setError(requestError.message || 'Map records could not be loaded.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [date, mapMode, onDataLoaded, range, target])

  useEffect(() => {
    if (!selectedPoint || mapMode === 'hotspots') {
      setDetailRows([])
      setDetailsError('')
      setDetailsEmptyReason('')
      setLoadingDetails(false)
      return undefined
    }

    const stationId = selectedPoint.station_id
    if (stationId === null || stationId === undefined) {
      setDetailsError('The selected map record does not include a station ID.')
      return undefined
    }

    const controller = new AbortController()
    setLoadingDetails(true)
    setDetailsError('')
    setDetailsEmptyReason('')
    setDetailRows([])
    getStationPrediction(stationId, date, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return
        if (!Array.isArray(data)) throw new Error('The station prediction API returned an unexpected response.')
        setDetailRows(data)
      })
      .catch((requestError) => {
        if (!controller.signal.aborted && requestError.name !== 'AbortError') {
          if (isNoDataError(requestError)) setDetailsEmptyReason(requestError.message)
          else setDetailsError(requestError.message || 'Station details could not be loaded.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetails(false)
      })
    return () => controller.abort()
  }, [date, mapMode, selectedPoint])

  useEffect(() => {
    if (!selectedPoint) return
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    selectedDetailsRef.current?.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  }, [selectedPoint])

  const points = useMemo(() => mapMode === 'hotspots'
    ? rows.filter(isValidCoordinates)
    : rows.filter(isValidStationPoint), [mapMode, rows])
  const selectedStation = selectedPoint
    ? stations.find((station) => String(station.station_id) === String(selectedPoint.station_id))
    : null
  const values = points
    .map((row) => mapMode === 'hotspots' ? row.hcho : row.value)
    .filter((value) => value !== null && value !== undefined && String(value).trim() !== '' && Number.isFinite(Number(value)))
    .map(Number)
  const minimum = values.length ? Math.min(...values) : null
  const maximum = values.length ? Math.max(...values) : null
  const dateMin = mapMode === 'hotspots' ? FIRST_HCHO_DATE : range?.first
  const dateMax = mapMode === 'hotspots' ? LAST_HCHO_DATE : range?.last
  const focusPoint = isValidCoordinates(selectedPoint) ? selectedPoint : null
  const locationLabel = [selectedStation?.city, selectedStation?.state].filter(Boolean).join(', ')
  const activeLayerLabel = mapMode === 'hotspots' ? 'HCHO hotspot' : target

  function changeMode(nextMode) {
    setMapMode(nextMode)
    setSelectedPoint(null)
    if (nextMode === 'hotspots' && (date < FIRST_HCHO_DATE || date > LAST_HCHO_DATE)) {
      setDate(DEFAULT_HCHO_DATE)
    } else if (nextMode === 'stations' && range) {
      setDate(range.last)
    }
  }

  function changeDate(nextDate) {
    if (!nextDate) return
    setSelectedPoint(null)
    setDate(nextDate)
  }

  function changeTarget(nextTarget) {
    setSelectedPoint(null)
    setTarget(nextTarget)
  }

  function selectPoint(row) {
    setSelectedPoint(row)
  }

  return (
    <section className={`map-module ${compact ? 'map-module-compact' : ''}`}>
      <div className="map-toolbar map-toolbar-expanded">
        <div className="map-controls">
          <label className="map-control">
            <span>MAP DATA</span>
            <select value={mapMode} onChange={(event) => changeMode(event.target.value)} aria-label="Map data layer">
              <option value="stations">Station measurements</option>
              <option value="hotspots">HCHO hotspots</option>
            </select>
          </label>
          {mapMode === 'stations' && (
            <label className="map-control">
              <span>POLLUTANT</span>
              <select value={target} onChange={(event) => changeTarget(event.target.value)} aria-label="Pollutant">
                {['AQI', 'PM2.5', 'PM10', 'NO2', 'SO2', 'CO', 'O3', 'NH3'].map((pollutant) => (
                  <option value={pollutant} key={pollutant}>{pollutant === 'NO2' ? 'NO₂' : pollutant === 'SO2' ? 'SO₂' : pollutant}</option>
                ))}
              </select>
            </label>
          )}
          <label className="map-control map-date-control">
            <span>OBSERVATION DATE</span>
            <input
              type="date"
              value={date}
              min={dateMin}
              max={dateMax}
              disabled={loadingDates || (mapMode === 'stations' && !range)}
              onChange={(event) => changeDate(event.target.value)}
            />
          </label>
        </div>
        <div className="map-request-status" aria-live="polite">
          {loadingDates && mapMode === 'stations'
            ? 'Loading dates…'
            : loading
              ? <><i className="mini-spinner" /> Loading {activeLayerLabel} for {date}…</>
              : `${points.length.toLocaleString('en-IN')} mapped · ${rows.length.toLocaleString('en-IN')} returned`}
        </div>
      </div>

      {(rangeError || error) && (
        <div className="inline-alert map-alert" role="alert">
          <strong>{rangeError ? 'Date range unavailable' : 'Map data unavailable'}</strong>
          <span>{rangeError || error}</span>
        </div>
      )}

      <div className="india-map-frame">
        <MapContainer
          center={[23.2, 79.2]}
          zoom={5}
          minZoom={4}
          maxZoom={12}
          scrollWheelZoom
          zoomControl={false}
          className="india-map-view"
        >
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ZoomControl position="topright" />
          <MapFocus point={focusPoint} />
          {mapMode === 'stations' && points.map((row, index) => {
            const value = Number(row.value)
            const category = target === 'AQI' ? getAqiCategory(value) : null
            const color = valueColor(value, target, minimum, maximum)
            return (
              <CircleMarker
                key={`${row.station_id ?? row.station_name}-${index}`}
                center={[Number(row.latitude), Number(row.longitude)]}
                radius={markerRadius(row.confidence)}
                pathOptions={{ color: '#ffffff', fillColor: color, fillOpacity: 0.92, weight: 1.5 }}
                eventHandlers={{ click: () => selectPoint(row) }}
              >
                <Popup>
                  <div className="station-popup">
                    <strong>{row.station_name || `Station ${row.station_id ?? ''}`}</strong>
                    <span className="popup-aqi" style={{ color }}>
                      {formatValue(value, target)} <small>{target} {category ? `· ${category.name}` : POLLUTANT_UNITS[target]}</small>
                    </span>
                    <span>Date: {date}</span>
                    <span>Coordinates: {Number(row.latitude).toFixed(5)}, {Number(row.longitude).toFixed(5)}</span>
                    <span>Source: {row.source || 'Not provided by API'}</span>
                    <span>Confidence: {row.confidence || 'Not provided by API'}</span>
                    <span>Typical error: {row.typical_rmse == null ? 'Not provided by API' : `±${row.typical_rmse}`}</span>
                    <span>Click marker to load all station measurements.</span>
                    {row.note && <p>{row.note}</p>}
                  </div>
                </Popup>
              </CircleMarker>
            )
          })}
          {mapMode === 'hotspots' && points.map((row, index) => (
            <CircleMarker
              key={`${row.station_id}-${index}`}
              center={[Number(row.latitude), Number(row.longitude)]}
              radius={Math.max(5, 10 - Math.min(5, Number(row.rank || index + 1) / 2))}
              pathOptions={{ color: '#ffffff', fillColor: '#c76f51', fillOpacity: 0.88, weight: 1.5 }}
              eventHandlers={{ click: () => selectPoint(row) }}
            >
              <Popup>
                <div className="station-popup">
                  <strong>{row.station_name || `Station ${row.station_id}`}</strong>
                  <span>HCHO hotspot · rank {row.rank ?? 'not returned'}</span>
                  <span>Date: {date}</span>
                  <span>Coordinates: {Number(row.latitude).toFixed(5)}, {Number(row.longitude).toFixed(5)}</span>
                  <span>HCHO: {formatColumn(row.hcho)} mol/m²</span>
                  <span>NO₂: {formatColumn(row.no2)} mol/m²</span>
                  <span>Click marker to view hotspot details.</span>
                </div>
              </Popup>
            </CircleMarker>
          ))}
        </MapContainer>
        {!loading && !error && !points.length && !rangeError && (
          <div className="map-empty">
            <span>⌖</span>
            <strong>{emptyReason || `No ${activeLayerLabel} records returned for ${date}`}</strong>
            <p>Choose another date or pollutant. No previous-date markers are being reused.</p>
          </div>
        )}
      </div>

      {selectedPoint && (
        <section
          ref={selectedDetailsRef}
          className="map-selected-card content-card"
          aria-label="Selected map location"
          tabIndex={-1}
        >
          <div className="section-heading">
            <div>
              <span className="section-kicker">SELECTED MAP LOCATION · {date}</span>
              <h3>{selectedPoint.station_name || `Station ${selectedPoint.station_id}`}</h3>
              <p className="map-location-subtitle">
                {locationLabel || 'Administrative location not returned by /stations'}
                {' · '}
                {Number(selectedPoint.latitude).toFixed(5)}, {Number(selectedPoint.longitude).toFixed(5)}
                {selectedPoint.station_id != null && ` · Station ID ${selectedPoint.station_id}`}
              </p>
            </div>
            <button type="button" className="map-clear-selection" onClick={() => setSelectedPoint(null)}>Clear selection</button>
          </div>

          {mapMode === 'hotspots' ? (
            <>
              <div className="map-hotspot-facts">
                <div><span>RANK</span><strong>{selectedPoint.rank ?? 'Not returned by API'}</strong></div>
                <div><span>HCHO COLUMN</span><strong>{formatColumn(selectedPoint.hcho)} mol/m²</strong></div>
                <div><span>NO₂ COLUMN</span><strong>{formatColumn(selectedPoint.no2)} mol/m²</strong></div>
                <div><span>OBSERVATION DATE</span><strong>{date}</strong></div>
              </div>
              <p className="map-detail-note">HCHO and NO₂ are satellite column densities from /hotspots, not surface concentrations. This endpoint does not return station confidence or typical error.</p>
            </>
          ) : (
            <>
              {loadingDetails && <div className="loading-card" role="status"><i className="mini-spinner" /> Loading all measurements for {date}…</div>}
              {detailsError && <div className="inline-alert" role="alert"><strong>Station details unavailable</strong><span>{detailsError}</span></div>}
              {detailsEmptyReason && <p className="map-detail-note">{detailsEmptyReason}</p>}
              {!loadingDetails && !detailsError && detailRows.length > 0 && (
                <div className="table-scroll">
                  <table className="data-table map-detail-table">
                    <thead><tr><th>Target</th><th>Value</th><th>Unit</th><th>Source</th><th>Confidence</th><th>Typical error</th><th>API note</th></tr></thead>
                    <tbody>
                      {detailRows.map((row, index) => {
                        const pollutant = String(row.target || 'Unknown')
                        const category = pollutant.toUpperCase() === 'AQI' && row.value != null
                          ? getAqiCategory(Number(row.value))
                          : null
                        return (
                          <tr key={`${pollutant}-${index}`}>
                            <td>{pollutant}</td>
                            <td style={category ? { color: category.color, fontWeight: 750 } : undefined}>
                              {row.value == null ? '—' : `${formatValue(row.value, pollutant)}${category ? ` · ${category.name}` : ''}`}
                            </td>
                            <td>{POLLUTANT_UNITS[pollutant] || (pollutant.toUpperCase() === 'AQI' ? 'Index' : '—')}</td>
                            <td>{row.source || 'Not provided by API'}</td>
                            <td>{row.confidence || 'Not provided by API'}</td>
                            <td>{row.typical_rmse == null ? 'Not provided by API' : `±${row.typical_rmse}`}</td>
                            <td className="note-cell">{row.note || 'No note returned'}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {!loadingDetails && !detailsError && detailRows.length === 0 && (
                <p className="map-detail-note">The API returned no additional station measurements for this location and date.</p>
              )}
            </>
          )}
        </section>
      )}

      {mapMode === 'stations' && target === 'AQI' ? (
        <div className="aqi-legend">
          <span className="legend-title">CPCB AQI SCALE · {date}</span>
          {AQI_CATEGORIES.map((category, index) => {
            const lower = index === 0 ? 0 : AQI_CATEGORIES[index - 1].max + 1
            return (
              <span className="aqi-legend-item" key={category.name}>
                <i style={{ backgroundColor: category.color }} />
                <span>{category.name}</span>
                <small>{lower}–{category.max}</small>
              </span>
            )
          })}
        </div>
      ) : (
        <div className="map-value-legend">
          <span className="legend-title">{activeLayerLabel.toUpperCase()} · {date}</span>
          <span className="map-gradient" aria-hidden="true" />
          <span>Lower {minimum == null ? '—' : mapMode === 'hotspots' ? formatColumn(minimum) : formatValue(minimum, target)} {mapMode === 'hotspots' ? 'mol/m²' : POLLUTANT_UNITS[target]}</span>
          <span>Higher {maximum == null ? '—' : mapMode === 'hotspots' ? formatColumn(maximum) : formatValue(maximum, target)} {mapMode === 'hotspots' ? 'mol/m²' : POLLUTANT_UNITS[target]}</span>
          <small>Scale is calculated from values returned for this date.</small>
        </div>
      )}

      <p className="map-attribution-note">
        {mapMode === 'hotspots'
          ? 'HCHO hotspot locations and values are returned by /hotspots. Satellite column densities are not surface AQI.'
          : `Daily ${target} station records from /predictions/day. Click a marker to retrieve all station measurements for ${date} from /prediction.`}
      </p>
    </section>
  )
}
