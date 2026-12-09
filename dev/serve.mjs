/**
 * A small local server for the dev pages: serves this folder, and saves the
 * PNGs (and their settings, as JSON) the compare page posts to /__save into
 * dev/out/.
 *
 *   node dev/serve.mjs   then open http://localhost:5199/dev/harness.html
 */
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'dev/out')
const port = Number(process.env.PORT ?? 5199)
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.css': 'text/css' }
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${port}`)
  try {
    if (req.method === 'POST' && url.pathname === '/__save') {
      if (req.headers.origin !== `http://localhost:${port}`) throw Object.assign(new Error('same origin only'), { status: 403 })
      const name = url.searchParams.get('name') ?? ''
      if (!/^[\w@.-]{1,80}$/.test(name)) throw Object.assign(new Error('bad name'), { status: 400 })
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const body = Buffer.concat(chunks)
      // a PNG, or the JSON of the settings that made some (name.json)
      const json = name.endsWith('.json')
      if (json) JSON.parse(body.toString('utf8'))
      else if (!body.subarray(0, 8).equals(PNG)) throw Object.assign(new Error('not a PNG'), { status: 400 })
      await mkdir(outDir, { recursive: true })
      const file = path.join(outDir, json ? name : `${name}.png`)
      await writeFile(file, body)
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ path: file }))
      return
    }
    const file = path.join(root, decodeURIComponent(url.pathname))
    if (!file.startsWith(root + path.sep)) throw Object.assign(new Error('outside'), { status: 403 })
    const body = await readFile(file)
    res.setHeader('content-type', TYPES[path.extname(file)] ?? 'application/octet-stream')
    res.setHeader('cache-control', 'no-store')
    res.end(body)
  } catch (error) {
    res.statusCode = error.status ?? (error.code === 'ENOENT' ? 404 : 500)
    res.end(String(error.message ?? error))
  }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/dev/harness.html`))
