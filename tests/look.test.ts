import { expect, mock, test } from 'claude-code/testing'

import { sceneAt, skyAt } from '../hooks/scene'
import { FAIR, readWeather } from '../hooks/weather'
import type { Weather } from '../types'

const tashkent = (time: string) => Date.parse(`${time}:00+05:00`)

test('day begins and ends with the real sun', async () => {
  expect(skyAt(tashkent('2026-12-25T07:40')).isDay).toBe(false)
  expect(skyAt(tashkent('2026-12-25T07:50')).isDay).toBe(true)
  expect(skyAt(tashkent('2026-12-25T16:52')).isDay).toBe(true)
  expect(skyAt(tashkent('2026-12-25T17:02')).isDay).toBe(false)
  expect(skyAt(tashkent('2026-06-21T19:50')).isDay).toBe(true)
})

test('the moon is full on 24 December 2026', async () => {
  expect(Math.abs(skyAt(tashkent('2026-12-24T06:28')).phase - 0.5) < 0.005).toBe(true)
})

// Times published by timeanddate.com for Tashkent, checked five minutes either side.
test('the moon rises and sets at its real times', async () => {
  const minutes = (time: string, by: number) => skyAt(tashkent(time) + by * 60_000).moon.isUp
  for (const rise of ['2026-12-25T18:28', '2026-12-31T00:40', '2027-05-20T20:01']) {
    expect([minutes(rise, -5), minutes(rise, 5)]).toEqual([false, true])
  }
  for (const set of ['2026-12-25T09:07', '2026-12-31T11:58', '2027-05-20T04:20']) {
    expect([minutes(set, -5), minutes(set, 5)]).toEqual([true, false])
  }
})

test('an evening without a moon shows none', async () => {
  const moons = (time: string) => sceneAt(tashkent(time)).split('class="moon"').length - 1
  expect(moons('2026-12-31T21:00')).toBe(0)
  expect(moons('2026-12-25T21:00')).toBe(1)
})

test('every hour of the year draws a clean scene', async () => {
  for (let ms = tashkent('2026-12-25T00:00'), i = 0; i < 1500; i++, ms += 5.9 * 3_600_000) {
    const scene = sceneAt(ms)
    expect(/NaN|undefined|Infinity/.test(scene)).toBe(false)
    // The engine refuses a drawing of 131,072 characters or more.
    expect(scene.length < 120_000).toBe(true)
  }
})

test('the scene draws on the desktop', async ($, on) => {
  on('clock.now', () => ({ value: tashkent('2026-12-25T18:00') }))

  const ui = await $.ui.mount({
    plugin: 'tashkent-skyline',
    surface: 'desktop',
    component: 'Backdrop',
    props: { plugin: 'tashkent-skyline', scene: 'tashkent-skyline', glass: { blur: 0, opacity: 0.68 } },
  })

  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  await ui.unmount()
})

test('the open app turns dark at sunset and light at sunrise', async ($, on) => {
  const clock = mock.clock(on, { now: tashkent('2026-12-25T16:50') })
  const schemes: unknown[] = []
  on('theme.set', ($, e) => {
    schemes.push(e.overrideColorScheme)
    return { value: { isDrawn: true, requestId: 'backdrop' } }
  })
  on('session.start', () => ({ cwd: '/' }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(schemes).toEqual(['light'])

  const ui = await $.ui.mount({
    plugin: 'tashkent-skyline',
    surface: 'desktop',
    component: 'Backdrop',
    props: { plugin: 'tashkent-skyline', scene: 'tashkent-skyline', glass: { blur: 0, opacity: 0.68 } },
  })
  const before = JSON.stringify(await ui.find({ type: 'Svg' }))

  await clock.advance(15 * 60_000)
  expect(schemes).toEqual(['light', 'dark'])
  expect(JSON.stringify(await ui.find({ type: 'Svg' })) === before).toBe(false)

  await clock.advance(15 * 3_600_000)
  expect(schemes).toEqual(['light', 'dark', 'light'])
  await ui.unmount()
})

const answer = (current: object) => JSON.stringify({ current })
const SNOWING = answer({ weather_code: 73, cloud_cover: 100, snow_depth: 0.05, wind_speed_10m: 15, wind_direction_10m: 270 })

test('reads the weather, and nothing from a broken answer', async () => {
  const snow = readWeather(SNOWING)
  expect([snow?.snow, snow?.rain, snow?.cover, snow?.isStorm]).toEqual([0.65, 0, 1, false])
  // The picture looks south: a west wind blows to the left.
  expect(snow!.wind < 0).toBe(true)
  expect(readWeather(answer({ weather_code: 95, cloud_cover: 90 }))?.isStorm).toBe(true)
  expect(readWeather(answer({ weather_code: 45, cloud_cover: 90 }))?.fog).toBe(1)
  for (const text of ['', 'null', '<html>', '{}', answer({ weather_code: null, cloud_cover: 3 })]) {
    expect(readWeather(text)).toBe(undefined)
  }
})

test('every weather draws a clean scene that fits', async () => {
  const kinds: Partial<Weather>[] = [{}, { rain: 0.2 }, { rain: 1 }, { rain: 1, isStorm: true }, { snow: 0.35 }, { snow: 1 }, { fog: 1 }]
  for (const kind of kinds)
    for (const clouds of [0, 0.6, 0.75, 1])
      for (const wind of [-1, 0, 1])
        for (let hour = 0; hour < 24; hour += 3) {
          const scene = sceneAt(tashkent('2026-12-25T00:30') + hour * 3_600_000, { ...FAIR, clouds, wind, cover: 1, ...kind })
          expect(/NaN|undefined|Infinity/.test(scene)).toBe(false)
          expect(scene.length < 125_000).toBe(true)
        }
})

test('cloud hides the sun and the moon', async () => {
  const overcast = { ...FAIR, clouds: 1 }
  expect(sceneAt(tashkent('2026-12-25T21:00'), overcast).includes('class="moon"')).toBe(false)
  expect(sceneAt(tashkent('2026-12-25T21:00'), { ...FAIR, clouds: 0 }).includes('class="moon"')).toBe(true)
})

test('no small clouds float under rain, snow or fog', async () => {
  const noon = tashkent('2026-12-25T12:00')
  const puffs = (weather: Partial<Weather>) => sceneAt(noon, { ...FAIR, ...weather }).split('class="cl').length - 1
  expect(puffs({ clouds: 0.4 })).toBe(4)
  for (const kind of [{ rain: 0.2 }, { snow: 0.35 }, { fog: 1 }]) expect(puffs({ clouds: 0.5, ...kind })).toBe(0)
})

const BACKDROP = {
  plugin: 'tashkent-skyline',
  surface: 'desktop',
  component: 'Backdrop',
  props: { plugin: 'tashkent-skyline', scene: 'tashkent-skyline', glass: { blur: 0, opacity: 0.68 } },
} as const

test('asks for the weather, shares it, and drops it when it gets old', async ($, on) => {
  const start = tashkent('2026-12-25T10:00')
  const clock = mock.clock(on, { now: start })
  const store = new Map<string, unknown>()
  let asked = 0
  let isOnline = true
  on('store.get', ($, e) => ({ value: store.get(e.key) }))
  on('store.set', ($, e) => {
    store.set(e.key, e.value)
    return { value: undefined }
  })
  on('http.fetch', () => {
    asked++
    if (!isOnline) throw new Error('offline')
    return { value: { status: 200, ok: true, headers: {}, text: SNOWING } }
  })
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'backdrop' } }))
  on('session.start', () => ({ cwd: '/' }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // Nothing shows the scene yet.
  await clock.advance(60_000)
  expect(asked).toBe(0)

  const ui = await $.ui.mount(BACKDROP)
  const isSnowing = async () => JSON.stringify(await ui.find({ type: 'Svg' })).includes('class=\\"fall\\"')
  expect(await isSnowing()).toBe(false)
  await clock.advance(2 * 60_000)
  expect(asked).toBe(1)
  expect(await isSnowing()).toBe(true)
  await clock.advance(10 * 60_000)
  expect(asked).toBe(1)

  isOnline = false
  await clock.advance(2 * 3_600_000)
  expect(asked > 1).toBe(true)
  expect(await isSnowing()).toBe(true)
  await clock.advance(2 * 3_600_000)
  expect(await isSnowing()).toBe(false)
  await ui.unmount()
})

test('opens with the weather another session left', async ($, on) => {
  const start = tashkent('2026-12-25T10:00')
  mock.clock(on, { now: start })
  const store: Record<string, unknown> = { askedAt: start, report: { at: start - 60_000, weather: readWeather(SNOWING) } }
  on('store.get', ($, e) => ({ value: store[e.key] }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'backdrop' } }))
  on('session.start', () => ({ cwd: '/' }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(BACKDROP)
  expect(JSON.stringify(await ui.find({ type: 'Svg' })).includes('class=\\"fall\\"')).toBe(true)
  await ui.unmount()
})
