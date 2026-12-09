/** What the panel and Figma's side say to each other. */

export type ToMain =
  | { type: 'ready' }
  | { type: 'insert'; png: Uint8Array; width: number; height: number; scale: number; name: string; settings: string }
  | { type: 'update'; id: string; png: Uint8Array; width: number; height: number; scale: number; name: string; settings: string }
  | { type: 'save'; settings: string }
  | { type: 'notify'; text: string; error?: boolean }
  /** the layer with this id (or the selected one) drawn `texels` px a point,
   *  `height` points tall (null: its own height) */
  | { type: 'export'; id: string | null; texels: number; height: number | null }

export type ToUi =
  | { type: 'settings'; settings: string | null }
  | {
      type: 'selection'
      /** a selected text layer's characters, and its name */
      text: string | null
      textName: string | null
      /** a selected splat this plugin made, and how */
      splat: { id: string; name: string; settings: string } | null
      /** the first selected layer that isn't a splat, to put through the tube */
      art: { id: string; name: string; width: number; height: number } | null
      count: number
    }
  /** a layer as Figma drew it, `px` tall, for the art look; or why not */
  | { type: 'art'; id: string; name: string; png: Uint8Array; px: number; width: number; height: number }
  | { type: 'art-error'; message: string }
  | { type: 'error'; message: string }
