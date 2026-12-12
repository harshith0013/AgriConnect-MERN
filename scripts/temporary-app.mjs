import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { randomBytes } from 'node:crypto'

// Configure the isolated database before the server constructs its Prisma client.
export async function loadTemporaryApp(databaseUrl) {
  process.env.DATABASE_URL = databaseUrl
  process.env.JWT_SECRET = randomBytes(32).toString('hex')
  process.env.NODE_ENV = 'test'
  process.env.GEMINI_API_KEY = ''
  await promisify(execFile)('npm', ['run', 'db:push'], { timeout: 60000 })
  return import('../backend/src/server.ts')
}
