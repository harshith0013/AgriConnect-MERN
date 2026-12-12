import { loadTemporaryApp } from './temporary-app.mjs'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'

const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
try {
  const { app, prisma } = await loadTemporaryApp(db.getUri('agriconnect_demo'))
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
