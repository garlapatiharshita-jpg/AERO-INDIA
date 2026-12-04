const workflow = [
  { index: '01', title: 'Collect', text: 'CPCB ground observations and Sentinel-5P/TROPOMI HCHO and NO₂ columns.' },
  { index: '02', title: 'Prepare', text: 'Daily station records and spatial relationships form the model input.' },
  { index: '03', title: 'Estimate', text: 'Frozen graph-aware XGBoost models produce target-specific daily estimates.' },
  { index: '04', title: 'Qualify', text: 'The service returns source, confidence, typical error and a note with each result.' },
]

export default function Research() {
  return (
    <section className="research-module">
      <div className="research-hero content-card">
        <div>
          <span className="section-kicker">PROJECT ABSTRACT</span>
          <h2>Surface AQI Estimation and HCHO Hotspot Identification over India Using Sentinel-5P/TROPOMI Satellite Data</h2>
          <p>
            This observatory brings together surface monitoring and satellite observations to
            study daily air quality and explore locations beyond the direct reach of a ground station.
          </p>
        </div>
        <div className="research-hero-badge"><span>5P</span><small>Copernicus<br />Sentinel-5</small></div>
      </div>

      <div className="research-intro-grid">
        <article className="content-card research-info-card">
          <span className="section-kicker">THE CHALLENGE</span>
          <h3>Coverage with context</h3>
          <p>Ground monitors provide direct measurements but are geographically limited. Satellite instruments observe broad areas, while their atmospheric columns are not surface AQI measurements.</p>
          <p>The project uses those complementary signals for daily estimates and HCHO hotspot discovery, while exposing uncertainty rather than presenting estimates as guaranteed observations.</p>
        </article>
        <article className="content-card research-info-card source-card">
          <span className="section-kicker">DATA SOURCES</span>
          <h3>Two complementary views</h3>
          <div className="source-row">
            <span className="source-symbol satellite-symbol">S5</span>
            <div><strong>Sentinel-5P / TROPOMI</strong><small>Tropospheric HCHO and NO₂ observations</small></div>
          </div>
          <div className="source-row">
            <span className="source-symbol ground-symbol">C</span>
            <div><strong>CPCB ground observations</strong><small>Station-level pollutant and AQI records</small></div>
          </div>
          <p className="data-footnote">Satellite columns and surface concentrations represent different measurement contexts.</p>
        </article>
      </div>

      <div className="content-card workflow-card">
        <div className="section-heading">
          <div><span className="section-kicker">END-TO-END PIPELINE</span><h3>From observations to an honest estimate</h3></div>
          <span className="workflow-status"><i /> Model weights are frozen</span>
        </div>
        <div className="workflow-grid">
          {workflow.map((step, index) => (
            <div className="workflow-step" key={step.index}>
              <span className="workflow-index">{step.index}</span>
              <strong>{step.title}</strong>
              <p>{step.text}</p>
              {index < workflow.length - 1 && <span className="workflow-arrow" aria-hidden="true">→</span>}
            </div>
          ))}
        </div>
      </div>

      <div className="research-bottom-grid">
        <div className="content-card">
          <div className="section-heading">
            <div><span className="section-kicker">DATABASE SNAPSHOT</span><h3>Project records</h3></div>
            <span className="source-label">Provided project counts</span>
          </div>
          <div className="dataset-stats">
            <div><strong>552</strong><span>Station records</span></div>
            <div><strong>209,228</strong><span>Daily observations</span></div>
            <div><strong>251,712</strong><span>Service predictions</span></div>
          </div>
          <p className="data-footnote">These are the project handover counts, not a live database query. The database is accessed through FastAPI only.</p>
        </div>
        <div className="content-card research-limits-card">
          <span className="section-kicker">INTERPRETATION</span>
          <h3>Important limits</h3>
          <ul className="limits-list">
            <li>Values are daily, not minute-by-minute.</li>
            <li>Satellite inputs may arrive several days late.</li>
            <li>CPCB downloads are manually processed; the pipeline is not fully real-time.</li>
            <li>Estimates are not guaranteed and may underestimate high-severity AQI days.</li>
          </ul>
        </div>
      </div>
    </section>
  )
}
