import { useCallback, useEffect, useState } from 'react'
import { getDates, getStations } from './data/api'
import type { DateRange, Hotspot, Prediction, Station } from './data/api'
import { POLLUTANT_UNITS } from './constants'
import AQITrends from './components/AQITrends.jsx'
import DatabaseExplorer from './components/DatabaseExplorer.jsx'
import HCHOHotspots from './components/HCHOHotspots.jsx'
import IndiaMap from './components/IndiaMap.jsx'
import ModelAnalysis from './components/ModelAnalysis.jsx'
import Research from './components/Research.jsx'
import './App.css'

type PageId = 'overview' | 'map' | 'explorer' | 'trends' | 'hotspots' | 'model' | 'research'

const navigation: { id: PageId; label: string; icon: string; group: 'workspace' | 'project' }[] = [
  { id: 'overview', label: 'Overview', icon: '◫', group: 'workspace' },
  { id: 'map', label: 'Live AQI Map', icon: '⌖', group: 'workspace' },
  { id: 'explorer', label: 'Location Explorer', icon: '⌕', group: 'workspace' },
  { id: 'trends', label: 'AQI Trends', icon: '⌁', group: 'workspace' },
  { id: 'hotspots', label: 'HCHO Hotspots', icon: '◉', group: 'workspace' },
  { id: 'model', label: 'Model Analysis', icon: '◇', group: 'project' },
  { id: 'research', label: 'Research & Methodology', icon: '▤', group: 'project' },
]

const pageCopy: Record<PageId, { title: string; subtitle: string; eyebrow: string }> = {
  overview: {
    title: 'Air quality, seen clearly.',
    subtitle: 'A unified view of ground monitoring and Sentinel-5P satellite observations across India.',
    eyebrow: 'AIR QUALITY OBSERVATORY',
  },
  map: {
    title: 'Live AQI Map',
    subtitle: 'Switch between daily station pollutants and satellite HCHO hotspots; select a marker for date-specific location details.',
    eyebrow: 'SPATIAL VIEW',
  },
  explorer: {
    title: 'Location Explorer',
    subtitle: 'Inspect the eight API-returned measurements for a station and date.',
    eyebrow: 'STATION DETAIL',
  },
  trends: {
    title: 'AQI Trends',
    subtitle: 'Review the measured and estimated daily AQI history for a selected station.',
    eyebrow: 'HISTORICAL SERIES',
  },
  hotspots: {
    title: 'HCHO Hotspots',
    subtitle: 'Change the observation date, then select a ranked marker or station to inspect its location and returned satellite values.',
    eyebrow: 'SATELLITE OBSERVATIONS',
  },
  model: {
    title: 'Model Analysis',
    subtitle: 'Graph-aware XGBoost methodology, evaluation and known limitations.',
    eyebrow: 'PREDICTION SYSTEM',
  },
  research: {
    title: 'Research & Methodology',
    subtitle: 'Project scope, data sources and the process behind the observatory.',
    eyebrow: 'PROJECT NOTES',
  },
}

function Overview({
  stations,
  dates,
  stationsLoading,
  stationsError,
  datesError,
  onNavigate,
}: {
  stations: Station[]
  dates: DateRange | null
  stationsLoading: boolean
  stationsError: string | null
  datesError: string | null
  onNavigate: (page: PageId) => void
}) {
  const [overviewData, setOverviewData] = useState<{
    rows: Array<Prediction | Hotspot>
    date: string
    target: string
  }>({
    rows: [],
    date: '2026-11-10',
    target: 'AQI',
  })
  const onMapDataLoaded = useCallback((rows: Array<Prediction | Hotspot>, date: string, target: string) => {
    setOverviewData({ rows, date, target })
  }, [])
  const availableValues = overviewData.rows
    .map((row) => 'hcho' in row ? row.hcho : row.value)
    .filter((value) => value !== null && value !== undefined && String(value).trim() !== '' && Number.isFinite(Number(value)))
    .map(Number)
  const meanAqi = availableValues.length
    ? availableValues.reduce((total, value) => total + value, 0) / availableValues.length
    : null
  const meanValueDisplay = meanAqi === null
    ? '—'
    : overviewData.target === 'HCHO' ? meanAqi.toExponential(3) : meanAqi.toFixed(1)
  const overviewUnit = overviewData.target === 'HCHO'
    ? 'mol/m²'
    : POLLUTANT_UNITS[overviewData.target as keyof typeof POLLUTANT_UNITS]
  const overviewCountLabel = overviewData.target === 'HCHO' ? 'hotspot records' : 'station values'

  return (
    <div className="overview-page">
      <section className="welcome-panel">
        <div className="welcome-copy">
          <span className="welcome-kicker">INDIA · AIR QUALITY INTELLIGENCE</span>
          <h2>One view of the air<br />we breathe.</h2>
          <p>
            Surface AQI estimation and HCHO hotspot identification, bringing
            together CPCB ground observations and Sentinel-5P/TROPOMI satellite data.
          </p>
          <div className="welcome-actions">
            <button type="button" onClick={() => onNavigate('map')}>Explore live map <span aria-hidden="true">→</span></button>
            <span className="model-pill"><i /> Graph-aware XGBoost</span>
          </div>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="earth-disc"><span>INDIA</span></div>
          <i className="satellite-dot satellite-one" />
          <i className="satellite-dot satellite-two" />
          <div className="art-caption"><span>5P</span><small>TROPOMI<br />OBSERVATIONS</small></div>
        </div>
      </section>

      <section className="metric-grid" aria-label="Project data summary">
        <article className="metric-card">
          <div className="metric-icon mint">⌖</div>
          <span className="metric-label">MONITORING STATIONS</span>
          <strong className="metric-value">{stationsLoading ? '—' : stationsError ? '—' : stations.length.toLocaleString('en-IN')}</strong>
          <span className="metric-foot">{stationsError ? 'Station list unavailable' : 'Records returned by /stations'}</span>
          <span className="metric-trend">CPCB network</span>
        </article>
        <article className="metric-card">
          <div className="metric-icon blue">◷</div>
          <span className="metric-label">MEAN {overviewData.target} · API RECORDS</span>
          <strong className="metric-value">{meanValueDisplay}</strong>
          <span className="metric-foot">Computed from non-null {overviewData.target === 'HCHO' ? '/hotspots' : '/predictions/day'} values {overviewUnit && `· ${overviewUnit}`}</span>
          <span className="metric-trend">{availableValues.length ? `${availableValues.length.toLocaleString('en-IN')} ${overviewCountLabel} · ${overviewData.date}` : `No values returned for ${overviewData.date}`}</span>
        </article>
        <article className="metric-card">
          <div className="metric-icon amber">◷</div>
          <span className="metric-label">API DATE WINDOW</span>
          <strong className="metric-value metric-date">{dates ? `${String(dates.first_date || '').slice(0, 10)} — ${String(dates.last_date || '').slice(0, 10)}` : 'Unavailable'}</strong>
          <span className="metric-foot">Reported by the /dates endpoint</span>
          <span className="metric-trend">Daily data · not real-time</span>
        </article>
      </section>

      <section className="overview-grid">
        <div className="content-card overview-map-card">
          <div className="section-heading">
            <div>
              <span className="section-kicker">GEOGRAPHIC OVERVIEW</span>
              <h3>Monitoring India</h3>
            </div>
            <div className="overview-map-actions">
              <button className="subtle-link" onClick={() => onNavigate('hotspots')}>
                Explore HCHO hotspots <span aria-hidden="true">↗</span>
              </button>
              <button className="subtle-link" onClick={() => onNavigate('map')}>
                Open full map <span aria-hidden="true">↗</span>
              </button>
            </div>
          </div>
          <IndiaMap compact stations={stations} onDataLoaded={onMapDataLoaded} />
        </div>

        <aside className="content-card overview-aside">
          <div className="section-heading">
            <div>
              <span className="section-kicker">AT A GLANCE</span>
              <h3>How this works</h3>
            </div>
            <span className="round-mark">✳</span>
          </div>
          <div className="overview-step">
            <span className="step-index">01</span>
            <div><strong>Observe</strong><p>Ground stations and Sentinel-5P/TROPOMI provide complementary data.</p></div>
          </div>
          <div className="overview-step">
            <span className="step-index">02</span>
            <div><strong>Estimate</strong><p>Frozen graph-aware XGBoost models estimate daily surface pollutant levels.</p></div>
          </div>
          <div className="overview-step">
            <span className="step-index">03</span>
            <div><strong>Qualify</strong><p>Each record retains its API-provided source, confidence and typical error.</p></div>
          </div>
          <div className="source-strip">
            <span>DATA SOURCES</span>
            <strong>Sentinel-5P <i /> CPCB</strong>
          </div>
          <p className="honesty-note"><span>i</span> Estimates are not guaranteed and may understate severe pollution days.</p>
        </aside>
      </section>

      {(stationsError || datesError) && (
        <div className="inline-alert" role="alert">
          <strong>{stationsError ? 'Could not load station data' : 'Could not load date range'}</strong><span>{stationsError || datesError}</span>
        </div>
      )}
    </div>
  )
}

function App() {
  const [activePage, setActivePage] = useState<PageId>('overview')
  const [stations, setStations] = useState<Station[]>([])
  const [dates, setDates] = useState<DateRange | null>(null)
  const [stationsLoading, setStationsLoading] = useState(true)
  const [stationsError, setStationsError] = useState<string | null>(null)
  const [datesError, setDatesError] = useState<string | null>(null)
  const [apiOnline, setApiOnline] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const currentPage = pageCopy[activePage]

  useEffect(() => {
    const controller = new AbortController()
    Promise.allSettled([
      getStations({ signal: controller.signal }),
      getDates({ signal: controller.signal }),
    ]).then(([stationResult, dateResult]) => {
      if (controller.signal.aborted) return
      if (stationResult.status === 'fulfilled') {
        setStations(stationResult.value)
        setApiOnline(true)
      } else {
        setStationsError(stationResult.reason instanceof Error
          ? stationResult.reason.message
          : 'Unable to load stations from the API.')
        setApiOnline(false)
      }
      if (dateResult.status === 'fulfilled') setDates(dateResult.value)
      else if (!controller.signal.aborted) {
        setDatesError(dateResult.reason instanceof Error
          ? dateResult.reason.message
          : 'Unable to load available dates.')
      }
    }).finally(() => {
      if (!controller.signal.aborted) setStationsLoading(false)
    })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    document.title = `${pageCopy[activePage].title} · AERO INDIA`
  }, [activePage])

  function renderActivePage() {
    switch (activePage) {
      case 'map': return <IndiaMap stations={stations} />
      case 'explorer': return <DatabaseExplorer stations={stations} dates={dates} stationsError={stationsError} />
      case 'trends': return <AQITrends stations={stations} />
      case 'hotspots': return <HCHOHotspots stations={stations} />
      case 'model': return <ModelAnalysis />
      case 'research': return <Research />
      default:
        return (
          <Overview
            stations={stations}
            dates={dates}
            stationsLoading={stationsLoading}
            stationsError={stationsError}
            datesError={datesError}
            onNavigate={setActivePage}
          />
        )
    }
  }

  return (
    <div className="dashboard-shell">
      <aside className={`sidebar ${mobileMenuOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-emblem" aria-hidden="true"><i /><i /><i /></div>
          <div><strong>AERO <span>INDIA</span></strong><small>AIR QUALITY OBSERVATORY</small></div>
        </div>
        <div className="sidebar-project">
          <span className="project-overline">RESEARCH PROJECT</span>
          <p>Surface AQI Estimation &amp;<br />HCHO Hotspot Identification</p>
        </div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          <span className="nav-section-label">WORKSPACE</span>
          {navigation.filter((item) => item.group === 'workspace').map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activePage === item.id ? 'active' : ''}`}
              aria-current={activePage === item.id ? 'page' : undefined}
              onClick={() => {
                setActivePage(item.id)
                setMobileMenuOpen(false)
              }}
            >
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {item.id === 'map' && <i className="nav-live-dot" aria-label="API-backed" />}
            </button>
          ))}
          <span className="nav-section-label nav-section-project">PROJECT</span>
          {navigation.filter((item) => item.group === 'project').map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activePage === item.id ? 'active' : ''}`}
              aria-current={activePage === item.id ? 'page' : undefined}
              onClick={() => {
                setActivePage(item.id)
                setMobileMenuOpen(false)
              }}
            >
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-status">
            <span className={`status-light ${apiOnline ? 'connected' : stationsLoading ? 'checking' : 'disconnected'}`} />
            <span><strong>{stationsLoading ? 'Connecting to API' : apiOnline ? 'FastAPI connected' : 'API unavailable'}</strong><small>PostgreSQL via backend</small></span>
          </div>
          <div className="sidebar-version"><span>Sentinel-5P</span><i /> <span>CPCB</span></div>
        </div>
      </aside>

      {mobileMenuOpen && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} />}

      <div className="dashboard-main">
        <header className="topbar">
          <button className="mobile-menu-button" aria-label="Open navigation menu" onClick={() => setMobileMenuOpen(true)}>
            <span /><span /><span />
          </button>
          <div className="breadcrumb"><span>AERO INDIA</span><i>/</i><strong>{navigation.find((item) => item.id === activePage)?.label}</strong></div>
          <div className="topbar-right">
            <div className={`api-indicator ${stationsLoading ? 'checking' : apiOnline ? 'online' : 'offline'}`}>
              <i />{stationsLoading ? 'Connecting' : apiOnline ? 'API connected' : 'Offline'}
            </div>
            <div className="avatar" aria-label="Air quality observatory">AI</div>
          </div>
        </header>

        <main className="page-scroll">
          <div className="page-heading">
            <div>
              <span className="page-eyebrow">{currentPage.eyebrow}</span>
              <h1>{currentPage.title}</h1>
              <p>{currentPage.subtitle}</p>
            </div>
            <div className="heading-date">
              <span className="calendar-icon">▦</span>
              <span><small>DATA WINDOW</small><strong>{dates ? `${String(dates.first_date || '').slice(0, 10)} — ${String(dates.last_date || '').slice(0, 10)}` : datesError ? 'Unavailable' : 'Loading from API'}</strong></span>
            </div>
          </div>
          {renderActivePage()}
          <footer className="page-footer">
            <span>AERO INDIA · AIR QUALITY OBSERVATORY</span>
            <span>Daily values · Satellite observations may be delayed</span>
          </footer>
        </main>
      </div>
    </div>
  )
}

export default App
