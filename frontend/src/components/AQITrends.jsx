import { useEffect, useMemo, useState } from 'react'
import { getStationTrend } from '../data/api'
import { getAqiCategory } from '../constants'

function TrendChart({ rows }) {
  const width = 900
  const height = 300
  const padding = { top: 24, right: 24, bottom: 42, left: 48 }
  const values = rows.map((row) => Number(row.value))
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const x = (index) => padding.left + index * (width - padding.left - padding.right) / Math.max(1, rows.length - 1)
  const y = (value) => height - padding.bottom - (value - min) * (height - padding.top - padding.bottom) / span
  const points = rows.map((row, index) => `${x(index)},${y(Number(row.value))}`).join(' ')
  const current = rows[rows.length - 1]

  return (
    <div className="trend-chart-wrap">
      <div className="chart-legend"><i /><span>Daily AQI</span><small>{rows.length} API records</small></div>
      <svg className="trend-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="AQI trend chart based on API records">
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const value = min + span * fraction
          const lineY = y(value)
          return (
            <g key={fraction}>
              <line x1={padding.left} y1={lineY} x2={width - padding.right} y2={lineY} className="chart-gridline" />
              <text x={padding.left - 10} y={lineY + 4} textAnchor="end" className="chart-axis-label">{Math.round(value)}</text>
            </g>
          )
        })}
        <polyline points={points} className="trend-line" />
        {rows.map((row, index) => (
          <circle key={`${row.obs_date}-${index}`} cx={x(index)} cy={y(Number(row.value))} r={rows.length > 40 ? 2.5 : 4} className="trend-point">
            <title>{String(row.obs_date).slice(0, 10)} · AQI {Number(row.value).toFixed(0)}</title>
          </circle>
        ))}
        <text x={padding.left} y={height - 13} className="chart-axis-label">{String(rows[0].obs_date).slice(0, 10)}</text>
        <text x={width - padding.right} y={height - 13} textAnchor="end" className="chart-axis-label">{String(current.obs_date).slice(0, 10)}</text>
      </svg>
    </div>
  )
}

/** @param {{ stations?: import('../data/api').Station[] }} props */
export default function AQITrends({ stations = [] }) {
  const [stationId, setStationId] = useState('')
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!stationId && stations.length) {
      const preferredStation = stations.find((station) => /anand vihar/i.test(station.station_name))
        || stations.find((station) => /delhi/i.test(`${station.city || ''} ${station.state || ''}`))
        || stations[0]
      setStationId(String(preferredStation.station_id))
    }
  }, [stationId, stations])

  useEffect(() => {
    if (!stationId) return undefined
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setRows([])
    getStationTrend(stationId, 'AQI', { signal: controller.signal })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('The trend API returned an unexpected response.')
        const validRows = data.filter((row) => row.value !== null && row.value !== undefined && Number.isFinite(Number(row.value)))
        validRows.sort((a, b) => String(a.obs_date).localeCompare(String(b.obs_date)))
        setRows(validRows)
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message || 'AQI trend could not be loaded.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [stationId])

  const stats = useMemo(() => {
    if (!rows.length) return null
    const values = rows.map((row) => Number(row.value))
    const latest = rows[rows.length - 1]
    const max = Math.max(...values)
    const average = values.reduce((sum, value) => sum + value, 0) / values.length
    return { latest, max, average }
  }, [rows])

  const station = stations.find((item) => String(item.station_id) === stationId)

  return (
    <section className="trends-module">
      <div className="content-card trends-controls">
        <label className="form-field">
          <span>MONITORING STATION</span>
          <select value={stationId} onChange={(event) => setStationId(event.target.value)} disabled={!stations.length}>
            {!stations.length && <option value="">Station list unavailable</option>}
            {stations.map((item) => (
              <option key={item.station_id} value={item.station_id}>
                {item.station_name} ({item.station_id})
              </option>
            ))}
          </select>
        </label>
        <div className="trend-station-description">
          <span className="section-kicker">TREND SOURCE</span>
          <strong>/trend · target=AQI</strong>
          <small>{station?.city || station?.state || 'Station metadata from /stations'}</small>
        </div>
      </div>

      {error && <div className="inline-alert" role="alert"><strong>Trend unavailable</strong><span>{error}</span></div>}
      {loading && <div className="content-card loading-card" role="status"><i className="mini-spinner" /> Loading station trend…</div>}
      {!loading && !error && !stationId && (
        <div className="content-card empty-panel"><span>⌖</span><strong>No stations available</strong><p>The station API did not return selectable records.</p></div>
      )}
      {!loading && !error && stationId && rows.length === 0 && (
        <div className="content-card empty-panel"><span>⌁</span><strong>No AQI trend records</strong><p>The trend API returned no non-null AQI values for this station.</p></div>
      )}

      {stats && !loading && (
        <>
          <div className="metric-grid trend-metrics">
            <article className="metric-card">
              <div className="metric-icon mint">◷</div>
              <span className="metric-label">LATEST API VALUE</span>
              <strong className="metric-value">{Number(stats.latest.value).toFixed(0)}</strong>
              <span className="metric-foot">{String(stats.latest.obs_date).slice(0, 10)}</span>
              <span className="metric-trend">{stats.latest.source || 'Source not returned'}</span>
            </article>
            <article className="metric-card">
              <div className="metric-icon amber">↗</div>
              <span className="metric-label">HIGHEST IN RETURNED SERIES</span>
              <strong className="metric-value">{stats.max.toFixed(0)}</strong>
              <span className="metric-foot">Computed from returned trend records</span>
              <span className="metric-trend">{getAqiCategory(stats.max).name}</span>
            </article>
            <article className="metric-card">
              <div className="metric-icon blue">∿</div>
              <span className="metric-label">SERIES AVERAGE</span>
              <strong className="metric-value">{stats.average.toFixed(1)}</strong>
              <span className="metric-foot">Computed from returned trend records</span>
              <span className="metric-trend">{rows.length} records</span>
            </article>
          </div>
          <div className="content-card trend-panel">
            <div className="section-heading">
              <div><span className="section-kicker">DAILY TIME SERIES</span><h3>{station?.station_name || `Station ${stationId}`}</h3></div>
              <span className="source-label">FastAPI · /trend</span>
            </div>
            <TrendChart rows={rows} />
          </div>
          <div className="content-card">
            <div className="section-heading">
              <div><span className="section-kicker">RECORD DETAIL</span><h3>Source and confidence by date</h3></div>
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Date</th><th>AQI</th><th>Category</th><th>Source</th><th>Confidence</th></tr></thead>
                <tbody>
                  {[...rows].reverse().map((row, index) => {
                    const category = getAqiCategory(Number(row.value))
                    return (
                      <tr key={`${row.obs_date}-${index}`}>
                        <td>{String(row.obs_date).slice(0, 10)}</td>
                        <td className="table-value">{Number(row.value).toFixed(0)}</td>
                        <td><span className="category-table-label" style={{ color: category.color }}>{category.name}</span></td>
                        <td>{row.source || 'Not provided'}</td>
                        <td>{row.confidence || 'Not provided'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
