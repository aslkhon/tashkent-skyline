/** Epoch milliseconds. */
export type Moment = number

/** What the scene draws. Amounts run from 0 to 1. */
export type Weather = {
  clouds: number
  rain: number
  snow: number
  fog: number
  isStorm: boolean
  /** Snow lying on the city. */
  cover: number
  /** Sideways wind in the picture, -1 to 1; positive blows to the right. */
  wind: number
}

/** Weather and when it was asked for, in epoch milliseconds. */
export type Report = { at: number; weather: Weather }

declare module 'claude-code' {
  interface PluginState {
    'tashkent-skyline': {
      /** The moment the sky is drawn for, in epoch milliseconds; null before the first tick. */
      now: Moment | null
      /** The last weather known; null until there is one. */
      report: Report | null
    }
  }
}
