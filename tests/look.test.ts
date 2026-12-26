import { expect, mock, test } from 'claude-code/testing'

import { sceneAt, skyAt } from '../hooks/scene'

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
