export interface RequestOptions {
  signal?: AbortSignal
}

export interface Station {
  station_id: number | string
  station_name: string
  latitude: number
  longitude: number
  city?: string | null
  state?: string | null
}

export interface DateRange {
  first_date?: string | null
  last_date?: string | null
}

export interface Prediction {
  obs_date?: string
  station_id?: number | string
  station_name?: string
  latitude?: number | null
  longitude?: number | null
  target?: string
  value?: number | null
  source?: string | null
  confidence?: string | null
  typical_rmse?: number | null
  note?: string | null
}

export interface TrendRecord {
  obs_date: string
  value: number | null
  source?: string | null
  confidence?: string | null
}

export interface Hotspot {
  rank: number
  station_id: number | string
  station_name: string
  latitude: number
  longitude: number
  hcho: number | null
  no2: number | null
}

export function apiGet<T = unknown>(endpoint: string, options?: RequestOptions): Promise<T>
export function getStations(options?: RequestOptions): Promise<Station[]>
export function getDates(options?: RequestOptions): Promise<DateRange>
export function getStationPrediction(stationId: number | string, date: string, options?: RequestOptions): Promise<Prediction[]>
export function getDailyPredictions(date: string, target?: string, options?: RequestOptions): Promise<Prediction[]>
export function getStationTrend(stationId: number | string, target?: string, options?: RequestOptions): Promise<TrendRecord[]>
export function getHCHOHotspots(date?: string, limit?: number, options?: RequestOptions): Promise<Hotspot[]>
export function isNoDataError(error: unknown): boolean
