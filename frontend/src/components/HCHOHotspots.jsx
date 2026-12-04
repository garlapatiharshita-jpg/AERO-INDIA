import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
  Tooltip,
  ZoomControl,
  useMap,
} from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { getHCHOHotspots, isNoDataError } from '../data/api'

const FIRST_HCHO_DATE = '2025-01-01'
const LATEST_HCHO_DATE = '2026-12-01'
const RANK_BANDS = [
  { key: 'top-ten', label: 'Top 10%', color: '#7b1f1f' },
  { key: 'top-quarter', label: '10–25%', color: '#e03131' },
  { key: 'top-half', label: '25–50%', color: '#f08c00' },
  { key: 'lower-half', label: 'Lower 50%', color: '#ffd43b' },
]

function formatColumn(value) {
  if (value === null || value === undefined || String(value).trim() === '' || !Number.isFinite(Number(value))) return '—'
  return Number(value).toExponential(2)
}

function formatCoordinate(value) {
  if (value === null || value === undefined || String(value).trim() === '' || !Number.isFinite(Number(value))) return '—'
  return Number(value).toFixed(5)
}

function isValidCoordinate(value) {
  return value !== null && value !== undefined && String(value).trim() !== '' && Number.isFinite(Number(value))
}

function shiftDate(value, days) {
  const date = new Date(`${value}T12:00:00`)
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function rankFor(row, index) {
  const rank = Number(row.rank)
  return Number.isInteger(rank) && rank > 0 ? rank : index + 1
}

function rankBand(rank, total) {
  if (rank <= total * 0.1) return RANK_BANDS[0]
  if (rank <= total * 0.25) return RANK_BANDS[1]
  if (rank <= total * 0.5) return RANK_BANDS[2]
  return RANK_BANDS[3]
}

function MapFocus({ point }) {
  const map = useMap()
  const latitude = point?.latitude
  const longitude = point?.longitude

  useEffect(() => {
    if (isValidCoordinate(latitude) && isValidCoordinate(longitude)) {
      map.flyTo([Number(latitude), Number(longitude)], Math.max(map.getZoom(), 8), { duration: 0.55 })
    }
  }, [map, latitude, longitude])

  return null
}

/** @param {{ stations?: import('../data/api').Station[] }} props */
export default function HCHOHotspots({ stations = [] }) {
  const [date, setDate] = useState(LATEST_HCHO_DATE)
  const [highlightTop, setHighlightTop] = useState(10)
  const [rows, setRows] = useState([])
  const [selectedRow, setSelectedRow] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [emptyReason, setEmptyReason] = useState('')
  const requestController = useRef(null)
  const requestId = useRef(0)
  const selectedDetailsRef = useRef(null)

  const loadDate = useCallback(async (requestedDate, { findPrevious = false } = {}) => {
    requestController.current?.abort()
    const controller = new AbortController()
    requestController.current = controller
    const currentRequestId = ++requestId.current
    setDate(requestedDate)
    setRows([])
    setSelectedRow(null)
    setError('')
    setEmptyReason('')
    setLoading(true)

    let queryDate = requestedDate
    try {
      while (queryDate >= FIRST_HCHO_DATE) {
        try {
          const data = await getHCHOHotspots(queryDate, 0, { signal: controller.signal })
          if (controller.signal.aborted || currentRequestId !== requestId.current) return
          if (!Array.isArray(data)) throw new Error('The hotspots API returned an unexpected response.')
          if (!data.length && findPrevious) {
            queryDate = shiftDate(queryDate, -1)
            continue
          }
          setDate(queryDate)
          setRows(data)
          if (!data.length) {
            setEmptyReason(`No satellite HCHO data was returned for ${queryDate}.`)
          }
          return
        } catch (requestError) {
          if (controller.signal.aborted || currentRequestId !== requestId.current) return
          if (findPrevious && isNoDataError(requestError)) {
            queryDate = shiftDate(queryDate, -1)
            continue
          }
          if (isNoDataError(requestError)) {
            setEmptyReason(`No satellite HCHO data for ${queryDate}. This can happen on cloudy days or before satellite data is published.`)
            return
          }
          throw requestError
        }
      }
      setEmptyReason(`No satellite HCHO data was found between ${FIRST_HCHO_DATE} and ${requestedDate}.`)
    } catch (requestError) {
      if (!controller.signal.aborted && currentRequestId === requestId.current) {
        setError(requestError.message || 'HCHO hotspot records could not be loaded.')
      }
    } finally {
      if (!controller.signal.aborted && currentRequestId === requestId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadDate(LATEST_HCHO_DATE, { findPrevious: true })
    })
    return () => {
      active = false
      requestController.current?.abort()
    }
  }, [loadDate])

  const rankedRows = useMemo(() => [...rows].sort((a, b) => Number(a.rank) - Number(b.rank)), [rows])
  const points = useMemo(() => rankedRows.filter((row) =>
    isValidCoordinate(row.latitude) && isValidCoordinate(row.longitude),
  ), [rankedRows])
  const visibleRows = rankedRows.slice(0, highlightTop)
  const selectedStation = selectedRow
    ? stations.find((station) => String(station.station_id) === String(selectedRow.station_id))
    : null
  const locationLabel = [selectedStation?.city, selectedStation?.state].filter(Boolean).join(', ')
  const bandCounts = points.reduce((counts, row, index) => {
    const band = rankBand(rankFor(row, index), rankedRows.length)
    counts[band.key] += 1
    return counts
  }, { 'top-ten': 0, 'top-quarter': 0, 'top-half': 0, 'lower-half': 0 })
  const topStationIds = new Set(visibleRows.map((row) => String(row.station_id)))

  useEffect(() => {
    if (!selectedRow) return
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    selectedDetailsRef.current?.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  }, [selectedRow])

  function navigateDate(days) {
    const nextDate = shiftDate(date, days)
    if (nextDate < FIRST_HCHO_DATE || nextDate > LATEST_HCHO_DATE) return
    loadDate(nextDate)
  }

  return (
    <section className="hotspots-module">
      <div className="content-card hotspot-controls">
        <label className="form-field">
          <span>SATELLITE OBSERVATION DATE</span>
          <input
            type="date"
            min={FIRST_HCHO_DATE}
            max={LATEST_HCHO_DATE}
            value={date}
            onChange={(event) => {
              if (event.target.value) loadDate(event.target.value)
            }}
          />
        </label>
        <button
          type="button"
          className="hotspot-action-button"
          onClick={() => loadDate(LATEST_HCHO_DATE, { findPrevious: true })}
          disabled={loading}
        >
          Latest
        </button>
        <div className="hotspot-date-navigation">
          <button
            type="button"
            className="hotspot-action-button"
            onClick={() => navigateDate(-1)}
            disabled={loading || date <= FIRST_HCHO_DATE}
          >
            Previous day
          </button>
        </div>
        <label className="form-field top-limit-field">
          <span>HIGHLIGHT TOP</span>
          <select value={highlightTop} onChange={(event) => setHighlightTop(Number(event.target.value))}>
            {[10, 20, 50].map((amount) => <option value={amount} key={amount}>{amount} stations</option>)}
          </select>
        </label>
        <div className="hotspot-range-note">
          <span className="range-symbol">✳</span>
          <span>
            <small>SELECTED DATE</small>
            <strong>{date}</strong>
          </span>
          <span className="hotspot-date-status" aria-live="polite">
            {loading ? 'Updating map…' : `${points.length} stations mapped`}
          </span>
        </div>
      </div>

      {error && <div className="inline-alert" role="alert"><strong>Hotspot data unavailable</strong><span>{error}</span></div>}

      <div className="hotspot-layout">
        <div className="content-card hotspot-map-card">
          <div className="section-heading">
            <div><span className="section-kicker">GEOGRAPHIC DISTRIBUTION</span><h3>Reported HCHO hotspots</h3></div>
            <span className="source-label">Sentinel-5P / TROPOMI</span>
          </div>
          <div className="hotspot-map-frame">
            <MapContainer
              center={[23.5, 80]}
              zoom={5}
              minZoom={4}
              maxZoom={11}
              scrollWheelZoom
              zoomControl={false}
              className="hotspot-map"
            >
              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <ZoomControl position="topright" />
              <MapFocus point={selectedRow} />
              {points.map((row, index) => {
                const rank = rankFor(row, index)
                const band = rankBand(rank, rankedRows.length)
                const isHighlighted = rank <= highlightTop || topStationIds.has(String(row.station_id))
                return (
                  <CircleMarker
                    key={`${row.station_id}-${index}`}
                    center={[Number(row.latitude), Number(row.longitude)]}
                    radius={isHighlighted ? 10 : 6}
                    pathOptions={{
                      color: isHighlighted ? '#111827' : '#ffffff',
                      fillColor: band.color,
                      fillOpacity: 0.9,
                      weight: isHighlighted ? 2 : 1,
                    }}
                    eventHandlers={{ click: () => setSelectedRow(row) }}
                  >
                    {isHighlighted && (
                      <Tooltip permanent direction="top" offset={[0, -7]} className="hotspot-rank-label">
                        #{rank}
                      </Tooltip>
                    )}
                    <Popup>
                      <div className="station-popup">
                        <strong>{row.station_name || `Station ${row.station_id}`}</strong>
                        <span>Rank #{rank} of {rankedRows.length} · {date}</span>
                        <span>HCHO: {formatColumn(row.hcho)} mol/m²</span>
                        <span>Satellite NO₂: {formatColumn(row.no2)} mol/m²</span>
                      </div>
                    </Popup>
                  </CircleMarker>
                )
              })}
            </MapContainer>
            <div className="hotspot-map-info" aria-live="polite">
              <strong>HCHO · {date}</strong>
              <span>{points.length} stations mapped</span>
            </div>
            <div className="hotspot-map-legend" aria-label="Hotspot rank legend">
              <strong>Station rank</strong>
              {RANK_BANDS.map((band) => (
                <div className="hotspot-legend-row" key={band.key}>
                  <i style={{ backgroundColor: band.color }} />
                  <span>{band.label}</span>
                  <b>{bandCounts[band.key]}</b>
                </div>
              ))}
            </div>
            {!loading && !error && !points.length && (
              <div className="hotspot-map-empty" role="status">
                <strong>No satellite HCHO data for {date}</strong>
                <p>{emptyReason || 'The API returned no station coordinates for this date.'}</p>
              </div>
            )}
            {loading && <div className="hotspot-map-loading" role="status"><i className="mini-spinner" /> Loading satellite observations…</div>}
          </div>
          <p className="map-attribution-note">Colours show each station&apos;s rank on the selected day. Fewer stations on cloudy days (monsoon).</p>
        </div>

        <div className="content-card hotspot-table-card">
          <div className="section-heading">
            <div><span className="section-kicker">RANKED RESULTS</span><h3>Hotspot leaderboard</h3></div>
            {rows.length > 0 && <span className="response-count">{rows.length} returned</span>}
          </div>
          {loading && <div className="loading-card" role="status"><i className="mini-spinner" /> Loading hotspot records…</div>}
          {!loading && !error && !rows.length && (
            <div className="empty-panel" role="status">
              <span>◷</span>
              <strong>{emptyReason || `No HCHO records for ${date}`}</strong>
              <p>Choose another satellite observation date or select Latest.</p>
            </div>
          )}
          {visibleRows.length > 0 && (
            <div className="table-scroll">
              <table className="data-table hotspot-table">
                <thead>
                  <tr><th>Rank</th><th>Station</th><th>HCHO · mol/m²</th><th>NO₂</th><th>Lat</th><th>Lon</th></tr>
                </thead>
                <tbody>
                  {visibleRows.map((row, index) => (
                    <tr
                      key={`${row.station_id}-${index}`}
                      className={Number(row.rank) === 1 ? 'hotspot-rank-first' : Number(row.rank) === 2 ? 'hotspot-rank-second' : Number(row.rank) === 3 ? 'hotspot-rank-third' : ''}
                    >
                      <td><span className="rank-badge">{row.rank ?? '—'}</span></td>
                      <td>
                        <button
                          type="button"
                          className="hotspot-station-button"
                          onClick={() => setSelectedRow(row)}
                          aria-label={`Show map details for ${row.station_name || `station ${row.station_id}`}`}
                        >
                          {row.station_name || `Station ${row.station_id}`}
                        </button>
                      </td>
                      <td className="table-value">{formatColumn(row.hcho)}</td>
                      <td>{formatColumn(row.no2)}</td>
                      <td>{formatCoordinate(row.latitude)}</td>
                      <td>{formatCoordinate(row.longitude)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {selectedRow && (
        <section
          ref={selectedDetailsRef}
          className="map-selected-card content-card"
          aria-label="Selected HCHO hotspot details"
          tabIndex={-1}
        >
          <div className="section-heading">
            <div>
              <span className="section-kicker">SELECTED HOTSPOT · {date}</span>
              <h3>{selectedRow.station_name || `Station ${selectedRow.station_id}`}</h3>
              <p className="map-location-subtitle">
                {locationLabel || 'Administrative location not returned by /stations'}
                {' · '}
                {formatCoordinate(selectedRow.latitude)}, {formatCoordinate(selectedRow.longitude)}
                {selectedRow.station_id != null && ` · Station ID ${selectedRow.station_id}`}
              </p>
            </div>
            <button type="button" className="map-clear-selection" onClick={() => setSelectedRow(null)}>Clear selection</button>
          </div>
          <div className="map-hotspot-facts">
            <div><span>RANK</span><strong>{selectedRow.rank ?? 'Not returned by API'}</strong></div>
            <div><span>HCHO COLUMN</span><strong>{formatColumn(selectedRow.hcho)} mol/m²</strong></div>
            <div><span>NO₂ COLUMN</span><strong>{formatColumn(selectedRow.no2)} mol/m²</strong></div>
            <div><span>OBSERVATION DATE</span><strong>{date}</strong></div>
          </div>
          <p className="map-detail-note">These are satellite column densities returned by /hotspots, not surface concentrations. The endpoint does not return confidence or typical error.</p>
        </section>
      )}
      <p className="data-footnote">Hotspot values are tropospheric column densities as returned by the API, not surface concentrations.</p>
    </section>
  )
}
