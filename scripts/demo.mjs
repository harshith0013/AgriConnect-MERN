import { promisify } from 'node:util'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'

const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
process.env.DATABASE_URL = db.getUri('agriconnect_demo')
process.env.JWT_SECRET = randomBytes(32).toString('hex')
process.env.NODE_ENV = 'test'
try {
  await promisify(execFile)('npm', ['run', 'db:push'], { timeout: 60000 })
  const { app, prisma } = await import('../backend/src/server.ts')
  const server = app.listen(4000, '127.0.0.1', () => {
    console.log('Open http://127.0.0.1:4000 — demo data is discarded on exit.')
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    process.once('SIGINT', resolve)
    process.once('SIGTERM', resolve)
  })
  server.close()
  await prisma.$disconnect()
} finally {
  await db.stop()
}
