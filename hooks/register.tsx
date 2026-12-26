import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeColors, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { sceneAt, skyAt } from './scene'
import { readWeather, WEATHER_URL } from './weather'
import type { Report } from '../types'

const SCENE = 'tashkent-skyline'
// The sun moves half a degree in this time.
const REDRAW_MS = 120_000
// A little under the service's own 15 minutes, as the check runs on redraws.
const ASK_MS = 14 * 60_000
const FIRST_ASK_MS = 3_000
// Offline, the last weather stays this long.
const KEEP_MS = 3 * 3_600_000

const now = atom({ plugin: 'tashkent-skyline', key: 'now' } as const, null)
const report = atom({ plugin: 'tashkent-skyline', key: 'report' } as const, null)

// Marble, tile and gilding by day; floodlit turquoise on navy by night.
const { theme } = makeColors({
  label: 'Tashkent Skyline',
  light: {
    roles: { accent: '#0f7482', danger: '#b3362c', success: '#3c7a45', warning: '#96660f', pro: '#2f62a3' },
    gray: {
      anchors: {
        'surface-0': '#e3edf2',
        'surface-1': '#eff5f7',
        'surface-2': '#fafcfb',
        'text-primary': '#14232e',
        'text-secondary': '#273944',
        'text-muted': '#3b4d59',
      },
    },
  },
  dark: {
    roles: { accent: '#45bccb', danger: '#ee6a5c', success: '#7cc08a', warning: '#f0bd62', pro: '#86a8f0' },
    gray: {
      anchors: {
        'surface-0': '#0c1228',
        'surface-1': '#121a34',
        'surface-2': '#192341',
        'surface-3': '#212c4e',
        'text-primary': '#f0ede2',
        'text-secondary': '#dfe2ea',
        'text-muted': '#bcc4d4',
      },
    },
  },
})

const colors: ThemeColors = {
  ...theme,
  inputs: {
    ...theme.inputs,
    light: {
      ...theme.inputs?.light,
      'bg-user-message': '#c9e8ea',
      'text-user-message': '#0d3239',
      'bg-assistant-message': '#f7fafa',
      'text-assistant-message': '#14232e',
    },
    dark: {
      ...theme.inputs?.dark,
      'bg-user-message': '#17465a',
      'text-user-message': '#e6f8fa',
      'bg-assistant-message': '#121a34',
      'text-assistant-message': '#f0ede2',
    },
  },
}

const STYLE: ThemeSetArgs['style'] = {
  UserMessage: {
    color: 'text-user-message',
    backgroundColor: 'bg-user-message',
    radius: [18, 18, 4, 18],
    paddingX: 16,
    paddingY: 10,
  },
  AssistantMessage: {
    color: 'text-assistant-message',
    backgroundColor: 'bg-assistant-message',
    radius: [4, 18, 18, 18],
    paddingX: 18,
    paddingY: 14,
  },
  ToolUse: { backgroundColor: 'surface-1', radius: 8, paddingX: 10, paddingY: 2 },
}

async function paint($: EngineInterface, isDay: boolean) {
  // The app turns light at the real sunrise and dark at the real sunset.
  const look: ThemeSetArgs = {
    colors,
    backdrop: { scene: SCENE, glass: { blur: 0, opacity: 0.68 } },
    overrideColorScheme: isDay ? 'light' : 'dark',
  }

  try {
    await $.theme.set({ ...look, style: STYLE })
  } catch (error) {
    // An older build doesn't take `style`.
    $.ui.log(String(error))
    await $.theme.set(look)
  }
}

/** Takes up the weather this or another session stored last. */
async function loadWeather($: EngineInterface) {
  try {
    const stored = (await $.store.get('report')) as Report | undefined
    if (stored) await update($, report, () => stored)
  } catch (error) {
    // The sky draws without it.
    $.ui.log(String(error))
  }
}

/** Asks for the weather when no session has lately; every session reads the answer from the store. */
async function askWeather($: EngineInterface) {
  try {
    const ms = await $.clock.now()
    const asked = Number((await $.store.get('askedAt')) ?? 0)
    if (Math.abs(ms - asked) < ASK_MS) return
    await $.store.set('askedAt', ms)

    const { ok, text } = await $.http.fetch(WEATHER_URL, { timeoutMs: 20_000 })
    const weather = ok ? readWeather(text) : undefined
    if (!weather) return
    await $.store.set('report', { at: ms, weather })
    await update($, report, () => ({ at: ms, weather }))
  } catch (error) {
    // Offline or refused: the last weather stays, then the plain sky.
    $.ui.log(String(error))
  }
}

export const register: Register = on => {
  // Only an app that shows the scene asks for the weather, never a terminal.
  let isShown = false

  on('session.start', async ($, e, next) => {
    // After the others, so this theme is the one that stays.
    const result = await next(e)
    let isDay: boolean | undefined

    const tick = async () => {
      const ms = await $.clock.now()
      const day = skyAt(ms).isDay
      await loadWeather($)

      if (day !== isDay) {
        isDay = day
        await paint($, day)
      }

      await update($, now, () => ms)
    }

    await tick()
    const ask = async () => {
      if (isShown) await askWeather($)
    }
    $.clock.after(FIRST_ASK_MS, ask)
    $.clock.every(REDRAW_MS, async () => {
      await tick()
      await ask()
    })

    return result
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    const isOurs = e.props.scene === SCENE && (e.surface === 'desktop' || e.surface === 'mobile')

    if (!isOurs) {
      return next(e)
    }

    isShown = true
    const { Svg } = $.ui.resolve(e)
    const ms = (await read($, now)) ?? (await $.clock.now())
    const last = await read($, report)
    const weather = last && Math.abs(ms - last.at) < KEEP_MS ? last.weather : undefined

    return <Svg source={sceneAt(ms, weather)} alt="The Tashkent skyline over the water, under the sky and weather of this hour" isInteractive />
  })
}
