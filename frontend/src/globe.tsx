import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { geoCentroid, geoCircle, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { GeoSphere } from 'd3-geo'
import type { MultiPolygon, Polygon, Feature } from 'geojson'
import type { GeometryCollection, Topology } from 'topojson-specification'
import { numericToAlpha2 } from 'i18n-iso-countries'
import atlas from 'world-atlas/countries-50m.json'
import { LocateFixed, Minus, Plus } from 'lucide-react'
import { earthVector, SatelliteEarth } from './satellite-earth'

const sphere: GeoSphere = { type: 'Sphere' }
const grid = geoGraticule10()
const englishNames = new Intl.DisplayNames('en', { type: 'region' })
const chineseNames = new Intl.DisplayNames('zh-CN', { type: 'region' })
type Shape = Feature<Polygon | MultiPolygon, { name: string }>

const topology = atlas as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>
export const regions = feature(topology, topology.objects.countries).features
  .filter(shape => shape.geometry.type === 'Polygon' || shape.geometry.type === 'MultiPolygon')
  .map(shape => {
    const boundary = shape as Shape
    const code = numericToAlpha2(String(shape.id ?? '')) ?? ({ Kosovo: 'XK' } as Record<string, string>)[shape.properties.name]
    return {
      country: code ? { code, name: englishNames.of(code) ?? shape.properties.name, label: chineseNames.of(code) ?? shape.properties.name } : undefined,
      shape: boundary,
    }
  })
export type Country = NonNullable<typeof regions[number]['country']>

// Approximate the anti-solar point in geographic coordinates for the live terminator.
export function nightCenter(now: Date): [number, number] {
  const rad = Math.PI / 180
  const day = now.getTime() / 86400000 - 10957.5
  const g = (357.529 + 0.98560028 * day) * rad
  const longitude = (280.459 + 0.98564736 * day + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad
  const tilt = (23.439 - 0.00000036 * day) * rad
  const rightAscension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude)) / rad
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude)) / rad
  const sidereal = 280.46061837 + 360.98564736629 * day
  return [((rightAscension - sidereal) % 360 + 360) % 360 - 180, -declination]
}

export function isHighlighted(regionCode: string | undefined, selectedCode: string | undefined) {
  return Boolean(regionCode && (regionCode === selectedCode || (selectedCode === 'CN' && regionCode === 'TW')))
}

const initial: [number, number] = [-56, -25]
const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)

export function Globe({ selected, onSelect, recenter }: { selected: Country | null; onSelect: (country: Country) => void; recenter: number }) {
  const [now, setNow] = useState(() => new Date())
  const [rotation, setRotation] = useState<[number, number]>(initial)
  const [zoom, setZoom] = useState(1)
  const [satelliteReady, setSatelliteReady] = useState(false)
  const drag = useRef<{ x: number; y: number; rotation: [number, number]; moved: boolean; code?: string } | null>(null)
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 45000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!recenter || !selected) return
    const match = regions.find(region => region.country?.code === selected.code)
    if (match) {
      const [longitude, latitude] = geoCentroid(match.shape)
      setRotation([-longitude, clamp(-latitude, -85, 85)])
    }
  }, [recenter])

  const render = useMemo(() => {
    const radius = 214 * zoom
    const projection = geoOrthographic().scale(radius).translate([250, 241]).rotate(rotation)
    const path = geoPath(projection).digits(1)
    const coordinates = (x: number, y: number) => earthVector(projection.invert!([x, y])!)
    const axes = { center: coordinates(250, 241), east: coordinates(250 + radius, 241),
      north: coordinates(250, 241 - radius), radius }
    return { circle: path(sphere), grid: path(grid), path, axes }
  }, [rotation, zoom])
  const darkPoint = useMemo(() => nightCenter(now), [now])
  const night = useMemo(() => geoCircle().center(darkPoint).radius(90).precision(2)(), [darkPoint])
  const sun = useMemo(() => earthVector([darkPoint[0] + 180, -darkPoint[1]]), [darkPoint])

  function pointerDown(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || !event.isPrimary) return
    const code = (event.target as SVGElement).closest('[data-country]')?.getAttribute('data-country') ?? undefined
    drag.current = { x: event.clientX, y: event.clientY, rotation, moved: false, code }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function pointerMove(event: PointerEvent<SVGSVGElement>) {
    if (!drag.current || !event.isPrimary) return
    const { x, y, rotation: before } = drag.current
    const dx = event.clientX - x
    const dy = event.clientY - y
    if (Math.hypot(dx, dy) < 4 && !drag.current.moved) return
    drag.current.moved = true
    const scale = 190 / event.currentTarget.getBoundingClientRect().width / zoom
    setRotation([before[0] + dx * scale, clamp(before[1] - dy * scale, -89, 89)])
  }
  function pointerUp() {
    const value = drag.current
    drag.current = null
    const country = value && !value.moved ? regions.find(r => r.country?.code === value.code)?.country : undefined
    if (country) onSelect(country)
  }

  return <div className="globe-visual">
    <div className={satelliteReady ? "globe-surface satellite-ready" : "globe-surface"}>
    <SatelliteEarth view={{ ...render.axes, sun }} onReady={setSatelliteReady}/>
    <svg className="world-globe" viewBox="0 0 500 480" role="group" aria-label="实时昼夜地球，使用方向键旋转，或用旁边的国家搜索"
      tabIndex={0} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={() => { drag.current = null }}
      onKeyDown={e => {
        const delta = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]
        if (!delta) return
        e.preventDefault()
        setRotation([rotation[0] + delta[0], clamp(rotation[1] + delta[1], -89, 89)])
      }}>
      <defs>
        <radialGradient id="orb-ocean" cx="34%" cy="24%" r="78%">
          <stop stopColor="#386d9d"/><stop offset=".64" stopColor="#154771"/><stop offset="1" stopColor="#092644"/>
        </radialGradient>
        <radialGradient id="orb-shine" cx="29%" cy="25%" r="75%">
          <stop stopColor="#e3f8ff" stopOpacity=".18"/><stop offset=".64" stopColor="#91dfff" stopOpacity="0"/><stop offset="1" stopColor="#68ddfc" stopOpacity=".25"/>
        </radialGradient>
      </defs>
      <path d={render.circle ?? undefined} className="planet-rim globe-vector-fill" fill="url(#orb-ocean)"/>
      <path d={render.grid ?? undefined} className="globe-vector-fill" fill="none" stroke="#82bddd" strokeOpacity=".20" pointerEvents="none"/>
      {regions.map(({ shape, country }, i) => <path className={'planet-country' + (isHighlighted(country?.code, selected?.code) ? ' chosen' : '')}
        key={i} d={render.path(shape) ?? undefined} data-country={country?.code}>
        {country && <title>{country.label} · {country.name}</title>}
      </path>)}
      <path d={render.path(night) ?? undefined} className="planet-night globe-vector-fill" pointerEvents="none"/>
      <path d={render.circle ?? undefined} className="globe-vector-fill" fill="url(#orb-shine)" pointerEvents="none"/>
    </svg>
    </div>
    <div className="globe-controls">
      <button className="icon-button" aria-label="放大地球" onClick={() => setZoom(clamp(zoom + .16, 1, 2.12))}><Plus size={19}/></button>
      <button className="icon-button" aria-label="缩小地球" onClick={() => setZoom(clamp(zoom - .16, 1, 2.12))}><Minus size={19}/></button>
      <button className="icon-button" aria-label="重置地球视角" onClick={() => {setRotation(initial); setZoom(1)}}><LocateFixed size={19}/></button>
    </div>
    <div className="globe-legend"><span><i/>白天</span><span><i/>夜晚</span><time dateTime={now.toISOString()}>{new Intl.DateTimeFormat('zh-CN', { timeStyle: 'short', timeZone: 'UTC' }).format(now)} UTC</time></div>
  </div>
}
