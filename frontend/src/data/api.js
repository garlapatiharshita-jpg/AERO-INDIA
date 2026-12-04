const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')
const API_TIMEOUT_MS = 15000

export async function apiGet(endpoint, { signal } = {}) {
  const controller = new AbortController()
  let timedOut = false
  const timeoutId = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, API_TIMEOUT_MS)
  const abortRequest = () => controller.abort()
  if (signal?.aborted) controller.abort()
  else signal?.addEventListener('abort', abortRequest, { once: true })

  try {
    let response
    try {
      response = await fetch(`${API_BASE_URL}${endpoint}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      })
    } catch (error) {
      if (signal?.aborted) throw error
      if (timedOut) throw new Error(`Backend request timed out after ${API_TIMEOUT_MS / 1000} seconds for ${endpoint}. Check FastAPI and database availability.`)
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      throw new Error(`Cannot connect to the backend at ${API_BASE_URL}. Make sure FastAPI is running.`)
    }

    if (!response.ok) {
      let detail = ''
      try {
        const body = await response.json()
        detail = typeof body?.detail === 'string' ? body.detail : ''
      } catch {
        if (timedOut) throw new Error(`Backend request timed out after ${API_TIMEOUT_MS / 1000} seconds for ${endpoint}. Check FastAPI and database availability.`)
      }
      if (timedOut) throw new Error(`Backend request timed out after ${API_TIMEOUT_MS / 1000} seconds for ${endpoint}. Check FastAPI and database availability.`)
      throw new Error(detail || `Backend request failed (${response.status}) for ${endpoint}.`)
    }

    try {
      const data = await response.json()
      if (timedOut) throw new Error(`Backend request timed out after ${API_TIMEOUT_MS / 1000} seconds for ${endpoint}. Check FastAPI and database availability.`)
      return data
    } catch (error) {
      if (signal?.aborted) throw error
      if (timedOut) throw new Error(`Backend request timed out after ${API_TIMEOUT_MS / 1000} seconds for ${endpoint}. Check FastAPI and database availability.`)
      if (error instanceof Error && error.message.startsWith('Backend request timed out')) throw error
      throw new Error(`The backend returned an invalid response for ${endpoint}.`)
    }
  } finally {
    clearTimeout(timeoutId)
    signal?.removeEventListener('abort', abortRequest)
  }
}

export const getStations = ({ signal } = {}) =>
  apiGet('/stations', { signal })
    .then((data) => Array.isArray(data) ? data : data?.features || [])

export const getDates = ({ signal } = {}) =>
  apiGet('/dates', { signal })

export const getStationPrediction = (stationId, date, { signal } = {}) =>
  apiGet(
    `/prediction?station_id=${encodeURIComponent(stationId)}&obs_date=${encodeURIComponent(date)}`,
    { signal },
  )

export const getDailyPredictions = (date, target = 'AQI', { signal } = {}) =>
  apiGet(
    `/predictions/day?obs_date=${encodeURIComponent(date)}&target=${encodeURIComponent(target)}`,
    { signal },
  )

export const getStationTrend = (stationId, target = 'AQI', { signal } = {}) =>
  apiGet(
    `/trend?station_id=${encodeURIComponent(stationId)}&target=${encodeURIComponent(target)}`,
    { signal },
  )

export const getHCHOHotspots = (date = '2026-11-25', limit = 10, { signal } = {}) =>
  apiGet(
    `/hotspots?obs_date=${encodeURIComponent(date)}&limit=${encodeURIComponent(limit)}`,
    { signal },
  )

export function isNoDataError(error) {
  return error instanceof Error
    && /no (?:predictions for this date and target|hcho data for this date)/i.test(error.message)
}
