import { MapPainter } from './painter.js'

let painter
const surfaces = new Map()
self.onmessage = ({ data }) => {
  if (data.type === 'init') {
    painter = new MapPainter(data.base, data.urls, (type) => self.postMessage({ type }))
  } else if (data.type === 'network') {
    painter.setData(data.net, data.live)
  } else if (data.type === 'diff') {
    painter.diff = data.diff
  } else if (data.type === 'paint') {
    const { width, height, coarse } = data
    let ctx = surfaces.get(coarse)
    if (!ctx || ctx.canvas.width !== width || ctx.canvas.height !== height) {
      // CPU rasterization on this worker keeps the compositor free for touch.
      ctx = new OffscreenCanvas(width, height).getContext('2d', {
        alpha: false,
        willReadFrequently: true,
      })
      surfaces.set(coarse, ctx)
    }
    const result = painter.paint(ctx, data)
    const bitmap = ctx.canvas.transferToImageBitmap()
    self.postMessage(
      { type: 'frame', bitmap, ...result },
      result.paths ? [bitmap, result.paths.buffer] : [bitmap],
    )
  }
}
