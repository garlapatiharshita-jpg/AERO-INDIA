import { useEffect, useState } from 'react'
import { getStations } from './api'

function toFeature(s) {
  const lat = Number(s.latitude)
  const lon = Number(s.longitude)
  return {
    type: 'Feature',
    geometry:
      Number.isFinite(lat) && Number.isFinite(lon)
        ? { type: 'Point', coordinates: [lon, lat] }
        : null,
    properties: {
      Station_ID: s.station_id,
      Station_Name: s.station_name || '',
      City: s.city || '',
      State: s.state || '',
      Latitude: lat,
      Longitude: lon
    }
  }
}

export default function useStations() {
  const [stations, setStations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    getStations()
      .then(data => {
        const list = Array.isArray(data) ? data : data?.features || []
        const features = list.map(item =>
          item?.type === 'Feature' ? item : toFeature(item)
        )
        setStations(features)
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  return { stations, loading, error }
}