// Entry point inside the image, next to the built site and the copied Worker handler.
import { join } from 'node:path'
import worker from './ops.ts'
import { createSite } from './server.mjs'

const port = Number(process.env.PORT) || 3000
const server = createSite(worker, join(import.meta.dirname, 'site'))
server.listen(port, '0.0.0.0', () => console.log(`Momentum site on port ${port}`))
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    server.close(() => process.exit(0))
    server.closeIdleConnections()
  })
}
