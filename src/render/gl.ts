/**
 * A little WebGL2 for the plugin's passes: one context, shared, and the
 * handful of things the ports need (programs, textures uploaded the way
 * three.js uploads a CanvasTexture, a quad, a render target).
 */

export interface Gl {
  gl: WebGL2RenderingContext
  canvas: HTMLCanvasElement
  aniso: EXT_texture_filter_anisotropic | null
}

let shared: Gl | null = null

/** The one WebGL2 context (its canvas is resized per render). */
export function getGl(): Gl {
  if (shared && !shared.gl.isContextLost()) return shared
  const canvas = document.createElement('canvas')
  // premultiplied, as three.js's renderer is by default; kept so it can be read
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: true, alpha: true })
  if (!gl) throw new Error('This Figma has no WebGL2, which the plugin needs to draw the neon tube.')
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
  gl.getExtension('EXT_color_buffer_float')
  shared = { gl, canvas, aniso }
  return shared
}

const programs = new Map<string, WebGLProgram>()

export const QUAD_VERTEX = /* glsl */ `#version 300 es
in vec2 aPosition;
in vec2 aUv;
out vec2 vUv;
uniform mat3 uTransform;
void main() {
  vUv = aUv;
  vec3 p = uTransform * vec3(aPosition, 1.0);
  gl_Position = vec4(p.xy, 0.0, 1.0);
}`

export function program(g: Gl, vertex: string, fragment: string): WebGLProgram {
  const key = vertex + '\u0000' + fragment
  const cached = programs.get(key)
  if (cached) return cached
  const { gl } = g
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s)
      const numbered = src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n')
      throw new Error(`Shader failed to compile: ${log}\n${numbered}`)
    }
    return s
  }
  const p = gl.createProgram()!
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vertex))
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragment))
  gl.bindAttribLocation(p, 0, 'aPosition')
  gl.bindAttribLocation(p, 1, 'aUv')
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Program failed to link: ${gl.getProgramInfoLog(p)}`)
  programs.set(key, p)
  return p
}

export interface TextureOptions {
  /** decode sRGB on sampling (three.js's SRGBColorSpace) */
  srgb?: boolean
  /** UNPACK_PREMULTIPLY_ALPHA (three.js's texture.premultiplyAlpha) */
  premultiply?: boolean
  /** three.js's default: LinearMipmapLinear with mipmaps */
  mipmaps?: boolean
  anisotropy?: number
  nearest?: boolean
  /** three.js's default flipY for canvas textures */
  flipY?: boolean
}

/** A canvas uploaded as three.js uploads a CanvasTexture. */
export function canvasTexture(g: Gl, source: TexImageSource, o: TextureOptions = {}): WebGLTexture {
  const { gl } = g
  const tex = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, o.flipY ?? true)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!o.premultiply)
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  const internal = o.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, gl.RGBA, gl.UNSIGNED_BYTE, source)
  const mip = o.mipmaps ?? true
  if (mip) gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.nearest ? gl.NEAREST : mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, o.nearest ? gl.NEAREST : gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  if (g.aniso && o.anisotropy && o.anisotropy > 1) {
    const most = gl.getParameter(g.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number
    gl.texParameterf(gl.TEXTURE_2D, g.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(o.anisotropy, most))
  }
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  return tex
}

/** A buffer of quads: positions (clip or world) and UVs, as triangles. */
export function mesh(g: Gl, positions: number[], uvs: number[], index: number[]) {
  const { gl } = g
  const vao = gl.createVertexArray()!
  gl.bindVertexArray(vao)
  const pb = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, pb)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const ub = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, ub)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0)
  const ib = gl.createBuffer()!
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW)
  gl.bindVertexArray(null)
  return {
    draw() {
      gl.bindVertexArray(vao)
      gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0)
      gl.bindVertexArray(null)
    },
    dispose() {
      gl.deleteBuffer(pb)
      gl.deleteBuffer(ub)
      gl.deleteBuffer(ib)
      gl.deleteVertexArray(vao)
    },
  }
}

/** A full-screen quad, its UVs 0..1 with 0,0 at the bottom left (GL's). */
export function fullQuad(g: Gl) {
  return mesh(g, [-1, -1, 1, -1, 1, 1, -1, 1], [0, 0, 1, 0, 1, 1, 0, 1], [0, 1, 2, 0, 2, 3])
}

export const IDENTITY = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1])

/** Sizes the shared canvas and clears it. */
export function begin(g: Gl, width: number, height: number, clear: [number, number, number, number] = [0, 0, 0, 0]) {
  const { gl, canvas } = g
  canvas.width = width
  canvas.height = height
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.viewport(0, 0, width, height)
  gl.disable(gl.DEPTH_TEST)
  gl.disable(gl.BLEND)
  gl.clearColor(...clear)
  gl.clear(gl.COLOR_BUFFER_BIT)
}

/** The shared canvas copied onto a fresh 2D canvas (so the next render can't touch it). */
export function snapshot(g: Gl): HTMLCanvasElement {
  const out = document.createElement('canvas')
  out.width = g.canvas.width
  out.height = g.canvas.height
  const ctx = out.getContext('2d')!
  ctx.drawImage(g.canvas, 0, 0)
  return out
}

export function uniforms(gl: WebGL2RenderingContext, p: WebGLProgram) {
  const at = (name: string) => gl.getUniformLocation(p, name)
  return {
    f(name: string, ...v: number[]) {
      const l = at(name)
      if (!l) return
      if (v.length === 1) gl.uniform1f(l, v[0])
      else if (v.length === 2) gl.uniform2f(l, v[0], v[1])
      else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2])
      else gl.uniform4f(l, v[0], v[1], v[2], v[3])
    },
    i(name: string, v: number) {
      const l = at(name)
      if (l) gl.uniform1i(l, v)
    },
    m3(name: string, m: Float32Array) {
      const l = at(name)
      if (l) gl.uniformMatrix3fv(l, false, m)
    },
    tex(name: string, unit: number, tex: WebGLTexture) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      const l = at(name)
      if (l) gl.uniform1i(l, unit)
    },
  }
}
