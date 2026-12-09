import { useEffect, useRef, useState } from 'react'
import dayUrl from './earth-blue-marble.jpg'
import nightUrl from './earth-night.jpg'

type Vector = [number, number, number]
export type EarthView = { east: Vector; north: Vector; center: Vector; sun: Vector; radius: number }
export function earthVector([longitude, latitude]: [number, number]): Vector {
  const lon = longitude * Math.PI / 180
  const lat = latitude * Math.PI / 180
  return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)]
}

const vertexSource = `
  attribute vec2 position;
  void main() { gl_Position = vec4(position, 0.0, 1.0); }
`

const fragmentSource = `
  precision highp float;
  uniform vec2 size;
  uniform vec3 east, north, center, sun;
  uniform float radius;
  uniform sampler2D daylight, nighttime;

  void main() {
    vec2 plane = (gl_FragCoord.xy / size * vec2(500.0, 480.0) - vec2(250.0, 239.0)) / radius;
    float distance = length(plane);
    vec3 haloColor = vec3(.27, .62, 1.0);
    float halo = (1.0 - smoothstep(1.0, 1.065, distance)) * .31;
    float pixel = 500.0 / size.x / radius;
    if (distance >= 1.0 + pixel) {
      gl_FragColor = vec4(haloColor, halo);
      return;
    }
    float depth = sqrt(max(0.0, 1.0 - dot(plane, plane)));
    vec3 point = normalize(east * plane.x + north * plane.y + center * depth);
    vec2 uv = vec2(atan(point.y, point.x) / 6.2831853 + .5, asin(clamp(point.z, -1.0, 1.0)) / 3.14159265 + .5);
    vec3 day = texture2D(daylight, uv).rgb;
    vec3 night = texture2D(nighttime, uv).rgb;
    float incidence = dot(point, sun);
    float light = smoothstep(-.13, .15, incidence);
    vec3 dayColor = pow(day, vec3(.86)) * (.89 + .18 * max(0.0, incidence));
    vec3 nightColor = night * .77 + vec3(.008, .015, .030);
    float atmosphere = pow(1.0 - depth, 3.7) * (.64 + .36 * light);
    vec3 color = mix(nightColor, dayColor, light);
    color += vec3(.10, .31, .62) * atmosphere;
    color += vec3(.04, .10, .21) * (1.0 - smoothstep(0.0, .18, abs(incidence))) * (1.0 - depth);
    float coverage = 1.0 - smoothstep(1.0 - pixel, 1.0 + pixel, distance);
    float opacity = mix(halo, 1.0, coverage);
    gl_FragColor = vec4(mix(haloColor, color, coverage / max(opacity, .001)), opacity);
  }
`

function loadImage(url: string) {
  const image = new Image()
  image.src = url
  return image.decode().then(() => image)
}

function renderer(gl: WebGLRenderingContext, images: HTMLImageElement[]) {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)
    if (!shader) throw new Error('Unable to allocate satellite shader')
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader)
      throw new Error('Satellite shader unsupported')
    }
    return shader
  }
  const vertex = compile(gl.VERTEX_SHADER, vertexSource)
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource)
  const program = gl.createProgram()
  if (!program) throw new Error('Unable to create satellite renderer')
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    throw new Error('Unable to link satellite renderer')
  }
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program, 'position')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
  const textures = images.map((image, index) => {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + index)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    let bitmap: HTMLImageElement | HTMLCanvasElement = image
    if (image.naturalWidth > maxTexture) {
      const resized = document.createElement('canvas')
      resized.width = maxTexture
      resized.height = maxTexture / 2
      const drawing = resized.getContext('2d')
      if (!drawing) throw new Error('Unable to resize satellite texture')
      drawing.drawImage(image, 0, 0, resized.width, resized.height)
      bitmap = resized
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bitmap)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.uniform1i(gl.getUniformLocation(program, index === 0 ? 'daylight' : 'nighttime'), index)
    return texture
  })
  if (gl.getError() !== gl.NO_ERROR) {
    textures.forEach(texture => gl.deleteTexture(texture))
    gl.deleteBuffer(buffer)
    gl.deleteProgram(program)
    throw new Error('Satellite texture unavailable')
  }
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const size = uniform('size'), radius = uniform('radius')
  const east = uniform('east'), north = uniform('north'), center = uniform('center'), sun = uniform('sun')
  return {
    draw(view: EarthView) {
      const canvas = gl.canvas as HTMLCanvasElement
      const ratio = Math.min(window.devicePixelRatio || 1, 1.8)
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio))
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      gl.viewport(0, 0, width, height)
      gl.uniform2f(size, width, height)
      gl.uniform1f(radius, view.radius)
      gl.uniform3fv(east, view.east); gl.uniform3fv(north, view.north)
      gl.uniform3fv(center, view.center); gl.uniform3fv(sun, view.sun)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    dispose() {
      textures.forEach(texture => gl.deleteTexture(texture))
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    },
  }
}

export function SatelliteEarth({ view, onReady }: { view: EarthView; onReady: (ready: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const current = useRef(view)
  const drawing = useRef<ReturnType<typeof renderer> | null>(null)
  const [generation, setGeneration] = useState(0)
  current.current = view

  useEffect(() => {
    const element = canvas.current
    const gl = element?.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: false })
    if (!element || !gl) return
    let active = true
    const redraw = () => drawing.current?.draw(current.current)
    const lost = (event: Event) => { event.preventDefault(); drawing.current = null; onReady(false) }
    const restored = () => setGeneration(value => value + 1)
    element.addEventListener('webglcontextlost', lost)
    element.addEventListener('webglcontextrestored', restored)
    const resize = new ResizeObserver(redraw)
    resize.observe(element)
    Promise.all([loadImage(dayUrl), loadImage(nightUrl)]).then(images => {
      if (!active || gl.isContextLost()) return
      drawing.current = renderer(gl, images)
      redraw()
      onReady(true)
    }).catch(() => { if (active) onReady(false) })
    return () => {
      active = false
      resize.disconnect()
      drawing.current?.dispose()
      drawing.current = null
      element.removeEventListener('webglcontextlost', lost)
      element.removeEventListener('webglcontextrestored', restored)
    }
  }, [generation, onReady])

  useEffect(() => { drawing.current?.draw(view) }, [view])
  return <canvas className="satellite-earth" aria-hidden="true" ref={canvas}/>
}
