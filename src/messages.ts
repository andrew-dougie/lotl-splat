/** What the panel and Figma's side say to each other. */

export type ToMain =
  | { type: 'ready' }
  | { type: 'insert'; png: Uint8Array; width: number; height: number; scale: number; name: string; settings: string }
  | { type: 'update'; id: string; png: Uint8Array; width: number; height: number; scale: number; name: string; settings: string }
  | { type: 'save'; settings: string }
  | { type: 'notify'; text: string; error?: boolean }

export type ToUi =
  | { type: 'settings'; settings: string | null }
  | {
      type: 'selection'
      /** a selected text layer's characters, and its name */
      text: string | null
      textName: string | null
      /** a selected splat this plugin made, and how */
      splat: { id: string; name: string; settings: string } | null
      count: number
    }
  | { type: 'error'; message: string }
