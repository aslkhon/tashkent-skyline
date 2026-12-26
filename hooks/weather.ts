// Tashkent's weather, from Open-Meteo's free forecast (https://open-meteo.com, CC BY 4.0).

import type { Weather } from '../types'

export const WEATHER_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=41.31&longitude=69.28&current=weather_code,cloud_cover,snow_depth,wind_speed_10m,wind_direction_10m'

/** The sky while the weather isn't known. */
export const FAIR: Weather = { clouds: 0.3, rain: 0, snow: 0, fog: 0, isStorm: false, cover: 0, wind: 0.2 }

// WMO weather codes.
const RAIN: Record<number, number> = {
  51: 0.2, 53: 0.3, 55: 0.4, 56: 0.2, 57: 0.4, 61: 0.45, 63: 0.7, 65: 1, 66: 0.45, 67: 0.9, 80: 0.45, 81: 0.7, 82: 1, 95: 0.8, 96: 0.9, 99: 1,
}
const SNOW: Record<number, number> = { 71: 0.35, 73: 0.65, 75: 1, 77: 0.35, 85: 0.5, 86: 1 }

const clamp = (value: number, from: number, to: number) => Math.min(to, Math.max(from, value))

/** Reads the service's answer; undefined when it isn't a weather report. */
export function readWeather(text: string): Weather | undefined {
  let now: Record<string, unknown> | undefined
  try {
    now = JSON.parse(text)?.current
  } catch {
    return undefined
  }
  const [code, clouds, depth, speed, from] = ['weather_code', 'cloud_cover', 'snow_depth', 'wind_speed_10m', 'wind_direction_10m'].map(
    key => now?.[key],
  )
  if (typeof code !== 'number' || typeof clouds !== 'number') return undefined

  const number = (value: unknown) => (typeof value === 'number' ? value : 0)
  return {
    clouds: clamp(clouds / 100, 0, 1),
    rain: RAIN[code] ?? 0,
    snow: SNOW[code] ?? 0,
    fog: code === 45 || code === 48 ? 1 : 0,
    isStorm: code >= 95,
    // Metres of snow; 4 cm covers the roofs.
    cover: clamp(number(depth) / 0.04, 0, 1),
    // The picture looks south, so a wind from the west blows to the left.
    wind: clamp((Math.sin((number(from) * Math.PI) / 180) * number(speed)) / 30, -1, 1),
  }
}
