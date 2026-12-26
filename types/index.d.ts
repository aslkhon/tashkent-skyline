/** Epoch milliseconds. */
export type Moment = number

declare module 'claude-code' {
  interface PluginState {
    /** The moment the sky is drawn for, in epoch milliseconds; null before the first tick. */
    'tashkent-skyline': { now: Moment | null }
  }
}
