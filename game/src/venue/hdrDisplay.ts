import type { WebGLRenderer } from 'three'

// Keep radiance linear until presentation. On an HDR monitor WebGPU can present
// extended highlights from a 16-bit WebGL drawing buffer without CPU readback.
// Some engines expose only part of this path. In that case the same lighting
// goes through the normal film curve on the original canvas.
type FloatCanvas = WebGL2RenderingContext & {
  drawingBufferStorage?(format: number, width: number, height: number): void
}
const linear = 'srgb-linear' as PredefinedColorSpace

export function hdrDisplay(renderer: WebGLRenderer) {
  const gl = renderer.getContext() as FloatCanvas
  const source = renderer.domElement
  const screen = matchMedia('(dynamic-range: high)')
  let active = false,
    failed = false,
    pending = false
  let output: { canvas: HTMLCanvasElement; context: GPUCanvasContext; device: GPUDevice } | undefined
  const available =
    !!navigator.gpu &&
    !!gl.drawingBufferStorage &&
    renderer.extensions.has('EXT_color_buffer_float') &&
    !!gl.getContextAttributes()?.alpha

  function restore() {
    if (!active) return
    active = false
    if (output) output.canvas.hidden = true
    if (!gl.isContextLost()) {
      gl.drawingBufferColorSpace = 'srgb'
      gl.drawingBufferStorage!(gl.RGBA8, source.width, source.height)
    }
    delete source.dataset.hdr
  }
  function dispose() {
    restore()
    if (!output) return
    const { canvas, context, device } = output
    output = undefined
    context.unconfigure()
    device.destroy()
    canvas.remove()
  }
  function fallback() {
    failed = true
    dispose()
  }
  async function connect() {
    if (!available || failed || output || pending || !screen.matches) return
    pending = true
    let device: GPUDevice | undefined
    try {
      const adapter = await navigator.gpu.requestAdapter()
      if (!adapter) {
        failed = true
        return
      }
      device = await adapter.requestDevice()
      if (!screen.matches || !source.isConnected) return
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('webgpu')
      if (!context) throw Error('WebGPU surface unavailable')
      canvas.hidden = true
      canvas.setAttribute('aria-hidden', 'true')
      canvas.id = 'venue-hdr'
      context.configure({
        device,
        format: 'rgba16float',
        colorSpace: linear,
        alphaMode: 'opaque',
        toneMapping: { mode: 'extended' },
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST,
      })
      if (context.getConfiguration?.()?.toneMapping?.mode !== 'extended')
        throw Error('No extended display')
      source.after(canvas)
      output = { canvas, context, device }
      const current = output
      device.lost.then(() => {
        if (output === current) fallback()
      })
      device.addEventListener('uncapturederror', () => {
        if (output === current) fallback()
      })
    } catch {
      fallback()
    } finally {
      pending = false
      if (device && device !== output?.device) device.destroy()
    }
  }
  if (available) {
    void connect()
    screen.addEventListener('change', () => {
      if (screen.matches) void connect()
      else dispose()
    })
    source.addEventListener('webglcontextlost', dispose)
    addEventListener('pagehide', dispose)
    addEventListener('pageshow', () => void connect())
  }
  function enable(on: boolean) {
    if (!on || !output || !screen.matches) {
      restore()
      return false
    }
    const { canvas } = output
    if (active && canvas.width === source.width && canvas.height === source.height) return true
    active = true
    try {
      gl.drawingBufferColorSpace = linear
      if (gl.drawingBufferColorSpace !== linear) throw Error('No linear buffer')
      gl.drawingBufferStorage!(gl.RGBA16F, source.width, source.height)
      if (gl.getParameter(gl.RED_BITS) !== 16) throw Error('No 16-bit buffer')
      canvas.width = source.width
      canvas.height = source.height
      source.dataset.hdr = 'extended'
      return true
    } catch {
      fallback()
      return false
    }
  }
  function present() {
    if (!active || !output) return
    const { canvas, context, device } = output
    try {
      device.queue.copyExternalImageToTexture(
        { source },
        { texture: context.getCurrentTexture(), colorSpace: linear, premultipliedAlpha: true },
        [source.width, source.height],
      )
      canvas.hidden = false
    } catch {
      fallback()
    }
  }
  return { enable, present }
}
