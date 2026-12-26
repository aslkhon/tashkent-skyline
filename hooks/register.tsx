import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeColors, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { sceneAt, skyAt } from './scene'

const SCENE = 'tashkent-skyline'
// The sun moves half a degree in this time.
const REDRAW_MS = 120_000

const now = atom({ plugin: 'tashkent-skyline', key: 'now' } as const, null)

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

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // After the others, so this theme is the one that stays.
    const result = await next(e)
    let isDay: boolean | undefined

    const tick = async () => {
      const ms = await $.clock.now()
      const day = skyAt(ms).isDay

      if (day !== isDay) {
        isDay = day
        await paint($, day)
      }

      await update($, now, () => ms)
    }

    await tick()
    $.clock.every(REDRAW_MS, tick)

    return result
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    const isOurs = e.props.scene === SCENE && (e.surface === 'desktop' || e.surface === 'mobile')

    if (!isOurs) {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)
    const ms = (await read($, now)) ?? (await $.clock.now())

    return <Svg source={sceneAt(ms)} alt="The Tashkent skyline over the water, under the sky of this hour" isInteractive />
  })
}
