import { useEffect, useMemo, useState } from 'react'
import { getStationPrediction } from '../data/api'
import { getAqiCategory, POLLUTANT_UNITS } from '../constants'

const TARGET_ORDER = ['AQI', 'PM2.5', 'PM10', 'NO2', 'SO2', 'CO', 'O3', 'NH3']

function isValueAvailable(row) {
  return row?.value !== null && row?.value !== undefined
    && Number.isFinite(Number(row.value))
    && String(row.source || '').toLowerCase() !== 'unavailable'
}

function displayValue(value, target) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—'
  return target === 'AQI' ? Number(value).toFixed(0) : Number(value).toFixed(2)
}

/**
 * @param {{
 *   stations?: import('../data/api').Station[],
 *   dates?: import('../data/api').DateRange | null,
 *   stationsError?: string | null
 * }} props
 */
export default function DatabaseExplorer({ stations = [], dates = null, stationsError = null }) {
  const [stationId, setStationId] = useState('')
  const [date, setDate] = useState('')
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const firstDate = String(dates?.first_date || '').slice(0, 10)
  const lastDate = String(dates?.last_date || '').slice(0, 10)
  const selectedStation = stations.find((station) => String(station.station_id) === stationId)
  const aqiRow = rows.find((row) => String(row.target).toUpperCase() === 'AQI')
  const aqiValue = aqiRow && isValueAvailable(aqiRow) ? Number(aqiRow.value) : null
  const category = aqiValue === null ? null : getAqiCategory(aqiValue)

  useEffect(() => {
    if (!stationId && stations.length) {
      const preferredStation = stations.find((station) => /anand vihar/i.test(station.station_name))
        || stations.find((station) => /delhi/i.test(`${station.city || ''} ${station.state || ''}`))
        || stations[0]
      setStationId(String(preferredStation.station_id))
    }
  }, [stationId, stations])

  useEffect(() => {
    if (!firstDate || !lastDate) return
    setDate(lastDate)
  }, [firstDate, lastDate])

  useEffect(() => {
    if (!stationId || !date || !firstDate || !lastDate || date < firstDate || date > lastDate) return undefined
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setRows([])
    getStationPrediction(stationId, date, { signal: controller.signal })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('The prediction API returned an unexpected response.')
        setRows(data)
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setRows([])
          setError(requestError.message || 'Station predictions could not be loaded.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [date, firstDate, lastDate, stationId])

  const orderedRows = useMemo(() => [...rows].sort((a, b) => {
    const first = TARGET_ORDER.indexOf(String(a.target).toUpperCase())
    const second = TARGET_ORDER.indexOf(String(b.target).toUpperCase())
    return (first < 0 ? TARGET_ORDER.length : first) - (second < 0 ? TARGET_ORDER.length : second)
  }), [rows])

  return (
    <section className="explorer-module">
      {stationsError && <div className="inline-alert" role="alert"><strong>Station list unavailable</strong><span>{stationsError}</span></div>}
      <div className="content-card explorer-controls">
        <label className="form-field station-field">
          <span>MONITORING STATION</span>
          <select
            value={stationId}
            onChange={(event) => setStationId(event.target.value)}
            disabled={!stations.length}
          >
            {!stations.length && <option value="">Waiting for station data…</option>}
            {stations.map((station) => (
              <option key={station.station_id} value={station.station_id}>
                {station.station_name}{station.city ? ` · ${station.city}` : ''} ({station.station_id})
              </option>
            ))}
          </select>
        </label>
        <label className="form-field date-form-field">
          <span>OBSERVATION DATE</span>
          <input
            type="date"
            value={date}
            min={firstDate || undefined}
            max={lastDate || undefined}
            disabled={!firstDate || !lastDate}
            onChange={(event) => event.target.value && setDate(event.target.value)}
          />
        </label>
        <div className="date-range-note">
          <span className="range-symbol">◷</span>
          <span>
            <small>AVAILABLE RANGE</small>
            <strong>{firstDate && lastDate ? `${firstDate} — ${lastDate}` : 'Loading from /dates'}</strong>
          </span>
        </div>
      </div>

      {selectedStation && (
        <div className="station-profile content-card">
          <div className="station-profile-icon">⌖</div>
          <div className="station-profile-name">
            <span className="section-kicker">SELECTED MONITORING SITE</span>
            <h2>{selectedStation.station_name || `Station ${selectedStation.station_id}`}</h2>
            <p>{[selectedStation.city, selectedStation.state].filter(Boolean).join(', ') || 'Location details not returned by API'}</p>
          </div>
          <div className="station-profile-meta">
            <span>Station ID</span><strong>{selectedStation.station_id}</strong>
          </div>
          {Number.isFinite(Number(selectedStation.latitude)) && Number.isFinite(Number(selectedStation.longitude)) && (
            <div className="station-profile-meta">
              <span>Coordinates</span><strong>{Number(selectedStation.latitude).toFixed(3)}, {Number(selectedStation.longitude).toFixed(3)}</strong>
            </div>
          )}
        </div>
      )}

      <div className="content-card measurement-card">
        <div className="section-heading">
          <div>
            <span className="section-kicker">API RESPONSE</span>
            <h3>Daily measurements</h3>
          </div>
          {rows.length > 0 && !loading && <span className="response-count">{rows.length} records returned</span>}
        </div>

        {loading && (
          <div className="table-loading" role="status">
            <i className="mini-spinner" />
            <span>Loading station predictions…</span>
          </div>
        )}
        {error && <div className="inline-alert" role="alert"><strong>Could not load predictions</strong><span>{error}</span></div>}
        {!loading && !error && !stationId && !stationsError && (
          <div className="empty-panel"><span>⌖</span><strong>No station selected</strong><p>Load the station list, then choose a monitoring site.</p></div>
        )}
        {!loading && !error && stationId && rows.length === 0 && (
          <div className="empty-panel"><span>◷</span><strong>No prediction records returned</strong><p>The API returned no measurements for this station and date.</p></div>
        )}

        {orderedRows.length > 0 && (
          <div className="table-scroll">
            <table className="data-table measurement-table">
              <thead>
                <tr>
                  <th>Target</th>
                  <th>Value</th>
                  <th>Unit</th>
                  <th>Source</th>
                  <th>Confidence</th>
                  <th>Typical RMSE</th>
                  <th>API note</th>
                </tr>
              </thead>
              <tbody>
                {orderedRows.map((row, index) => {
                  const target = String(row.target || 'Unknown')
                  const available = isValueAvailable(row)
                  const targetCategory = target.toUpperCase() === 'AQI' && available
                    ? getAqiCategory(Number(row.value))
                    : null
                  return (
                    <tr key={`${target}-${row.station_id ?? stationId}-${index}`}>
                      <td><span className="target-pill">{target}</span></td>
                      <td className={targetCategory ? 'aqi-table-value' : 'table-value'} style={targetCategory ? { color: targetCategory.color } : undefined}>
                        {available ? displayValue(row.value, target.toUpperCase()) : '—'}
                        {targetCategory && <small>{targetCategory.name}</small>}
                      </td>
                      <td>{POLLUTANT_UNITS[target] || (target.toUpperCase() === 'AQI' ? 'Index' : '—')}</td>
                      <td><span className="source-label">{row.source || 'Not provided'}</span></td>
                      <td>{row.confidence || 'Not provided'}</td>
                      <td>{row.typical_rmse == null ? '—' : `±${row.typical_rmse}`}</td>
                      <td className="note-cell">{row.note || 'No note returned'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {aqiRow && (
        <aside className="integrity-note">
          <span>ⓘ</span>
          <p>
            {category && aqiValue !== null
              ? `AQI ${Math.round(aqiValue)} is classified as ${category.name}. `
              : 'No AQI value was returned for this selection. '}
            Values, trust fields and notes above are passed through from the FastAPI response.
          </p>
        </aside>
      )}
    </section>
  )
}
