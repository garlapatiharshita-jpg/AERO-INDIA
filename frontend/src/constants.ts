export const POLLUTANTS = [
  'AQI',
  'PM2.5',
  'PM10',
  'NO2',
  'SO2',
  'CO',
  'O3',
  'NH3',
] as const

export type Pollutant = (typeof POLLUTANTS)[number]

export const AQI_CATEGORIES = [
  { max: 50, name: 'Good', color: '#18864b', pattern: 'dots' },
  { max: 100, name: 'Satisfactory', color: '#76a72d', pattern: 'stripes' },
  { max: 200, name: 'Moderate', color: '#c19a17', pattern: 'dots' },
  { max: 300, name: 'Poor', color: '#d76b2c', pattern: 'stripes' },
  { max: 400, name: 'Very Poor', color: '#c94148', pattern: 'dots' },
  { max: 500, name: 'Severe', color: '#71343d', pattern: 'stripes' },
] as const

export const POLLUTANT_COLORS = {
  low: '#7fc8bd',
  high: '#b04e48',
  neutral: '#187e79',
}

export const POLLUTANT_UNITS: Record<Pollutant, string> = {
  AQI: '',
  'PM2.5': 'µg/m³',
  PM10: 'µg/m³',
  NO2: 'µg/m³',
  SO2: 'µg/m³',
  CO: 'mg/m³',
  O3: 'µg/m³',
  NH3: 'µg/m³',
}

export function getAqiCategory(value: number) {
  return AQI_CATEGORIES.find((category) => value <= category.max) ?? AQI_CATEGORIES[AQI_CATEGORIES.length - 1]
}

export function getAqiColor(value: number) {
  return getAqiCategory(value).color
}

export function formatDate(date: string) {
  if (!date) return ''
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
