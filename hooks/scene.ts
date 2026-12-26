// The Tashkent skyline as pixel art, under the real Tashkent sky. `skyAt` works
// out where the sun and the moon are; `sceneAt` paints the city in that light.

import { FAIR } from './weather'
import type { Weather } from '../types'

const LAT = 41.3111
const LNG = 69.2797
const RAD = Math.PI / 180
const TAU = Math.PI * 2
const DAY_MS = 86_400_000

/** A place in the sky, in degrees. Bearing: 0 is south, east negative, west positive. */
export type Spot = { altitude: number; azimuth: number }

export type Sky = Spot & {
  isMorning: boolean
  isDay: boolean
  /** Moon phase: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
  phase: number
  /** `isUp` turns at moonrise and moonset. */
  moon: Spot & {
    isUp: boolean
    /** Angle between moon and sun, in radians: 0 new, pi full. */
    elongation: number
    /** Where the lit edge points, in radians clockwise from straight up. */
    tilt: number
  }
}

const wrap = (value: number, size: number) => ((value % size) + size) % size
const sin = (degrees: number) => Math.sin(degrees * RAD)
const cos = (degrees: number) => Math.cos(degrees * RAD)

// Ecliptic position (radians) to a place above Tashkent (radians).
function spotAt(d: number, lng: number, lat: number) {
  const tilt = 23.4393 * RAD
  const phi = LAT * RAD
  const dec = Math.asin(Math.sin(lat) * Math.cos(tilt) + Math.cos(lat) * Math.sin(tilt) * Math.sin(lng))
  const ra = Math.atan2(Math.sin(lng) * Math.cos(tilt) - Math.tan(lat) * Math.sin(tilt), Math.cos(lng))
  const hour = wrap((280.46062 + 360.98564737 * d + LNG) * RAD - ra, TAU)
  return {
    hour,
    alt: Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(hour)),
    az: Math.atan2(Math.sin(hour), Math.cos(hour) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)),
  }
}

export function skyAt(ms: number): Sky {
  const d = ms / DAY_MS + 2440587.5 - 2451545

  const m = 357.5291 + 0.98560028 * d
  const sunLng = (m + 1.9148 * sin(m) + 0.02 * sin(2 * m) + 0.0003 * sin(3 * m) + 282.9372) * RAD
  const sun = spotAt(d, sunLng, 0)

  // The moon, by the largest terms of the lunar theory (good to about 0.1 degree).
  const l = 218.3165 + 13.17639648 * d
  const n = 134.9634 + 13.06499295 * d
  const e = 297.8502 + 12.19074912 * d
  const f = 93.2721 + 13.2293502 * d
  const moonLng =
    (l + 6.289 * sin(n) + 1.274 * sin(2 * e - n) + 0.658 * sin(2 * e) + 0.214 * sin(2 * n) - 0.185 * sin(m) -
      0.114 * sin(2 * f) + 0.059 * sin(2 * e - 2 * n) + 0.057 * sin(2 * e - m - n) + 0.053 * sin(2 * e + n) +
      0.046 * sin(2 * e - m) - 0.041 * sin(m - n) - 0.035 * sin(e) - 0.03 * sin(m + n)) * RAD
  const moonLat =
    (5.128 * sin(f) + 0.281 * sin(n + f) + 0.278 * sin(n - f) + 0.173 * sin(2 * e - f) + 0.055 * sin(2 * e - n + f) +
      0.046 * sin(2 * e - n - f) + 0.033 * sin(2 * e + f)) * RAD
  const moon = spotAt(d, moonLng, moonLat)
  const parallax = 0.9508 + 0.0518 * cos(n) + 0.0095 * cos(2 * e - n) + 0.0078 * cos(2 * e)
  const altitude = moon.alt / RAD

  const turn = sun.az - moon.az
  return {
    altitude: sun.alt / RAD,
    azimuth: sun.az / RAD,
    isMorning: sun.hour > Math.PI,
    // The almanac's rule: the top edge, bent by the air.
    isDay: sun.alt / RAD > -0.833,
    phase: wrap(moonLng - sunLng, TAU) / TAU,
    moon: {
      // Seen from the ground, the moon stands lower than from the Earth's centre.
      altitude: altitude - parallax * cos(altitude),
      azimuth: moon.az / RAD,
      isUp: altitude > 0.7275 * parallax - 0.5667,
      elongation: Math.acos(Math.cos(moonLat) * Math.cos(moonLng - sunLng)),
      tilt: Math.atan2(
        Math.cos(sun.alt) * Math.sin(turn),
        Math.sin(sun.alt) * Math.cos(moon.alt) - Math.cos(sun.alt) * Math.sin(moon.alt) * Math.cos(turn),
      ),
    },
  }
}

// ---- color ----

type Rgb = readonly [number, number, number]

const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}
const hex = (c: Rgb) =>
  '#' + c.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]
const ramp = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)))

// Each row: sun's altitude, sky top, middle, horizon, the light on the city, cloud.
type Light = readonly [number, Rgb, Rgb, Rgb, Rgb, Rgb]
const light = (at: number, ...c: [string, string, string, string, string]): Light => [
  at, rgb(c[0]), rgb(c[1]), rgb(c[2]), rgb(c[3]), rgb(c[4]),
]
const NIGHT = [
  light(-18, '#070b1f', '#0f1836', '#1d2a50', '#3a4672', '#1c2747'),
  light(-12, '#0b1230', '#17234c', '#2f3a6b', '#434e7e', '#28335c'),
]
const DAY = [
  light(14, '#4a95d3', '#8cc3e8', '#dcecf0', '#f6f4ee', '#ffffff'),
  light(35, '#2f86d0', '#74b8e8', '#cfe8f4', '#ffffff', '#ffffff'),
]
const DAWN = [
  ...NIGHT,
  light(-6, '#1f2c60', '#5b5a94', '#d58fa0', '#6d6b98', '#8a7099'),
  light(-1, '#41639f', '#b295b8', '#ffc0a4', '#b098ac', '#f3b5b4'),
  light(5, '#5b97cc', '#b7c8dc', '#ffe0bd', '#f0d8c6', '#ffe9dc'),
  ...DAY,
]
const DUSK = [
  ...NIGHT,
  light(-6, '#211f56', '#60407f', '#d9694f', '#6c5a88', '#7a4c7c'),
  light(-1, '#38488a', '#a8648c', '#ff9a52', '#b08484', '#ee8d72'),
  light(5, '#5088c0', '#c0b6b8', '#ffcf86', '#f3dcc4', '#ffdcb4'),
  ...DAY,
]

function lightAt(sky: Sky): readonly Rgb[] {
  const rows = sky.isMorning ? DAWN : DUSK
  const at = Math.min(35, Math.max(-18, sky.altitude))
  let i = 1
  while (rows[i]![0] < at) i++
  const a = rows[i - 1]!
  const b = rows[i]!
  const t = (at - a[0]) / (b[0] - a[0])
  return [1, 2, 3, 4, 5].map(k => mix(a[k] as Rgb, b[k] as Rgb, t))
}

// ---- the city: a grid of cells, drawn once and tinted by CSS class ----

const W = 480
const H = 300
const GROUND = 242
const WATER = 251

// class: [daylight color, haze (distance), floodlight color at night or '']
const PAINT: Record<string, readonly [string, number, string]> = {
  m0: ['#8fa6bd', 0.55, ''], // far range, its shaded side, its snow
  m1: ['#7990aa', 0.5, ''],
  sn: ['#f4f8fc', 0.25, ''],
  m2: ['#7390a6', 0.42, ''], // foothills
  c0: ['#9db0bf', 0.5, ''], // far city
  c1: ['#8a9bab', 0.28, ''],
  c2: ['#b9b3a8', 0.24, ''],
  wh: ['#f8f6f0', 0.03, '#f6dfb2'], // marble: lit, plain, shaded
  wm: ['#e2e3e2', 0.03, '#d2b58a'],
  ws: ['#bfc6cc', 0.03, '#94795c'],
  gy: ['#93a3b4', 0.03, '#77809c'], // carved grey-blue tile
  sl: ['#7db9e2', 0.02, '#6fc0ea'], // Minor's sky-blue dome
  sb: ['#3f88c2', 0.02, '#3583c4'],
  sd: ['#2a659c', 0.02, '#225a96'],
  tl: ['#93dcda', 0.02, '#8fe0e6'], // Chorsu's tile
  tq: ['#2fb2bd', 0.02, '#2ba4bb'],
  td: ['#1f8797', 0.02, '#1b7090'],
  db: ['#2a4cae', 0.02, '#2b49b8'],
  gl: ['#7fe0c8', 0.02, '#84ead0'], // the museum's ribbed dome
  gm: ['#22b39b', 0.02, '#1fa995'],
  gd: ['#13806f', 0.02, '#117267'],
  il: ['#a5dccb', 0.03, '#9fdccb'], // Hazrati Imam's domes
  im: ['#6cbcab', 0.03, '#5cb0a4'],
  id: ['#4a9488', 0.03, '#3f8582'],
  bl: ['#e8cca0', 0.03, '#f0c283'], // fired brick
  br: ['#d2ae7e', 0.03, '#d19a5c'],
  bs: ['#a27f58', 0.03, '#8a5f3a'],
  wo: ['#7a4e2f', 0.02, '#80502c'], // carved wood
  go: ['#e2b548', 0, '#ffcf6a'], // gilding
  ho: ['#e0bd8a', 0.05, '#c99a62'], // the hotel: sun screen, its fold, side wall, red band, sign
  hs: ['#b8925f', 0.05, '#94693f'],
  hg: ['#8f9cab', 0.05, '#5b6485'],
  hd: ['#74818f', 0.05, '#474e6c'],
  hr: ['#c4574b', 0.04, '#a8453f'],
  sg: ['#8a5a1e', 0, '#ffc04a'],
  nl: ['#eef1f2', 0.06, ''], // Nest One
  nm: ['#c3ccd3', 0.06, ''],
  ns: ['#98a5b0', 0.06, ''],
  nt: ['#a98d74', 0.06, ''],
  no: ['#e8803a', 0.04, '#f08a3c'],
  ng: ['#6d93ae', 0.1, ''], // glass of its neighbors
  nd: ['#4f7590', 0.1, ''],
  st: ['#f2f4f5', 0.05, '#ffd490'], // TV tower
  sm: ['#c5ced6', 0.05, '#d99c55'],
  sx: ['#8595a5', 0.05, '#8f6240'],
  te: ['#3f97a6', 0.05, '#2f86a8'],
  rd: ['#cc4a3c', 0.03, '#d8503f'],
  dk: ['#41505f', 0.04, '#e9a858'], // glass and doorways, lit from within
  dn: ['#2f3b48', 0.04, '#5b4038'],
  t0: ['#7ba45a', 0.05, ''], // trees
  t1: ['#4f8248', 0.04, ''],
  t2: ['#345f3b', 0.03, ''],
  g0: ['#d3cec0', 0.02, ''], // embankment
  g1: ['#a9a89d', 0.02, ''],
  g2: ['#84877f', 0.02, ''],
  po: ['#4a5560', 0.02, ''], // lamp posts
}
// Windows fall into four households, which switch off at different hours.
const CLASSES = [...Object.keys(PAINT), 'w0', 'w1', 'w2', 'w3']
const ID: Record<string, number> = {}
CLASSES.forEach((name, i) => (ID[name] = i + 1))

let seed = 7
const random = () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

let cells = new Uint8Array(W * H)
const dot = (c: string, x: number, y: number) => {
  if (x >= 0 && x < W && y >= 0 && y < H) cells[y * W + x] = ID[c]!
}
const box = (c: string, x: number, y: number, w: number, h: number) => {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) dot(c, i, j)
}
const pane = (x: number, y: number, w: number, h: number) => box(`w${Math.floor(random() * 4)}`, x, y, w, h)

/**
 * Turns a grid into one path of merged rectangles per class. Common classes are
 * painted first and may run on under rarer ones, so a wall is one rectangle
 * with its windows on top, not a lattice.
 */
function paths(grid: Uint8Array, width: number, height: number): string {
  const count = new Uint32Array(CLASSES.length + 1)
  for (const id of grid) count[id]!++
  const order = CLASSES.map((_, i) => i + 1).filter(id => count[id]).sort((a, b) => count[b]! - count[a]!)
  const rank = new Uint8Array(CLASSES.length + 1)
  order.forEach((id, i) => (rank[id] = i + 1))
  const done = new Uint8Array(grid.length)
  let out = ''
  for (const id of order) {
    const own = rank[id]!
    let d = ''
    let lastX = 0
    let lastY = 0
    for (let at = 0; at < grid.length; at++) {
      if (grid[at] !== id || done[at]) continue
      const x = at % width
      const y = (at - x) / width
      let w = 1
      for (let i = 1; x + i < width && rank[grid[at + i]!]! >= own; i++) if (grid[at + i] === id && !done[at + i]) w = i + 1
      let h = 1
      grow: for (let j = 1; y + j < height; j++) {
        const row = at + j * width
        let isNew = false
        for (let i = row; i < row + w; i++) {
          if (rank[grid[i]!]! < own) break grow
          if (grid[i] === id && !done[i]) isNew = true
        }
        if (isNew) h = j + 1
      }
      for (let j = 0; j < h; j++) for (let i = at + j * width; i < at + j * width + w; i++) if (grid[i] === id) done[i] = 1
      const dx = x - lastX
      const dy = y - lastY
      d += `m${dx}${dy < 0 ? '' : ' '}${dy}h${w}v${h}h-${w}`
      lastX = x
      lastY = y + h
    }
    out += `<path class="${CLASSES[id - 1]}" d="M0 0${d}"/>`
  }
  return out
}

// ---- shapes ----

type Tones = readonly [string, string, string]

/** A pointed Timurid dome, base at row y, swelling a little before it closes. */
function dome([lit, plain, shade]: Tones, cx: number, y: number, r: number, h: number) {
  for (let j = 0; j < h; j++) {
    const t = (j + 0.5) / h
    const w = Math.round(r * (1 - t ** 2.3) ** 0.6 * (1 + 0.1 * Math.sin(Math.min(1, t * 1.6) * Math.PI)))
    for (let i = -w; i <= w; i++) {
      const u = i / (w + 0.5)
      dot(u < -0.35 && u > -0.75 ? lit : u > 0.45 ? shade : plain, cx + i, y - 1 - j)
    }
  }
}
/** A pointed arch filled with c, standing on row y, half-width r. */
function arch(c: string, cx: number, y: number, r: number, h: number) {
  const spring = Math.max(1, h - Math.ceil(r * 1.3))
  for (let j = 0; j < h; j++) {
    const t = j < spring ? 0 : (j - spring + 0.5) / (h - spring)
    const w = Math.round(r * (1 - t ** 1.6))
    box(c, cx - w, y - 1 - j, 2 * w + 1, 1)
  }
}
const finial = (cx: number, y: number, h: number) => {
  box('go', cx, y - h, 1, h)
  if (h > 4) box('go', cx - 1, y - 2, 3, 2)
}
function slope(points: readonly number[], x: number) {
  let i = 2
  while (points[i]! < x) i += 2
  const t = (x - points[i - 2]!) / (points[i]! - points[i - 2]!)
  return points[i - 1]! + (points[i + 1]! - points[i - 1]!) * t
}

// ---- landmarks, each after its photographs ----

function mountains() {
  // The Chimgan range, white above, blue below.
  const far = [0, 214, 28, 206, 52, 210, 82, 198, 104, 203, 132, 190, 150, 196, 170, 182, 186, 191, 200, 178, 218, 190, 232, 183, 254, 196, 274, 187, 296, 201, 320, 196, 346, 207, 374, 201, 404, 211, 436, 206, 480, 215]
  const near = [0, 224, 40, 219, 80, 223, 120, 216, 176, 220, 214, 214, 262, 221, 310, 215, 360, 222, 420, 217, 480, 224]
  for (let x = 0; x < W; x++) {
    const y = Math.round(slope(far, x) + Math.sin(x * 1.7) * 0.9)
    const isLit = slope(far, x + 0.5) < slope(far, Math.max(0, x - 0.5)) || x === 0
    const snow = Math.max(0, 204 - y) * 0.55 + ((x * 7) % 5) - 1
    for (let j = y; j < GROUND; j++) dot(j - y < snow ? (isLit ? 'sn' : j % 2 ? 'm0' : 'sn') : isLit ? 'm0' : 'm1', x, j)
    box('m2', x, Math.round(slope(near, x) + Math.sin(x * 0.9) * 0.7), 1, 30)
  }
}

function farCity() {
  for (let x = -3; x < W; ) {
    const w = 8 + Math.floor(random() * 11)
    const h = 10 + Math.floor(random() * 15)
    box('c0', x, GROUND - h, w, h)
    x += w + Math.floor(random() * 2)
  }
  // Soviet panel blocks and newer offices.
  for (const [x, w, h, c] of [
    [2, 15, 29, 'c2'], [106, 15, 34, 'c1'], [122, 13, 40, 'c2'], [176, 16, 44, 'c1'],
    [306, 17, 36, 'c2'], [462, 16, 34, 'c1'],
  ] as const) {
    box(c, x, GROUND - h, w, h)
    for (let j = GROUND - h + 2; j < GROUND - 3; j += 3) for (let i = x + 2; i < x + w - 2; i += 3) pane(i, j, 2, 1)
  }
}

function minorMosque() {
  // Two white minarets: stepped foot, tapering shaft, corbelled lantern, small blue cap.
  for (const x of [13, 103]) {
    box('wh', x - 2, 172, 4, 70)
    box('ws', x + 1, 172, 1, 70)
    box('wm', x, 172, 1, 70)
    box('wh', x - 3, 205, 5, 37)
    box('ws', x + 1, 205, 2, 37)
    box('wm', x - 4, 230, 8, 12)
    box('ws', x + 2, 230, 2, 12)
    box('gy', x - 3, 204, 6, 1)
    box('gy', x - 2, 186, 4, 1)
    box('wm', x - 3, 171, 6, 2)
    box('wh', x - 4, 169, 8, 2)
    box('wh', x - 2, 163, 4, 6)
    box('dk', x - 1, 164, 1, 4)
    box('dk', x + 1, 164, 1, 4)
    box('wm', x - 3, 162, 6, 1)
    box('sb', x - 2, 160, 4, 2)
    box('sl', x - 1, 159, 2, 2)
    finial(x, 159, 3)
  }
  // The hall and its blue dome on a windowed drum.
  box('wm', 16, 222, 84, 20)
  box('wh', 16, 221, 84, 1)
  box('ws', 16, 223, 84, 1)
  box('wh', 70, 214, 27, 7)
  box('ws', 91, 214, 6, 7)
  box('wh', 72, 206, 23, 8)
  box('ws', 90, 206, 5, 8)
  for (let x = 74; x < 94; x += 3) box('dk', x, 208, 1, 4)
  box('gy', 72, 205, 23, 1)
  dome(['sl', 'sb', 'sd'], 83, 205, 11, 17)
  finial(83, 188, 7)
  // The side portal, then the great one.
  const portal = (x: number, w: number, top: number, r: number) => {
    const cx = x + (w >> 1)
    box('wh', x, top, w, GROUND - top)
    box('ws', x + w - 1, top, 1, GROUND - top)
    box('gy', x + 2, top + 2, w - 4, GROUND - top - 4)
    box('wm', x + 3, top + 3, w - 6, GROUND - top - 4)
    for (let i = x + 4; i < x + w - 4; i += 2) dot('sb', i, top + 4)
    for (let j = top + 6; j < GROUND - 8; j += 2) {
      dot('sb', x + 2, j)
      dot('sb', x + w - 3, j)
    }
    arch('gy', cx, GROUND, r + 1, GROUND - top - 7)
    arch('ws', cx, GROUND, r, GROUND - top - 8)
    // Honeycomb vaulting.
    for (let j = top + 10; j < GROUND - 14; j++)
      for (let i = cx - r; i <= cx + r; i++) if (cells[j * W + i] === ID['ws'] && (i + j) % 2) dot(j % 3 ? 'wh' : 'sl', i, j)
    arch('wo', cx, GROUND, 2, 9)
    box('go', cx, GROUND - 6, 1, 6)
  }
  portal(51, 17, 213, 5)
  portal(22, 25, 198, 8)
  for (const x of [19, 73, 80, 87, 94]) {
    arch('gy', x, 238, 2, 11)
    arch('dk', x, 238, 1, 8)
  }
  box('hr', 15, 240, 86, 2)
  box('bs', 15, 241, 86, 1)
}

function chorsu() {
  // A low tiled dome that comes down between white arches.
  const cx = 149
  const r = 37
  const h = 25
  for (let j = 0; j < h; j++) {
    const t = j / h
    const w = Math.round(r * (1 - t ** 1.55) ** 0.72)
    for (let i = -w; i <= w; i++) {
      const u = i / (w + 0.5)
      const bay = (Math.asin(u) / Math.PI) * 18
      const off = Math.abs(bay - Math.round(bay)) // 0 on a rib, 0.5 between ribs
      const join = Math.abs(bay / 2 - Math.round(bay / 2)) // 0 over an arch, 0.5 where two meet
      const plain = u < -0.3 && u > -0.8 ? 'tq' : u > 0.55 ? 'td' : 'tq'
      let c = off < 0.13 ? 'db' : off > 0.4 && j < h * 0.75 ? 'tl' : plain
      // The lace along the hem.
      const lace = 0.12 + join * 0.6
      if (t < lace) c = t > lace - 0.08 ? 'db' : join > 0.4 && j % 3 === 1 ? 'sb' : 'tl'
      dot(c, cx + i, GROUND - 8 - j)
    }
  }
  for (let i = -r - 1; i <= r + 1; i++) {
    const bay = (Math.asin(i / (r + 1.5)) / Math.PI) * 9
    const off = Math.abs(bay - Math.round(bay)) / 0.42
    const open = off < 1 ? Math.round(11 * Math.sqrt(1 - off * off)) : 0
    const x = cx + i
    box('wh', x, GROUND - open - 2, 1, open + 2)
    dot('ws', x, GROUND - open - 1)
    if (open) box('dk', x, GROUND - open, 1, open)
    if (open > 5) dot('dn', x, GROUND - 5)
    if (open > 7 && i % 2) box('dn', x, GROUND - open, 1, 2)
  }
  // The skylight's ring on its gilded truss.
  box('go', cx - 5, 208, 11, 2)
  for (let x = cx - 4; x < cx + 5; x += 2) dot('wo', x, 208)
  box('wm', cx - 7, 206, 15, 2)
  box('wh', cx - 6, 205, 13, 1)
  box('wh', cx - 3, 203, 7, 2)
  box('ws', cx + 2, 203, 2, 2)
}

const FONT: Record<string, string> = {
  H: '101101111101101', O: '111101101101111', T: '111010010010010', E: '111100110100111', L: '100100100100111',
  U: '101101101101111', Z: '111001010100111', B: '110101110101110', K: '101101110101101', I: '111010010010111',
  S: '111100111001111', A: '111101111101101', N: '110101101101101',
}

function hotelUzbekistan() {
  // An open book: the screen of small concrete frames folds in at the spine.
  const x0 = 194
  const wide = 67
  const top = (x: number) => 187 + Math.round(4 * (1 - ((x - x0 - 30) / 34) ** 2) - (x - x0) / 34)
  for (let i = 0; i < wide; i++) {
    const x = x0 + i
    const y = top(x)
    const isFold = Math.abs(i - 30) < 7
    const plain = isFold || i > 60 ? 'hs' : 'ho'
    box(plain, x, y, 1, GROUND - y)
    box('ho', x, y, 1, 1)
    box('hr', x, y + 2, 1, 1)
    box('hs', x, y + 3, 1, 1)
  }
  for (let i = 1; i < wide - 1; i += 3) {
    const y = top(x0 + i)
    for (let floor = 0; floor < 15; floor++) {
      const at = y + 5 + floor * 3
      if (at + 2 < 235) pane(x0 + i, at, 2, 2)
    }
  }
  // End wall, in shade.
  for (let i = 0; i < 9; i++) box(i ? 'hg' : 'hd', x0 + wide + i, top(x0 + wide) + (i >> 2), 1, GROUND)
  // Ground floor, with the arched canopy.
  box('ho', x0 - 1, 234, wide + 2, 2)
  box('dn', x0, 236, wide, 6)
  for (let x = x0; x < x0 + wide; x += 6) box('hr', x, 236, 1, 6)
  for (let x = x0 + 2; x < x0 + wide; x += 3) box('dk', x, 237, 1, 3)
  box('go', 214, 236, 20, 1)
  box('wo', 213, 237, 22, 1)
  for (const x of [214, 220, 227, 233]) box('wh', x, 238, 1, 4)
  // The rooftop sign.
  let x = x0 + 2
  for (const letter of 'HOTEL UZBEKISTAN') {
    const bits = FONT[letter]
    const y = top(x + 1) - 7
    if (bits) for (let k = 0; k < 15; k++) if (bits[k] === '1') dot('sg', x + (k % 3), y + Math.floor(k / 3))
    x += bits ? 4 : 2
  }
}

function timurMuseum() {
  const cx = 296
  // The ribbed mint dome and its spire.
  for (let j = 0; j < 15; j++) {
    const w = Math.round(14 * Math.sqrt(1 - ((j + 0.3) / 15) ** 2))
    for (let i = -w; i <= w; i++) {
      const rib = wrap((Math.asin(i / (w + 0.5)) / Math.PI) * 15 + 0.5, 1)
      dot(rib < 0.3 ? 'gd' : rib < 0.62 ? 'gm' : i > w * 0.5 ? 'gm' : 'gl', cx + i, 212 - j)
    }
  }
  finial(cx, 198, 9)
  // Round roof: merlons, white drum, carved cornice; its edge bows towards us.
  const r = 29
  for (let i = -r; i <= r; i++) {
    const bow = Math.round(2.4 * Math.sqrt(1 - (i / (r + 0.5)) ** 2))
    const x = cx + i
    const tone = i > r * 0.62 ? 'wm' : 'wh'
    const y = 212 + bow
    if (i % 3) dot(tone, x, y - 1)
    if (Math.abs(i) % 12 === 0) box('wh', x, y - 3, 1, 3)
    box(tone, x, y, 1, 5)
    box(i % 2 ? 'gy' : 'wm', x, y + 5, 1, 1)
    box(tone, x, y + 6, 1, 1)
    if (Math.abs(i) < r - 1) box('ws', x, y + 7, 1, 1)
    if (Math.abs(i) < r - 3) box(i > r * 0.5 ? 'bs' : 'bl', x, y + 8, 1, GROUND - y - 8)
  }
  // Lattice windows between slim columns.
  for (const [k, w] of [[0, 3], [-9, 2], [9, 2], [-17, 2], [17, 2], [-23, 1], [23, 1]] as const) {
    arch('wh', cx + k, 237, w + 1, 11)
    arch(k ? 'dk' : 'wo', cx + k, 237, w, 10)
    for (let j = 229; j < 237; j++) for (let i = -w; i <= w; i++) if ((i + j) % 2 && cells[j * W + cx + k + i] === ID['dk']) dot('dn', cx + k + i, j)
  }
  for (const k of [-27, -20, -13, -5, 5, 13, 20, 27]) {
    box('wh', cx + k, 222, 1, 16)
    box('wm', cx + k - 1, 222, 3, 1)
    box('wm', cx + k - 1, 237, 3, 1)
  }
  box('wm', cx - 30, 238, 61, 1)
  box('hg', cx - 31, 239, 63, 1)
  box('hd', cx - 32, 240, 65, 2)
}

function nestOne() {
  // 266 m, to the TV tower's scale: a slab with a shoulder on either side.
  const grid = (x: number, y: number, w: number, h: number, pitch: number) => {
    for (let j = y; j + 2 < y + h; j += 3) for (let i = x; i < x + w; i += pitch) pane(i, j, 1, 2)
  }
  // Neighbors: grey glass, white balconies, an oval tower.
  box('ng', 329, 178, 12, 64)
  box('nd', 337, 178, 4, 64)
  box('nm', 329, 177, 12, 1)
  grid(330, 180, 11, 60, 2)
  box('nl', 365, 182, 12, 60)
  box('ns', 374, 182, 3, 60)
  for (let y = 185; y < 240; y += 3) box('ns', 365, y, 12, 1)
  grid(366, 183, 9, 58, 2)
  for (let j = 0; j < 46; j++) {
    const w = j < 6 ? Math.round(6 * Math.sqrt(1 - ((6 - j) / 6.5) ** 2)) : 6
    box('ng', 384 - w, 196 + j, 2 * w, 1)
    box('nd', 384 + Math.round(w / 2), 196 + j, w - Math.round(w / 2), 1)
    if (j % 4 === 3) box('nm', 384 - w, 196 + j, 2 * w, 1)
  }

  box('nm', 339, 132, 7, 110)
  box('nt', 339, 132, 2, 110)
  box('nl', 339, 131, 7, 1)
  box('nm', 346, 117, 11, 125)
  box('nl', 346, 116, 11, 1)
  box('ns', 357, 137, 7, 105)
  box('nl', 357, 136, 7, 1)
  grid(342, 134, 4, 104, 2)
  grid(347, 119, 9, 119, 2)
  grid(358, 139, 6, 99, 2)
  for (const [x, y] of [[345, 118], [350, 118], [356, 118], [363, 138]] as const) box('nl', x, y, 1, 120)
  box('no', 353, 118, 1, 62)
  box('no', 341, 180, 22, 1)
  box('no', 346, 181, 1, 40)
  box('ns', 351, 104, 1, 12)
  box('ns', 350, 110, 3, 6)
  box('nd', 336, 236, 31, 6)
  box('nl', 336, 235, 31, 1)
  for (let x = 338; x < 366; x += 3) box('dk', x, 238, 1, 4)
}

function tvTower() {
  // 375 m: a lattice trunk between three white legs that meet under the pod.
  const cx = 410
  for (let y = 194; y < GROUND; y++) {
    box('sm', cx - 3, y, 7, 1)
    const k = wrap(y, 6)
    dot('sx', cx - 3 + k, y)
    dot('sx', cx + 3 - k, y)
    box('sx', cx + 3, y, 1, 1)
  }
  for (let y = 192; y < GROUND; y++) {
    const t = (y - 192) / (GROUND - 192)
    const out = Math.round(3 + t * 15)
    const w = 3 + Math.round(t * 1.6)
    box('st', cx - out - 1, y, w, 1)
    dot('sm', cx - out - 2 + w, y)
    box('sm', cx + out + 2 - w, y, w, 1)
    dot('sx', cx + out + 1, y)
  }
  box('sm', cx - 11, 217, 5, 1)
  box('sx', cx + 7, 217, 5, 1)
  // Shaft, tapering, with small aerials.
  for (let y = 138; y < 182; y++) {
    const w = y < 156 ? 1 : 2
    box('sm', cx - w, y, 2 * w + 1, 1)
    dot(y % 2 ? 'sx' : 'st', cx - w + wrap(y, 2 * w + 1), y)
    dot('sx', cx + w, y)
  }
  for (const y of [145, 153, 161, 168]) box('sx', cx - 4, y, 9, 1)
  // Pods: half-widths row by row.
  const pod = (y: number, rows: readonly (readonly [number, string])[]) =>
    rows.forEach(([w, c], j) => {
      box(c, cx - w, y + j, 2 * w + 1, 1)
      if (c === 'te') for (let i = -w + 1; i < w; i += 2) dot('dk', cx + i, y + j)
      if (c === 'st') box('sm', cx + Math.ceil(w * 0.4), y + j, w - Math.ceil(w * 0.4) + 1, 1)
    })
  pod(173, [[4, 'st'], [6, 'st'], [6, 'te'], [6, 'te'], [7, 'st'], [7, 'te'], [7, 'te'], [7, 'te'], [7, 'st'], [6, 'st'], [6, 'st'], [5, 'st'], [5, 'st'], [4, 'st'], [4, 'st'], [4, 'st'], [4, 'st'], [4, 'st'], [4, 'st'], [4, 'st']])
  pod(130, [[2, 'st'], [4, 'st'], [4, 'te'], [4, 'te'], [4, 'st'], [4, 'te'], [3, 'st'], [2, 'st']])
  // The white mast in shrinking segments.
  box('st', cx - 1, 112, 3, 21)
  box('sm', cx + 1, 112, 1, 21)
  box('st', cx, 78, 1, 34)
  box('sm', cx + 1, 92, 1, 20)
  for (const y of [126, 119, 112, 104, 97, 90]) box('sx', cx - 2, y, 5, 1)
  box('rd', cx, 65, 1, 13)
  box('rd', cx - 1, 83, 3, 2)
}

function hazratiImam() {
  const cx = 453
  for (const x of [431, 475]) {
    // Brick minaret: turquoise bands, open lantern, flared crown, small cap.
    box('br', x - 2, 196, 4, 46)
    box('bl', x - 2, 196, 1, 46)
    box('bs', x + 1, 196, 1, 46)
    box('br', x - 3, 220, 5, 22)
    box('bs', x + 1, 220, 2, 22)
    for (const y of [202, 211, 220, 230]) box('im', x - 2, y, 4, 1)
    box('bl', x - 3, 194, 6, 2)
    box('br', x - 2, 188, 4, 6)
    box('dn', x - 1, 189, 1, 4)
    box('dn', x + 1, 189, 1, 4)
    box('bl', x - 3, 187, 6, 1)
    box('bs', x - 2, 186, 4, 1)
    box('im', x - 2, 184, 4, 2)
    box('il', x - 1, 183, 2, 2)
    finial(x, 183, 3)
  }
  // Wings with carved wooden columns.
  box('br', 435, 226, 38, 16)
  box('bl', 435, 226, 38, 1)
  box('wo', 434, 228, 40, 2)
  box('dn', 436, 230, 36, 10)
  for (let x = 436; x < 473; x += 3) {
    box('wo', x, 230, 1, 11)
    dot('go', x, 230)
  }
  // Two mint domes on tiled drums.
  for (const x of [439, 467]) {
    box('bl', x - 5, 221, 11, 5)
    box('br', x + 2, 221, 4, 5)
    box('gy', x - 4, 217, 9, 4)
    for (let i = x - 4; i < x + 5; i += 2) dot('db', i, 219)
    box('wh', x - 4, 216, 9, 1)
    dome(['il', 'im', 'id'], x, 216, 5, 10)
    finial(x, 206, 5)
  }
  // The great portal.
  box('bl', cx - 10, 201, 21, 41)
  box('bs', cx + 9, 201, 2, 41)
  box('br', cx - 10, 201, 21, 1)
  for (const x of [cx - 8, cx + 6]) {
    box('gy', x, 204, 2, 34)
    for (let y = 205; y < 237; y += 4) {
      box('db', x, y, 2, 1)
      dot('hr', x + (y % 8 ? 0 : 1), y + 2)
    }
  }
  box('db', cx - 5, 204, 11, 3)
  for (let x = cx - 4; x < cx + 5; x += 2) dot('wh', x, 205)
  box('sd', cx - 5, 208, 11, 12)
  for (let y = 209; y < 219; y++) for (let x = cx - 5 + (y % 2); x < cx + 6; x += 2) dot('gy', x, y)
  arch('bl', cx, GROUND, 5, 33)
  arch('br', cx, GROUND, 4, 31)
  for (let y = 214; y < 224; y++) for (let x = cx - 3; x < cx + 4; x++) if ((x + y) % 2 && cells[y * W + x] === ID['br']) dot('bs', x, y)
  arch('bs', cx, GROUND, 3, 17)
  arch('dk', cx, GROUND, 1, 11)
  box('br', cx - 11, 239, 23, 3)
  box('dk', cx - 1, 238, 3, 4)
}

const LAMPS: (readonly [number, number])[] = []
function bank() {
  const tree = (x: number, r: number, y: number) => {
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        const e = i * i + j * j + random() * r
        if (e <= r * r + 1) dot(i + j < -r * 0.6 ? 't0' : i + j > r * 0.5 ? 't2' : 't1', x + i, y + j)
      }
    box('wo', x, y + r, 1, GROUND - y - r)
  }
  const poplar = (x: number, h: number) => {
    for (let j = 0; j < h; j++) {
      const w = j < h * 0.3 ? 1 : j < h - 3 ? 2 : 1
      for (let i = -w; i <= w; i++) dot(i < 0 ? 't0' : i > 0 && random() < 0.7 ? 't2' : 't1', x + i, GROUND - h + j)
    }
  }
  for (const x of [1, 6, 109, 190, 263, 328, 381, 389, 426, 479]) tree(x, 4 + Math.floor(random() * 2), 234 + Math.floor(random() * 2))
  for (const x of [4, 187, 266, 332, 423]) poplar(x, 17 + Math.floor(random() * 6))
  for (let x = 0; x < W; x++) {
    const h = Math.floor(random() * 2)
    box('t1', x, GROUND - h, 1, h + 1)
  }
  // The embankment: walk, balustrade, stone wall.
  box('g0', 0, 242, W, 2)
  box('g1', 0, 244, W, 1)
  box('g2', 0, 245, W, 6)
  for (let y = 245; y < 251; y += 2) for (let x = y % 4 ? 0 : 5; x < W; x += 10) box('g1', x, y, 9, 1)
  for (let x = 17; x < W; x += 37) {
    box('po', x, 232, 1, 11)
    box('po', x - 1, 231, 3, 1)
    LAMPS.push([x, 230])
  }
}

/** Rows of a disc: [half-width] for each row from -r to r. */
const disc = (cx: number, cy: number, r: number) => {
  let d = ''
  for (let j = -r; j <= r; j++) {
    const w = Math.round(Math.sqrt(r * r + r * 0.8 - j * j))
    d += `M${cx - w} ${cy + j}h${2 * w + 1}v1h-${2 * w + 1}z`
  }
  return d
}

/** Snow on every ledge open to the sky, deeper where it is flat: [thin, thick]. */
function snowOn(front: Uint8Array, back: Uint8Array) {
  const out = ['', '']
  const isEdge = (grid: Uint8Array, at: number) => grid[at] !== 0 && grid[at] !== ID.sg && grid[at - W] === 0 && !(grid === back && front[at])
  for (const grid of [back, front])
    for (let y = 1; y < GROUND; y++) {
      let start = -1
      for (let x = 0; x <= W; x++) {
        const isOn = x < W && isEdge(grid, y * W + x)
        if (isOn && start < 0) start = x
        if (!isOn && start >= 0) {
          const w = x - start
          // Spires and finials stay bare.
          if (w > 1) out[0] += `M${start} ${y}h${w}v1h-${w}z`
          if (w > 2) out[1] += `M${start} ${y - 1}h${w}v${w > 4 ? 4 : 3}h-${w}z`
          start = -1
        }
      }
    }
  return out
}

const [RANGE, CITY, MIRROR, SNOWCAPS] = (() => {
  mountains()
  const range = paths(cells, W, H)
  cells = new Uint8Array(W * H)
  farCity()
  const back = cells
  cells = new Uint8Array(W * H)
  hazratiImam()
  nestOne()
  tvTower()
  hotelUzbekistan()
  timurMuseum()
  chorsu()
  minorMosque()
  bank()
  const caps = snowOn(cells, back)
  cells = cells.map((id, i) => id || back[i]!)
  // The river shows every second row, upside down, blurred to pairs and nudged by the current.
  const deep = H - WATER
  const river = new Uint8Array(W * deep)
  for (let y = 0; y < deep; y++) {
    const from = (WATER - 1 - y * 2) * W
    const nudge = [0, 1, 0, -1, 1, 0, -1][y % 7]! * (y > 24 ? 2 : 1)
    for (let x = 0; x < W; x++) {
      const at = (x & ~1) + nudge
      if (at >= 0 && at < W) river[y * W + x] = cells[from + at]!
    }
  }
  return [range, paths(cells, W, H), paths(river, W, deep), caps]
})()

const LAMP_HEADS = LAMPS.map(([x, y]) => `M${x - 1} ${y - 1}h3v2h-3z`).join('')
const LAMP_GLOW = [6, 3].map(r => LAMPS.map(([x, y]) => disc(x, y, r)).join(''))

const STARS = [0, 1, 2].map(k => {
  let d = ''
  for (let i = 0; i < (k === 2 ? 12 : 50); i++) {
    const x = Math.floor(random() * W)
    const y = Math.floor(random() ** 1.3 * 200)
    // The brightest are small crosses.
    d += k === 2 ? `M${x} ${y}h1v1h1v1h-1v1h-1v-1h-1v-1h1z` : `M${x} ${y}h1v1h-1z`
  }
  return d
})
const RIPPLES = [0, 1].map(() => {
  let d = ''
  for (let i = 0; i < 38; i++) {
    const y = WATER + 1 + Math.floor(random() ** 1.2 * 47)
    const w = Math.round(4 + (y - WATER) * 0.25 + random() * 6)
    d += `M${Math.floor(random() * (W - 10))} ${y}h${w}v1h-${w}z`
  }
  return d
})
// Clouds: heaps of discs on a flat base, [x, radius] each; the lower part is shaded.
const CLOUDS = [
  [[8, 5], [17, 9], [30, 12], [44, 8], [54, 5]],
  [[6, 4], [15, 7], [26, 6], [36, 4]],
  [[5, 4], [14, 8], [25, 5], [33, 6], [43, 4]],
].map(heap => {
  let body = ''
  let belly = ''
  for (let j = 0; j < 22; j++) {
    let start = -1
    for (let x = 0; x <= 64; x++) {
      const isIn = heap.some(([cx, r]) => (x - cx!) ** 2 + ((j - 1) * 1.15) ** 2 <= r! * r! + 1)
      if (isIn && start < 0) start = x
      if (!isIn && start >= 0) {
        const run = `M${start} ${-j}h${x - start}v1h-${x - start}z`
        body += run
        if (j < 3) belly += j < 2 ? run : `M${start + 3} ${-j}h${Math.max(1, (x - start) >> 1)}v1h-${Math.max(1, (x - start) >> 1)}z`
        start = -1
      }
    }
  }
  return [body, belly] as const
})

// ---- weather ----

// More clouds come in as the sky fills: [shape, height, place along the drift].
const PUFFS = [[0, 52, 0], [1, 96, 310], [2, 74, 620], [1, 40, 150], [0, 84, 470], [2, 58, 780], [0, 34, 240], [2, 104, 700]] as const

// Overcast: three lumpy sheets, each drawn twice over so it can drift without a seam.
const DECKS = [58, 36, 14].map(base => {
  const lumps = Array.from({ length: 15 }, (_, i) => [i * 32 + random() * 20, 10 + random() * 16] as const)
  const steps: [number, number][] = []
  for (let x = 0; x < W; x += 2) {
    let deep = 9
    for (const [cx, r] of lumps) {
      const dx = Math.abs(x - cx)
      const rest = r * r - Math.min(dx, W - dx) ** 2 * 0.6
      if (rest > 0) deep = Math.max(deep, Math.sqrt(rest))
    }
    const y = base + Math.round(deep)
    if (y !== steps[steps.length - 1]?.[1]) steps.push([x, y])
  }
  return 'M0 0' + [0, W].map(shift => steps.map(([x, y]) => `H${x + shift}V${y}`).join('')).join('') + `H${2 * W}V0z`
})

// Drops and flakes, as places in the picture and one picture's width to its left.
const FALL = Array.from({ length: 260 }, () => [Math.floor(random() * 2 * W) - W / 2, Math.floor(random() * H)] as const)

/**
 * A sheet of falling things that moves by (lean, H) and starts over. Each is
 * drawn a second time, one move earlier, so nothing jumps.
 */
function falling(from: number, count: number, lean: number, shape: (x: number, y: number) => string) {
  let d = ''
  for (const [x, y] of FALL.slice(from, from + count))
    for (const [i, j] of [[x, y], [x - lean, y - H]] as const) if (i > -W / 2 && i < W * 1.5) d += shape(i, j)
  return d
}

const SPLASHES = [0, 1].map(() => {
  let d = ''
  for (let i = 0; i < 34; i++) {
    const x = Math.floor(random() * W)
    const y = WATER + 2 + Math.floor(random() * 45)
    d += `M${x} ${y}h4v1h-4zM${x + 1} ${y - 1}h2v1h-2z`
  }
  return d
})

// Banks of fog, thicker towards the ground: [height, opacity].
const FOG = ([[96, 0.16], [138, 0.2], [176, 0.24], [208, 0.28]] as const).map(([y, opacity]) => {
  let d = ''
  for (let j = 0; j < 4; j++) for (let x = 0; x < 2 * W; x += 60) d += `M${x + ((j * 23 + y) % 40)} ${y - 1 - j * 2}h${44 - j * 11}v2h-${44 - j * 11}z`
  return [`M0 ${y}H${2 * W}V${GROUND + 10}H0z${d}`, opacity] as const
})
// How far each part of the city sinks into fog.
const DISTANCE: Record<string, number> = { m: 0.96, c: 0.8, n: 0.45, s: 0.35, t: 0.2 }
// How white each class turns under lying snow.
const WHITENS: Record<string, number> = { m0: 0.6, m1: 0.4, m2: 0.55, t0: 0.85, t1: 0.4, t2: 0.2, g0: 0.9, g1: 0.35 }

/** A color as it looks without the sun. */
const dulled = (c: Rgb, amount: number, shade: number): Rgb => {
  const l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) * shade
  return mix(c, [l * 0.95, l, l * 1.06], amount)
}

// ---- one moment ----

const CSS = `
.star{fill:#fff;animation:tw 7s steps(4) infinite alternate}
.rip{animation:rip 12s steps(6) infinite alternate}
.cl{animation:cl 900s steps(560) infinite}
.fly{animation:fly 150s steps(560) infinite}
.f1{animation:fl 1.4s step-end infinite}
.f2{opacity:0;animation:fl 1.4s step-end infinite reverse}
.dk0{animation:dk 1400s steps(960) infinite}
.fall{animation:fall 1s infinite}
.sp{animation:fl 1.6s step-end infinite}
.zap{opacity:0;animation:zap 23s linear infinite}
.back{animation-direction:reverse}
.bea{animation:bea 4s steps(4) infinite alternate}
@keyframes tw{from{opacity:.4}to{opacity:1}}
@keyframes rip{from{transform:translateX(-4px);opacity:.3}to{transform:translateX(4px);opacity:.9}}
@keyframes cl{from{transform:translateX(-70px)}to{transform:translateX(490px)}}
@keyframes fly{from{transform:translateX(-40px)}to{transform:translateX(520px)}}
@keyframes fl{0%{opacity:1}50%{opacity:0}100%{opacity:1}}
@keyframes fall{to{transform:translate(var(--x),300px)}}
@keyframes dk{from{transform:translateX(-480px)}to{transform:none}}
@keyframes zap{0%,96%{opacity:0}97.5%{opacity:1}100%{opacity:0}}
@keyframes bea{from{opacity:.25}to{opacity:1}}
`

const HORIZON = 219
// Sun and moon share one map of the sky, looking south.
const place = (spot: Spot) =>
  [
    Math.round(240 + spot.azimuth * 1.62),
    Math.round(HORIZON - (spot.altitude > 0 ? 190 * sin(spot.altitude) ** 0.8 : spot.altitude * 5)),
  ] as const

const MOON_R = 9
// The dark seas, as [x, y, width] on the disc.
const SEAS = [[-4, -4, 3], [-5, -3, 4], [-5, -2, 3], [1, -4, 3], [2, -3, 3], [-3, 1, 2], [4, 0, 2], [3, 1, 3], [-1, 4, 3]] as const

/** The lit cells of the moon: its bright edge faces the sun, as it does in the sky. */
function moonPaths(elongation: number, tilt: number) {
  const ux = Math.sin(tilt)
  const uy = -Math.cos(tilt)
  const edge = Math.cos(elongation)
  const r = MOON_R + 0.4
  const isLit = (x: number, y: number) => {
    const across = -x * uy + y * ux
    const rest = r * r - across * across
    return rest >= 0 && x * x + y * y <= r * r && x * ux + y * uy >= edge * Math.sqrt(rest)
  }
  let lit = ''
  let seas = ''
  for (let y = -MOON_R; y <= MOON_R; y++) {
    let start = 99
    for (let x = -MOON_R; x <= MOON_R + 1; x++) {
      const on = isLit(x, y)
      if (on && start === 99) start = x
      if (!on && start !== 99) {
        lit += `M${start} ${y}h${x - start}v1h-${x - start}z`
        start = 99
      }
    }
  }
  for (const [x, y, w] of SEAS) for (let i = x; i < x + w; i++) if (isLit(i, y)) seas += `M${i} ${y}h1v1h-1z`
  return [lit, seas] as const
}

/** A gradient in flat bands, each edge broken up by three dithered rows. */
function bands(y0: number, y1: number, count: number, colorAt: (t: number) => Rgb) {
  let out = ''
  for (let i = 0; i < count; i++) {
    const y = Math.round(y0 + ((y1 - y0) * i) / count)
    const color = hex(colorAt((i + 0.5) / count))
    out += `<path fill="${color}" d="M0 ${y}H${W}V${y1}H0z"/>`
    if (i) out += `<g stroke="${color}"><path stroke-dasharray="1 3" d="M0 ${y - 2.5}H${W}"/><path stroke-dasharray="1 1" d="M1 ${y - 1.5}H${W}"/><path stroke-dasharray="3 1" d="M2 ${y - 0.5}H${W}M0 ${y - 0.5}h1"/></g>`
  }
  return out
}

export function sceneAt(ms: number, weather: Weather = FAIR): string {
  const { rain, snow, fog, isStorm, cover } = weather
  const sky = skyAt(ms)
  // Under thick cloud the light turns grey and the sun, moon and stars go.
  const falls = Math.max(rain, snow)
  const grey = falls > 0 || fog > 0 ? 1 : ramp(weather.clouds, 0.5, 0.95)
  const shade = 1 - grey * 0.1 - rain * 0.15 - (isStorm ? 0.2 : 0)
  const open = 1 - ramp(grey, 0.2, 0.8)
  const dark = 1 - ramp(sky.altitude, -7, 1)
  // A night sky keeps its blue and takes some of the city's glow.
  const [top, mid, low, tint, cloud] = lightAt(sky).map(c =>
    mix(dulled(c, grey * (0.85 - dark * 0.45), shade), [104, 108, 150], grey * dark * 0.16),
  ) as [Rgb, Rgb, Rgb, Rgb, Rgb]
  const clock = wrap(ms / 3_600_000 + 5, 24)
  const skyColor = (t: number) => (t < 0.55 ? mix(top, mid, t / 0.55) : mix(mid, low, (t - 0.55) / 0.45))

  // Lights come on through dusk; households go to bed from 22:30 and rise from 5:30.
  const hours = clock < 12 ? clock + 24 : clock
  const bed = [22.5, 23.5, 25, 99]
  const rise = [29.5, 30, 30.5, 99]
  const warm = rgb('#ffd08a')
  const glass = rgb('#5b7c97').map((v, i) => (v * tint[i]!) / 255) as unknown as Rgb

  let css = CSS
  for (const name in PAINT) {
    const [day, haze, flood] = PAINT[name]!
    const base = rgb(day)
    let c: Rgb = [(base[0] * tint[0]) / 255, (base[1] * tint[1]) / 255, (base[2] * tint[2]) / 255]
    const white = (WHITENS[name] ?? 0) * cover
    if (white) c = mix(c, tint, white)
    c = mix(c, low, haze + (1 - haze) * fog * (DISTANCE[name[0]!] ?? 0.15))
    if (flood) c = mix(c, rgb(flood), dark * 0.7)
    css += `.${name}{fill:${hex(c)}}`
  }
  for (let i = 0; i < 4; i++) {
    const asleep = ramp(hours, bed[i]!, bed[i]! + 0.7) * (1 - ramp(hours, rise[i]!, rise[i]! + 0.5))
    css += `.w${i}{fill:${hex(mix(glass, warm, dark * (0.92 - i * 0.1) * (1 - asleep * 0.88)))}}`
  }
  // Each redraw picks the motion up where the last one left it.
  const s = ms / 1000
  const at = (period: number, shift = 0) => `style="animation-delay:-${wrap(s + shift, period).toFixed(1)}s"`

  const [sunX, sunY] = place(sky)
  const near = 1 - ramp(Math.abs(sky.altitude + 1), 3, 15)
  const sunColor = mix(rgb(sky.isMorning ? '#ffb08a' : '#ff8a45'), rgb('#fff6d8'), ramp(sky.altitude, 0, 16))
  const sunGlow = ramp(sky.altitude, -9, 0)

  // By day the moon is a pale shape on the blue, as it is outside.
  const { moon } = sky
  const [moonX, moonY] = place(moon)
  const behindMoon = skyColor(Math.min(1, Math.max(0, moonY / 240)))
  const moonColor = mix(mix(rgb('#f0b878'), rgb('#f6f3e4'), ramp(moon.altitude, 0, 14)), behindMoon, 0.5 * (1 - dark))
  const [moonLit, moonSeas] = moonPaths(moon.elongation, moon.tilt)
  const moonFull = (1 - Math.cos(moon.elongation)) / 2

  const starsOn = (1 - ramp(sky.altitude, -14, -5)) * open
  const isNight = sky.altitude < -4
  const glintX = isNight ? moonX : sunX
  const glintOn =
    open * (isNight ? dark * moonFull * 0.6 * ramp(moon.altitude, 0, 4) : ramp(sky.altitude, -1, 2) * (0.35 + near * 0.5))

  let glint = ''
  if (glintOn > 0.01) {
    for (let y = WATER + 1, i = 0; y < H; y += 2, i++) {
      const w = Math.round(5 + ((i * 37) % 9) + (y - WATER) * 0.16)
      glint += `M${glintX - (w >> 1) + ((i * 13) % 7) - 3} ${y}h${w}v1h-${w}z`
    }
  }

  const belly = hex(mix(cloud, mid, 0.45))
  const drift = weather.wind < 0 ? ' back' : ''
  // Single clouds belong to a fair sky; they go as it closes over.
  const puffsOn = 1 - ramp(grey, 0.1, 0.6)
  const clouds = PUFFS.slice(0, puffsOn > 0 ? Math.round(weather.clouds * 10) : 0)
    .map(([shape, y, place]) => {
      const [body, under] = CLOUDS[shape]!
      return `<g class="cl${drift}" ${at(900, place)}><g transform="translate(0 ${y})"><path fill="${hex(cloud)}" d="${body}"/><path fill="${belly}" d="${under}"/></g></g>`
    })
    .join('')
  const decks = DECKS.map(
    (d, i) => `<path class="dk0${drift}" ${at(1400, i * 500)} fill="${hex(mix(mix(cloud, mid, 0.55), top, 0.25 + i * 0.25))}" d="${d}"/>`,
  ).join('')

  // Drops lean with the wind, a cell or two over their length, and fall along that line.
  const sheet = (seconds: number, steps: number, lean: number, look: string, d: string) =>
    `<path class="fall" style="--x:${lean}px;animation-duration:${seconds}s;animation-timing-function:steps(${steps});animation-delay:-${wrap(s, seconds).toFixed(1)}s" ${look} d="${d}"/>`
  const bend = Math.round(weather.wind * 2)
  const drop = (long: number) => (x: number, y: number) => `M${x} ${y}h1v${long}h-1zM${x + bend} ${y + long}h1v${long}h-1z`
  const flake = (size: number) => (x: number, y: number) => `M${x} ${y}h${size}v${size}h-${size}z`
  const wet = `fill="${hex(mix(low, [225, 238, 255], 0.55))}"`
  const pale = `fill="${hex(mix(tint, [255, 255, 255], 0.7))}"`
  const gust = Math.round(weather.wind * 160)
  let weatherFront = ''
  if (fog) {
    const mist = hex(mix(low, [255, 255, 255], 0.12 * (1 - dark)))
    weatherFront += FOG.map(([d, opacity], i) => `<path class="dk0${drift}" ${at(1400, i * 430)} fill="${mist}" opacity="${opacity}" d="${d}"/>`).join('')
  }
  if (rain) {
    const many = Math.round(40 + rain * 80)
    weatherFront +=
      sheet(1.5, 36, (bend * H) / 3, `${wet} opacity=".42"`, falling(0, many, (bend * H) / 3, drop(3))) +
      sheet(1.1, 27, (bend * H) / 5, `${wet} opacity=".62"`, falling(120, many * 0.7, (bend * H) / 5, drop(5))) +
      SPLASHES.map((d, i) => `<path class="sp" style="animation-delay:-${i * 0.8}s" ${wet} opacity=".4" d="${d}"/>`).join('')
  }
  if (snow) {
    const many = Math.round(40 + snow * 90)
    weatherFront +=
      sheet(26, 300, gust, `${pale} opacity=".65"`, falling(0, many, gust, flake(1))) +
      sheet(17, 300, gust, `${pale} opacity=".9"`, falling(130, many * 0.6, gust, flake(2)))
  }
  const lightning = isStorm
    ? `<g class="zap" ${at(23)}><path fill="#dfe6ff" opacity=".14" d="M0 0H${W}V${WATER}H0z"/><path fill="#f4f1ff" d="M150 74h3v14h-3zM146 88h5v3h-5zM144 91h3v15h-3zM147 106h7v3h-7zM152 109h3v18h-3zM148 127h5v3h-5zM146 130h2v20h-2zM138 106h7v2h-7zM135 108h3v12h-3z"/></g>`
    : ''
  const caps = cover
    ? `<g fill="${hex(mix(mix(tint, [255, 255, 255], 0.35), low, 0.05 + fog * 0.2))}"><path opacity="${(0.5 + cover * 0.5).toFixed(2)}" d="${SNOWCAPS[0]}"/>${cover > 0.4 ? `<path opacity="${cover.toFixed(2)}" d="${SNOWCAPS[1]}"/>` : ''}</g>`
    : ''
  // Storks in two poses: wings up, wings down.
  const stork = (x: number, y: number) =>
    `<g transform="translate(${x} ${y})"><path class="f1" ${at(1.4, x)} d="M-4 -3h2v1h1v1h1v1h2v-1h1v-1h1v-1h2v1h-1v1h-1v1h-1v1h-5v-1h-1v-1h-1v-1h-1z"/><path class="f2" ${at(1.4, x)} d="M-3 0h7v1h1v1h-2v-1h-5v1h-2v-1h1z"/></g>`

  const sea = mix(top, rgb('#1d5560'), 0.3)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges"><style>${css}</style>
${bands(0, 240, 20, skyColor)}
${starsOn > 0 ? `<g opacity="${starsOn.toFixed(2)}">${STARS.map((d, i) => `<path class="star" ${at(14, i * 5)} fill-opacity="${[0.45, 0.8, 1][i]}" d="${d}"/>`).join('')}</g>` : ''}
${sunGlow * open > 0 ? `<g fill="${hex(sunColor)}" opacity="${(open * sunGlow * (0.1 + near * 0.06)).toFixed(3)}">${[62, 44, 30, 20].map(r => `<path d="${disc(sunX, sunY, Math.round(r * (0.7 + near * 0.5)))}"/>`).join('')}</g>` : ''}
${sky.altitude > -3 && open > 0 ? `<g opacity="${open.toFixed(2)}"><path fill="${hex(sunColor)}" d="${disc(sunX, sunY, 10 + Math.round(near * 2))}"/><path fill="${hex(mix(sunColor, [255, 255, 255], 0.6))}" d="${disc(sunX, sunY, 8 + Math.round(near * 2))}"/></g>` : ''}
${moon.altitude > -4 && moonLit && open > 0 ? `<g opacity="${open.toFixed(2)}"><g class="moon" transform="translate(${moonX} ${moonY})">${dark > 0.3 ? `<g fill="#dfe8ff" opacity="${(dark * moonFull * 0.07).toFixed(3)}">${[34, 24, 16].map(r => `<path d="${disc(0, 0, r)}"/>`).join('')}</g><path fill="${hex(mix(behindMoon, rgb('#aebbe0'), 0.13 * dark))}" d="${disc(0, 0, MOON_R)}"/>` : ''}<path fill="${hex(moonColor)}" d="${moonLit}"/><path fill="${hex(mix(moonColor, rgb('#8d93ad'), 0.35))}" d="${moonSeas}"/></g></g>` : ''}
<g opacity="${((0.5 + 0.35 * (1 - dark)) * puffsOn).toFixed(2)}">${clouds}</g>
${grey > 0 ? `<g opacity="${grey.toFixed(2)}">${decks}</g>` : ''}${lightning}
${sky.altitude > 1 && !falls && !fog ? `<g class="fly" fill="${hex(mix(tint, rgb('#3b4654'), 0.75))}" ${at(150)}>${stork(0, 118)}${stork(-14, 125)}${stork(-13, 110)}</g>` : ''}
${RANGE}
${CITY}
${caps}
${dark > 0 ? `<g opacity="${dark.toFixed(2)}"><path class="bea" ${at(8)} fill="#ff5a4a" d="M409 63h3v3h-3z"/><g fill="#ffcf8a" opacity=".16">${LAMP_GLOW.map(d => `<path d="${d}"/>`).join('')}</g><path fill="#fff0c8" d="${LAMP_HEADS}"/></g>` : ''}
${bands(WATER, H, 6, t => mix(mix(low, sea, 0.45 + t * 0.5), [0, 0, 0], t * 0.12))}
<g opacity=".42" transform="translate(0 ${WATER})">${MIRROR}</g>
${glint ? `<path fill="${isNight ? '#e8ecff' : hex(sunColor)}" opacity="${glintOn.toFixed(2)}" d="${glint}"/>` : ''}
${RIPPLES.map((d, i) => `<path class="rip" ${at(24, i * 11)} fill="${hex(mix(low, [255, 255, 255], 0.25))}" fill-opacity=".35" d="${d}"/>`).join('')}
${weatherFront}
</svg>`
}
