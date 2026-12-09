/**
 * Figma's side of the plugin. The panel (ui.ts) does all the drawing; this
 * tells it what's selected, and puts what it draws on the canvas: a frame
 * the render's size (in points, the render at 2x or 3x inside it) filled
 * with the render as an image. Each frame remembers how it was made, so
 * selecting it again lets the panel pick up where it left off.
 */

import type { ToMain, ToUi } from './messages'

const DATA_KEY = 'lotl-splat'
const STORE_KEY = 'lotl-splat-settings'

figma.showUI(__html__, { width: 392, height: 780, themeColors: true, title: 'LOTL Splat' })

const post = (msg: ToUi) => figma.ui.postMessage(msg)

/** What the panel wants to know about the selection: a text layer's words,
 *  or a splat this plugin made. */
function describeSelection() {
  const selection = figma.currentPage.selection
  const text = selection.find((n): n is TextNode => n.type === 'TEXT')
  const splat = selection.length === 1 ? selection[0] : null
  const data = splat && 'getPluginData' in splat ? splat.getPluginData(DATA_KEY) : ''
  const art = selection.find((n) => !n.getPluginData(DATA_KEY))
  const box = art ? boundsOf(art) : null
  post({
    type: 'selection',
    text: text ? text.characters : null,
    textName: text ? text.name : null,
    splat: data ? { id: splat!.id, name: splat!.name, settings: data } : null,
    art: art && box ? { id: art.id, name: art.name, width: box.width, height: box.height } : null,
    count: selection.length,
  })
}

/** What a layer exports as: what it draws, or its box if it draws nothing. */
function boundsOf(node: SceneNode) {
  const drawn = 'absoluteRenderBounds' in node ? node.absoluteRenderBounds : null
  return drawn ?? node.absoluteBoundingBox ?? { x: node.x, y: node.y, width: node.width, height: node.height }
}

/** Figma's largest export, a side */
const MOST_PX = 4096

/** A layer (the one asked for, or the first selected that isn't a splat)
 *  drawn by Figma as finely as asked, for the panel to put through the tube. */
async function exportArt(msg: Extract<ToMain, { type: 'export' }>) {
  const found = msg.id ? await figma.getNodeByIdAsync(msg.id) : null
  const node = found && found.type !== 'PAGE' && found.type !== 'DOCUMENT' ? (found as SceneNode) : figma.currentPage.selection.find((n) => !n.getPluginData(DATA_KEY))
  if (!node) {
    post({ type: 'art-error', message: 'Select a layer (an SVG, a vector, a frame, a logo, some text) to put it through the tube.' })
    return
  }
  const box = boundsOf(node)
  if (!box.width || !box.height) {
    post({ type: 'art-error', message: `\u201c${node.name}\u201d has nothing to draw.` })
    return
  }
  // as fine as asked, but no side past Figma's limit
  const want = msg.texels * (msg.height ?? box.height)
  const px = Math.max(1, Math.round(Math.min(want, MOST_PX, (MOST_PX * box.height) / box.width)))
  const png = await node.exportAsync({ format: 'PNG', constraint: { type: 'HEIGHT', value: px } })
  post({ type: 'art', id: node.id, name: node.name, png, px, width: box.width, height: box.height })
}

/** The selection's bounds, to put a new frame beside it. */
function selectionBounds() {
  const nodes = figma.currentPage.selection.filter((n): n is SceneNode & LayoutMixin => 'absoluteBoundingBox' in n)
  const boxes = nodes.map((n) => n.absoluteBoundingBox).filter((b): b is Rect => !!b)
  if (!boxes.length) return null
  const x0 = Math.min(...boxes.map((b) => b.x))
  const y0 = Math.min(...boxes.map((b) => b.y))
  const x1 = Math.max(...boxes.map((b) => b.x + b.width))
  return { x: x1, y: y0, left: x0 }
}

function fill(frame: FrameNode, msg: Extract<ToMain, { type: 'insert' | 'update' }>) {
  const image = figma.createImage(msg.png)
  frame.fills = [{ type: 'IMAGE', imageHash: image.hash, scaleMode: 'FILL' }]
  frame.setPluginData(DATA_KEY, msg.settings)
}

async function insert(msg: Extract<ToMain, { type: 'insert' }>) {
  const width = msg.width / msg.scale
  const height = msg.height / msg.scale
  const beside = selectionBounds()
  const frame = figma.createFrame()
  frame.name = msg.name
  frame.resize(width, height)
  frame.clipsContent = true
  fill(frame, msg)
  if (beside) {
    frame.x = Math.round(beside.x + 40)
    frame.y = Math.round(beside.y)
  } else {
    const c = figma.viewport.center
    frame.x = Math.round(c.x - width / 2)
    frame.y = Math.round(c.y - height / 2)
  }
  figma.currentPage.appendChild(frame)
  figma.currentPage.selection = [frame]
  const view = figma.viewport.bounds
  const seen = frame.x >= view.x && frame.y >= view.y && frame.x + width <= view.x + view.width && frame.y + height <= view.y + view.height
  if (!seen) figma.viewport.scrollAndZoomIntoView([frame])
  figma.notify(`Splat added: ${Math.round(width)} × ${Math.round(height)} at ${msg.scale}x`)
  describeSelection()
}

async function update(msg: Extract<ToMain, { type: 'update' }>) {
  const node = await figma.getNodeByIdAsync(msg.id)
  if (!node || node.type !== 'FRAME') {
    figma.notify('That splat is gone. Insert a new one instead.', { error: true })
    return
  }
  // keep it where it was, about its middle
  const cx = node.x + node.width / 2
  const cy = node.y + node.height / 2
  const width = msg.width / msg.scale
  const height = msg.height / msg.scale
  node.resize(width, height)
  node.x = Math.round(cx - width / 2)
  node.y = Math.round(cy - height / 2)
  node.name = msg.name
  fill(node, msg)
  figma.notify('Splat updated')
  // what it was made with has changed: tell the panel
  describeSelection()
}

figma.ui.onmessage = async (msg: ToMain) => {
  try {
    if (msg.type === 'ready') {
      const saved = await figma.clientStorage.getAsync(STORE_KEY)
      post({ type: 'settings', settings: typeof saved === 'string' ? saved : null })
      describeSelection()
    } else if (msg.type === 'insert') {
      await insert(msg)
    } else if (msg.type === 'update') {
      await update(msg)
    } else if (msg.type === 'save') {
      await figma.clientStorage.setAsync(STORE_KEY, msg.settings)
    } else if (msg.type === 'export') {
      await exportArt(msg)
    } else if (msg.type === 'notify') {
      figma.notify(msg.text, { error: !!msg.error })
    }
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error)
    figma.notify(`Splat: ${text}`, { error: true })
    post({ type: 'error', message: text })
  }
}

figma.on('selectionchange', describeSelection)
